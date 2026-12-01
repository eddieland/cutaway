import {
    BufferAttribute,
    BufferGeometry,
    LinearFilter,
    Mesh,
    PerspectiveCamera,
    SRGBColorSpace,
    Scene,
    TextureLoader,
} from 'three'
import type { Texture } from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { WebGPURenderer } from 'three/webgpu'

import { FLOATS_PER_VERTEX, isKitLodManifest, parseMeshTable } from '@cutaway/core'
import type { KitLodManifest, MeshTable } from '@cutaway/core'

/** One model from the baked art kit. */
export interface KitModel {
    readonly name: string
    readonly geometry: BufferGeometry
    readonly triangles: number
    /** Local bounding box. */
    readonly min: readonly [number, number, number]
    readonly max: readonly [number, number, number]
}

export interface ArtKit {
    readonly models: ReadonlyMap<string, KitModel>
    /** The single palette texture every model samples. */
    readonly texture: Texture
    /** The baked mesh table as downloaded. Decode workers are handed a copy of it. */
    readonly bin: ArrayBuffer
    /** Bytes of the palette texture's file, from the manifest. 0 if an older bake did not say. */
    readonly textureBytes: number
    readonly table: MeshTable
    /** Model names, in mesh-table order. */
    readonly names: readonly string[]
    /** Where the LOD chains are and what they hold, or null if the bake wrote none. `loadKitLods` reads them. */
    readonly lods: KitLodManifest | null
    model: (name: string) => KitModel
    dispose: () => void
}

interface Manifest {
    texture: string
    /** Model names, in mesh-table order. */
    models: string[]
    bytes?: { texture?: number }
    lods?: unknown
}

function isManifest(value: unknown): value is Manifest {
    return (
        typeof value === 'object' &&
        value !== null &&
        'models' in value &&
        Array.isArray(value.models) &&
        'texture' in value &&
        typeof value.texture === 'string'
    )
}

/** Entry `m` of a mesh table as a geometry three can draw. */
export function modelFromTable(table: MeshTable, m: number, name: string): KitModel {
    const vertexCount = table.vertexCount[m] ?? 0
    const vertexStart = (table.vertexStart[m] ?? 0) * FLOATS_PER_VERTEX
    const indexStart = table.indexStart[m] ?? 0
    const indexCount = table.indexCount[m] ?? 0
    const vertices = table.vertices
    const position = new Float32Array(vertexCount * 3)
    const normal = new Float32Array(vertexCount * 3)
    const uv = new Float32Array(vertexCount * 2)
    for (let v = 0; v < vertexCount; v++) {
        const at = vertexStart + v * FLOATS_PER_VERTEX
        position[v * 3] = vertices[at] ?? 0
        position[v * 3 + 1] = vertices[at + 1] ?? 0
        position[v * 3 + 2] = vertices[at + 2] ?? 0
        normal[v * 3] = vertices[at + 3] ?? 0
        normal[v * 3 + 1] = vertices[at + 4] ?? 0
        normal[v * 3 + 2] = vertices[at + 5] ?? 0
        uv[v * 2] = vertices[at + 6] ?? 0
        uv[v * 2 + 1] = vertices[at + 7] ?? 0
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(position, 3))
    geometry.setAttribute('normal', new BufferAttribute(normal, 3))
    geometry.setAttribute('uv', new BufferAttribute(uv, 2))
    geometry.setIndex(new BufferAttribute(table.indices.slice(indexStart, indexStart + indexCount), 1))
    return {
        name,
        geometry,
        triangles: indexCount / 3,
        min: [table.min[m * 3] ?? 0, table.min[m * 3 + 1] ?? 0, table.min[m * 3 + 2] ?? 0],
        max: [table.max[m * 3] ?? 0, table.max[m * 3 + 1] ?? 0, table.max[m * 3 + 2] ?? 0],
    }
}

/**
 * Load the baked kit (see tools/bake): one manifest, one mesh table, one texture.
 * `baseUrl` ends with a slash.
 */
export async function loadArtKit(baseUrl: string, signal: AbortSignal): Promise<ArtKit> {
    const [manifestResponse, binResponse] = await Promise.all([
        fetch(`${baseUrl}kit.json`, { signal }),
        fetch(`${baseUrl}kit.bin`, { signal }),
    ])
    if (!manifestResponse.ok || !binResponse.ok) {
        throw new Error('Art kit not found. Run `node tools/bake/src/bake.ts`.')
    }
    const manifest: unknown = await manifestResponse.json()
    if (!isManifest(manifest)) {
        throw new Error('Art kit manifest is malformed.')
    }
    const bin = await binResponse.arrayBuffer()
    const table = parseMeshTable(bin)
    const texture = await new TextureLoader().loadAsync(`${baseUrl}${manifest.texture}`)
    // glTF UVs start at the top-left; the palette is flat swatches, so no mipmaps are needed.
    texture.flipY = false
    texture.colorSpace = SRGBColorSpace
    texture.generateMipmaps = false
    texture.minFilter = LinearFilter
    texture.magFilter = LinearFilter

    const models = new Map<string, KitModel>()
    for (const [m, name] of manifest.models.entries()) {
        models.set(name, modelFromTable(table, m, name))
    }

    return {
        models,
        texture,
        bin,
        textureBytes: manifest.bytes?.texture ?? 0,
        table,
        names: manifest.models,
        lods: isKitLodManifest(manifest.lods) ? manifest.lods : null,
        model(name) {
            const model = models.get(name)
            if (model === undefined) {
                throw new Error(`Art kit has no model "${name}"`)
            }
            return model
        },
        dispose() {
            for (const model of models.values()) {
                model.geometry.dispose()
            }
            texture.dispose()
        },
    }
}

/**
 * Upload the whole kit to the GPU once, up front. Two reasons: no exhibit hitches the first
 * time a model appears, and the per-exhibit leak check starts from a baseline that already
 * includes these shared, long-lived resources.
 */
export function warmArtKit(renderer: WebGPURenderer, kit: ArtKit): void {
    const scene = new Scene()
    scene.name = 'art-kit-warm-up'
    const material = new MeshBasicNodeMaterial({ map: kit.texture })
    for (const model of kit.models.values()) {
        const mesh = new Mesh(model.geometry, material)
        mesh.name = `warm-up-${model.name}`
        mesh.frustumCulled = false
        scene.add(mesh)
    }
    const camera = new PerspectiveCamera(60, 1, 0.1, 100)
    camera.name = 'warm-up-camera'
    camera.position.set(0, 2, 8)
    renderer.render(scene, camera)
    material.dispose()
}
