import { BufferAttribute, Group, Mesh } from 'three'
import type { BufferGeometry, Material } from 'three'

import { parseChunkRecipe, parseMeshTable, writeMeshTable } from '@cutaway/core'
import { createChunkGeometry, createWorldGround } from '@cutaway/gfx'
import type { ExhibitContext } from '@cutaway/kit'
import {
    DecodePool,
    createFetchTransport,
    createWorldCatalog,
    expandChunk,
    isWorldManifest,
    spawnDecodeWorker,
} from '@cutaway/stream'
import type { DecodedChunk } from '@cutaway/stream'

import { createStagedMaterial } from './scene.tsl.ts'
import { boxMesh } from './technique.ts'
import type { Picture } from './technique.ts'

/** The town is this many chunks of the streamed world on a side. */
const CHUNKS_ACROSS = 2
/** Bytes of one model's bounding box in the layout file: six floats. */
const BOX_BYTES = 24
/** How quickly color and light fade in once they arrive, per second. */
const FADE_PER_S = 2.5

export interface FirstFrameScene {
    /** The middle of the town, in meters. */
    readonly centerX: number
    readonly centerZ: number
    /** Half the town's width. */
    readonly halfM: number
    /** Real size of what the layout stage needs: the world's manifest, four recipes, a box per model. */
    readonly layoutBytes: number
    /** Show what `picture` says has arrived. `snap` skips the fades, for a capture. */
    show: (picture: Picture, dtS: number, snap: boolean) => void
    dispose: () => void
}

function addChunk(
    group: Group,
    chunk: DecodedChunk,
    material: Material,
    sizeM: number,
    name: string,
    made: BufferGeometry[],
): void {
    chunk.parts.forEach((part, index) => {
        const geometry = createChunkGeometry(part.vertices, null)
        geometry.setIndex(new BufferAttribute(part.indices, 1))
        made.push(geometry)
        const mesh = new Mesh(geometry, material)
        mesh.name = `${name}-${chunk.cx}-${chunk.cz}-${index}`
        // Rule 4: culling is ours, and this exhibit has none.
        mesh.frustumCulled = false
        mesh.position.set(chunk.cx * sizeM, 0, chunk.cz * sizeM)
        mesh.matrixAutoUpdate = false
        mesh.updateMatrix()
        group.add(mesh)
    })
}

/**
 * Build both versions of a small town, the placeholder and the real one, from four chunks of
 * the streamed world. Everything is fetched and built here, up front and for real; the
 * staged arrival the viewer watches is a replay on a simulated network (simulate.ts).
 */
