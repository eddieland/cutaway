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
    model: (name: string) => KitModel
    dispose: () => void
}

interface ManifestModel {
    name: string
    vertexStart: number
    vertexCount: number
    indexStart: number
    indexCount: number
    min: [number, number, number]
    max: [number, number, number]
}
interface Manifest {
    vertexCount: number
    indexCount: number
    texture: string
    models: ManifestModel[]
}

function isManifest(value: unknown): value is Manifest {
    return (
        typeof value === 'object' &&
        value !== null &&
        'models' in value &&
        Array.isArray(value.models) &&
        'vertexCount' in value &&
        typeof value.vertexCount === 'number'
    )
}

const FLOATS_PER_VERTEX = 8

/**
 * Load the baked kit (see tools/bake): one manifest, one binary, one texture.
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
    const texture = await new TextureLoader().loadAsync(`${baseUrl}${manifest.texture}`)
    // glTF UVs start at the top-left; the palette is flat swatches, so no mipmaps are needed.
    texture.flipY = false
    texture.colorSpace = SRGBColorSpace
    texture.generateMipmaps = false
    texture.minFilter = LinearFilter
    texture.magFilter = LinearFilter

    const vertexBytes = manifest.vertexCount * FLOATS_PER_VERTEX * 4
    const models = new Map<string, KitModel>()
    for (const entry of manifest.models) {
        const vertices = new Float32Array(
            bin,
            entry.vertexStart * FLOATS_PER_VERTEX * 4,
            entry.vertexCount * FLOATS_PER_VERTEX,
        )
        const indices = new Uint16Array(bin, vertexBytes + entry.indexStart * 2, entry.indexCount)
        const position = new Float32Array(entry.vertexCount * 3)
        const normal = new Float32Array(entry.vertexCount * 3)
        const uv = new Float32Array(entry.vertexCount * 2)
        for (let v = 0; v < entry.vertexCount; v++) {
            const at = v * FLOATS_PER_VERTEX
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
        geometry.setIndex(new BufferAttribute(new Uint16Array(indices), 1))
        models.set(entry.name, {
            name: entry.name,
            geometry,
            triangles: entry.indexCount / 3,
            min: entry.min,
            max: entry.max,
        })
    }

    return {
        models,
        texture,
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
    const material = new MeshBasicNodeMaterial({ map: kit.texture })
    for (const model of kit.models.values()) {
        const mesh = new Mesh(model.geometry, material)
        mesh.frustumCulled = false
        scene.add(mesh)
    }
    const camera = new PerspectiveCamera(60, 1, 0.1, 100)
    camera.position.set(0, 2, 8)
    renderer.render(scene, camera)
    material.dispose()
}
