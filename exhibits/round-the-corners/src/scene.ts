import { BufferAttribute, BufferGeometry, Group, Mesh } from 'three'

import type { ExhibitGfx } from '@cutaway/kit'

import { createCut, createRockMaterial } from './scene.tsl.ts'
import type { Cut } from './scene.tsl.ts'
import { SIZE_X, SIZE_Y, SIZE_Z, createFacets, createNetMesh, surfaceNets, writeFacets } from './technique.ts'

/** Samples along a chunk's edge. Small, so that a brush stroke meshes little: at most eight chunks of 48. */
const CHUNK = 16
const CHUNKS_X = SIZE_X / CHUNK
const CHUNKS_Y = SIZE_Y / CHUNK
const CHUNKS_Z = SIZE_Z / CHUNK
const CHUNKS = CHUNKS_X * CHUNKS_Y * CHUNKS_Z

export interface RockScene {
    readonly cut: Cut
    /**
     * Mesh again every chunk that samples in the box (x0, y0, z0, x1, y1, z1) could have changed, or all of them
     * for `null`. Returns the chunks meshed.
     */
    remesh: (field: Float32Array, slide: boolean, box: Int32Array | null) => number
    /** Totals over all chunks: vertices (one a crossed cell), quads, and the sum of the vertices' gaps. */
    readonly totals: { vertices: number; quads: number; gapSum: number }
    dispose: () => void
}

/** The hill as surface nets: one mesh a chunk of 16 samples cubed, so that a brush stroke meshes a few of them. */
export function buildRock(gfx: ExhibitGfx): RockScene {
    const cut = createCut()
    const material = createRockMaterial(gfx.stage, gfx.artKit.texture, cut)
    const group = new Group()
    group.name = 'round-the-corners-chunks'
    gfx.scene.add(group)

    const net = createNetMesh(CHUNK, CHUNK, CHUNK)
    const facets = createFacets(CHUNK * CHUNK * CHUNK * 3)
    const meshes: Mesh[] = []
    const vertices = new Int32Array(CHUNKS)
    const quads = new Int32Array(CHUNKS)
    const gaps = new Float64Array(CHUNKS)
    const totals = { vertices: 0, quads: 0, gapSum: 0 }
    for (let c = 0; c < CHUNKS; c++) {
        const mesh = new Mesh(new BufferGeometry(), material)
        const cy = Math.floor(c / (CHUNKS_X * CHUNKS_Z))
        mesh.name = `round-the-corners-chunk-${c % CHUNKS_X}-${cy}-${Math.floor(c / CHUNKS_X) % CHUNKS_Z}`
        // Culling is not this exhibit's lesson, and three's own is off.
        mesh.frustumCulled = false
        mesh.matrixAutoUpdate = false
        meshes.push(mesh)
        group.add(mesh)
    }

    return {
        cut,
        totals,
        remesh(field, slide, box) {
            let meshed = 0
            for (let c = 0; c < CHUNKS; c++) {
                const x0 = (c % CHUNKS_X) * CHUNK
                const z0 = (Math.floor(c / CHUNKS_X) % CHUNKS_Z) * CHUNK
                const y0 = Math.floor(c / (CHUNKS_X * CHUNKS_Z)) * CHUNK
                // A chunk reads the samples of its own cells and of the row of cells before it: one sample further
                // than its box on every side.
                const touched =
                    box === null ||
                    ((box[3] ?? 0) > x0 - 1 &&
                        (box[0] ?? 0) < x0 + CHUNK + 1 &&
                        (box[4] ?? 0) > y0 - 1 &&
                        (box[1] ?? 0) < y0 + CHUNK + 1 &&
                        (box[5] ?? 0) > z0 - 1 &&
                        (box[2] ?? 0) < z0 + CHUNK + 1)
                const mesh = meshes[c]
                if (!touched || mesh === undefined) {
                    continue
                }
                surfaceNets(field, x0, y0, z0, x0 + CHUNK, y0 + CHUNK, z0 + CHUNK, slide, net)
                writeFacets(net, facets)
                vertices[c] = net.ownVertices
                quads[c] = net.quadCount
                gaps[c] = net.gapSum
                mesh.geometry.dispose()
                const geometry = new BufferGeometry()
                const count = facets.vertices
                geometry.setAttribute('position', new BufferAttribute(facets.position.slice(0, count * 3), 3))
                geometry.setAttribute('normal', new BufferAttribute(facets.normal.slice(0, count * 3), 3))
                geometry.setAttribute('uv', new BufferAttribute(facets.uv.slice(0, count * 2), 2))
                mesh.geometry = geometry
                mesh.visible = count > 0
                meshed += 1
            }
            totals.vertices = 0
            totals.quads = 0
            totals.gapSum = 0
            for (let c = 0; c < CHUNKS; c++) {
                totals.vertices += vertices[c] ?? 0
                totals.quads += quads[c] ?? 0
                totals.gapSum += gaps[c] ?? 0
            }
            return meshed
        },
        dispose() {
            gfx.scene.remove(group)
            for (const mesh of meshes) {
                mesh.geometry.dispose()
            }
            material.dispose()
        },
    }
}