export async function buildFirstFrameScene(ctx: ExhibitContext): Promise<FirstFrameScene> {
    const { gfx } = ctx
    const response = await fetch(`${ctx.assetsUrl}world.json`, { signal: ctx.signal })
    const manifestText = response.ok ? await response.text() : ''
    const manifest: unknown = manifestText === '' ? null : JSON.parse(manifestText)
    if (!isWorldManifest(manifest)) {
        throw new Error('World manifest missing. Run `npm run bake`.')
    }
    const catalog = createWorldCatalog(manifest)
    const sizeM = manifest.chunkSizeM
    const n = manifest.sizeChunks

    // The busiest 2 x 2 chunks of the world: the most to look at.
    let firstCx = 0
    let firstCz = 0
    let most = -1
    for (let cz = 0; cz + CHUNKS_ACROSS <= n; cz++) {
        for (let cx = 0; cx + CHUNKS_ACROSS <= n; cx++) {
            const sum =
                (manifest.triangles[cz * n + cx] ?? 0) +
                (manifest.triangles[cz * n + cx + 1] ?? 0) +
                (manifest.triangles[(cz + 1) * n + cx] ?? 0) +
                (manifest.triangles[(cz + 1) * n + cx + 1] ?? 0)
            if (sum > most) {
                most = sum
                firstCx = cx
                firstCz = cz
            }
        }
    }
    const direct = createFetchTransport(ctx.assetsUrl)
    const places: [number, number][] = []
    for (let i = 0; i < CHUNKS_ACROSS * CHUNKS_ACROSS; i++) {
        places.push([firstCx + (i % CHUNKS_ACROSS), firstCz + Math.floor(i / CHUNKS_ACROSS)])
    }
    const recipes = await Promise.all(places.map(([cx, cz]) => direct.fetch(catalog.url(cx, cz), null, ctx.signal)))

    // ----- Placeholders: every model's bounding box, expanded from the same recipes -----
    const kit = gfx.artKit.table
    const boxes: ReturnType<typeof boxMesh>[] = []
    for (let m = 0; m < kit.modelCount; m++) {
        boxes.push(boxMesh(kit.min.subarray(m * 3, m * 3 + 3), kit.max.subarray(m * 3, m * 3 + 3)))
    }
    const boxTable = parseMeshTable(writeMeshTable(boxes).buffer)
    const staged = createStagedMaterial(gfx.stage, gfx.artKit.texture)
    // The boxes have no color to wait for: their own material stays gray and unlit.
    const unpainted = createStagedMaterial(gfx.stage, gfx.artKit.texture)
    const geometries: BufferGeometry[] = []
    const blocks = new Group()
    blocks.name = 'first-frame-blocks'
    for (const bytes of recipes) {
        const recipe = parseChunkRecipe(bytes, sizeM)
        const chunk = expandChunk(recipe, boxTable, { chunkSizeM: sizeM, maxPartVertices: 16_384, occlusion: false })
        addChunk(blocks, chunk, unpainted.material, sizeM, 'first-frame-block', geometries)
    }

    // ----- The real thing: the same recipes against the kit, with occlusion baked, in a worker -----
    const pool = new DecodePool(spawnDecodeWorker, 1, {
        kit: gfx.artKit.bin,
        chunkSizeM: sizeM,
        maxPartVertices: 16_384,
        occlusion: true,
    })
    const shapes = new Group()
    shapes.name = 'first-frame-shapes'
    try {
        // The worker takes each recipe's bytes for itself, so it is handed a copy.
        const decoded = await Promise.all(
            recipes.map((bytes, i) =>
                pool.decode(structuredClone(bytes), places[i]?.[0] ?? 0, places[i]?.[1] ?? 0, ctx.signal),
            ),
        )
        for (const chunk of decoded) {
            addChunk(shapes, chunk, staged.material, sizeM, 'first-frame-shape', geometries)
        }
    } finally {
        pool.dispose()
    }

    const ground = createWorldGround(gfx.stage, sizeM, 600)
    const centerX = (firstCx + CHUNKS_ACROSS / 2) * sizeM
    const centerZ = (firstCz + CHUNKS_ACROSS / 2) * sizeM
    ground.position.set(centerX, 0, centerZ)
    gfx.scene.add(ground, blocks, shapes)
    ground.visible = false
    blocks.visible = false
    shapes.visible = false

    let layoutBytes = new TextEncoder().encode(manifestText).byteLength + kit.modelCount * BOX_BYTES
    for (const bytes of recipes) {
        layoutBytes += bytes.byteLength
    }

    return {
        centerX,
        centerZ,
        halfM: (CHUNKS_ACROSS * sizeM) / 2,
        layoutBytes,
        show(picture, dtS, snap) {
            ground.visible = picture.ground
            blocks.visible = picture.blocks
            shapes.visible = picture.shapes
            const step = snap ? 1 : Math.min(1, dtS * FADE_PER_S)
            const color = picture.color ? 1 : 0
            const light = picture.light ? 1 : 0
            // A replay that starts again snaps back to gray; arrivals fade in.
            staged.color.value = color < staged.color.value ? 0 : Math.min(color, staged.color.value + step)
            staged.light.value = light < staged.light.value ? 0 : Math.min(light, staged.light.value + step)
        },
        dispose() {
            gfx.scene.remove(ground, blocks, shapes)
            for (const geometry of geometries) {
                geometry.dispose()
            }
            staged.material.dispose()
            unpainted.material.dispose()
            ground.geometry.dispose()
            const material: Material | Material[] = ground.material
            if (!Array.isArray(material)) {
                material.dispose()
            }
        },
    }
}
