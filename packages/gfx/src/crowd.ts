import {
    BufferAttribute,
    BufferGeometry,
    DataTexture,
    FloatType,
    HalfFloatType,
    LinearFilter,
    Mesh,
    NearestFilter,
    RGBAFormat,
    SRGBColorSpace,
    TextureLoader,
} from 'three'
import type { Texture } from 'three'

import { CROWD_TEXELS_PER_BONE, CROWD_VERTEX_FLOATS, isCrowdManifest, parseCrowd } from '@cutaway/core'
import type { CrowdAsset, CrowdClip } from '@cutaway/core'

import { createCrowdMaterial } from './crowd.tsl.ts'
import type { CrowdTextures } from './crowd.tsl.ts'
import type { StageUniforms } from './stage.tsl.ts'

/** Floats per character in `CrowdInstances.data`: x, z, yaw, scale, first frame, frames, phase, rate. */
const CROWD_STRIDE = 8
const INSTANCES_WIDTH = 256

/** The baked character on the GPU: its mesh, its palette, and the pose table as a texture. */
export interface CrowdKit {
    readonly asset: CrowdAsset
    readonly geometry: BufferGeometry
    readonly poses: DataTexture
    readonly palette: Texture
    /** A clip by name. Throws if the bake did not include it. */
    clip: (name: string) => CrowdClip
    dispose: () => void
}

/** Load what `tools/bake` wrote for the crowd. `baseUrl` ends with a slash. */
export async function loadCrowdKit(baseUrl: string, signal: AbortSignal): Promise<CrowdKit> {
    const manifestResponse = await fetch(`${baseUrl}crowd.json`, { signal })
    if (!manifestResponse.ok) {
        throw new Error('Crowd not found. Run `node tools/bake/src/bake.ts`.')
    }
    const manifest: unknown = await manifestResponse.json()
    if (!isCrowdManifest(manifest)) {
        throw new Error('Crowd manifest is malformed.')
    }
    // The manifest names both files, so neither waits for the other.
    const [binResponse, palette] = await Promise.all([
        fetch(`${baseUrl}${manifest.file}`, { signal }),
        new TextureLoader().loadAsync(`${baseUrl}${manifest.texture}`),
    ])
    const asset = parseCrowd(manifest, await binResponse.arrayBuffer())
    palette.flipY = false
    palette.colorSpace = SRGBColorSpace
    palette.generateMipmaps = false
    palette.minFilter = LinearFilter
    palette.magFilter = LinearFilter

    // The interleaved vertices become four attributes; the skin's three numbers travel together.
    const count = manifest.vertexCount
    const position = new Float32Array(count * 3)
    const normal = new Float32Array(count * 3)
    const uv = new Float32Array(count * 2)
    const skin = new Float32Array(count * 3)
    for (let v = 0; v < count; v++) {
        const at = v * CROWD_VERTEX_FLOATS
        position.set(asset.vertices.subarray(at, at + 3), v * 3)
        normal.set(asset.vertices.subarray(at + 3, at + 6), v * 3)
        uv.set(asset.vertices.subarray(at + 6, at + 8), v * 2)
        skin.set(asset.vertices.subarray(at + 8, at + 11), v * 3)
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(position, 3))
    geometry.setAttribute('normal', new BufferAttribute(normal, 3))
    geometry.setAttribute('uv', new BufferAttribute(uv, 2))
    geometry.setAttribute('skin', new BufferAttribute(skin, 3))
    geometry.setIndex(new BufferAttribute(asset.indices, 1))

    // The pose table goes to the GPU exactly as baked: half floats, a row per frame.
    const poses = new DataTexture(
        asset.poses,
        manifest.bones * CROWD_TEXELS_PER_BONE,
        manifest.frames,
        RGBAFormat,
        HalfFloatType,
    )
    poses.minFilter = NearestFilter
    poses.magFilter = NearestFilter
    poses.generateMipmaps = false
    poses.needsUpdate = true

    return {
        asset,
        geometry,
        poses,
        palette,
        clip(name) {
            const clip = manifest.clips.find((item) => item.name === name)
            if (clip === undefined) {
                throw new Error(`The crowd has no clip "${name}"`)
            }
            return clip
        },
        dispose() {
            geometry.dispose()
            poses.dispose()
            palette.dispose()
        },
    }
}

/**
 * Many characters in one draw. `data` holds `CROWD_STRIDE` floats for each: where it stands, which way it
 * faces, and which clip it is on. Write it, set `count`, call `commit`. A character whose clip does not
 * change costs nothing per frame: the vertex stage works out its frame from the clock.
 */
export class CrowdInstances {
    readonly object: Mesh
    readonly data: Float32Array
    readonly capacity: number
    /** The character the X-ray picks out, or -1. */
    readonly selected: { value: number }
    /** The pose table and the characters' texture, for further materials over the same crowd (the capstone). */
    readonly textures: CrowdTextures

    readonly #texture: DataTexture
    readonly #material: { dispose: () => void }

    constructor(kit: CrowdKit, stage: StageUniforms, capacity: number) {
        this.capacity = capacity
        const texels = capacity * 2
        const rows = Math.ceil(texels / INSTANCES_WIDTH)
        this.data = new Float32Array(INSTANCES_WIDTH * rows * 4)
        this.#texture = new DataTexture(this.data, INSTANCES_WIDTH, rows, RGBAFormat, FloatType)
        this.#texture.minFilter = NearestFilter
        this.#texture.magFilter = NearestFilter
        this.#texture.generateMipmaps = false
        this.#texture.needsUpdate = true
        this.textures = {
            poses: kit.poses,
            instances: this.#texture,
            instancesWidth: INSTANCES_WIDTH,
            palette: kit.palette,
            bones: kit.asset.manifest.bones,
        }
        const { material, selected } = createCrowdMaterial(stage, this.textures)
        this.#material = material
        this.selected = selected
        this.object = new Mesh(kit.geometry, material)
        this.object.name = 'crowd'
        // Rule 4: three's culling is off, and so is its skinning. This is a plain mesh.
        this.object.frustumCulled = false
        this.object.matrixAutoUpdate = false
        this.object.count = 0
        this.object.visible = false
    }

    /** Write one character. A clip that does not loop is stored with its frame count negated. */
    set(
        i: number,
        x: number,
        z: number,
        yawRad: number,
        scale: number,
        clip: CrowdClip,
        phase: number,
        ratePerS: number,
    ): void {
        const at = i * CROWD_STRIDE
        const { data } = this
        data[at] = x
        data[at + 1] = z
        data[at + 2] = yawRad
        data[at + 3] = scale
        data[at + 4] = clip.firstFrame
        data[at + 5] = clip.loop ? clip.frames : -clip.frames
        data[at + 6] = phase
        data[at + 7] = ratePerS
    }

    /** How many characters to draw, from the start of `data`. */
    setCount(count: number): void {
        this.object.count = count
        this.object.visible = count > 0
    }

    /** Upload `data`. */
    commit(): void {
        this.#texture.needsUpdate = true
    }

    dispose(): void {
        this.#texture.dispose()
        this.#material.dispose()
    }
}
