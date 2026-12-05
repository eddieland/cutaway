/**
 * The baked crowd: one simplified character and its animation clips, sampled into a table of bone matrices
 * that the GPU reads as a texture (E4.3, decision D43). `tools/bake` writes it; `gfx` draws from it. Nothing
 * here knows about a GPU.
 *
 * The file is three arrays back to back, each starting on a multiple of four bytes:
 *
 *   vertices   float32, CROWD_VERTEX_FLOATS per vertex: position, normal, uv, then the skin: two bone
 *              numbers and the first bone's weight (the second's is one minus it)
 *   indices    uint16, three per triangle
 *   poses      half floats. One row per frame of animation, every clip's frames one after another. In a
 *              row, three texels per bone: the top three rows of the matrix that carries a vertex from the
 *              bind pose to where that bone has it in this frame. The fourth row is always 0 0 0 1.
 */
export const CROWD_VERTEX_FLOATS = 11
/** Texels per bone in a row of the pose table, and half floats per texel. */
export const CROWD_TEXELS_PER_BONE = 3
export const CROWD_POSE_STRIDE = CROWD_TEXELS_PER_BONE * 4

export interface CrowdClip {
    readonly name: string
    /** The clip's first row in the pose table, and how many rows it has. */
    readonly firstFrame: number
    readonly frames: number
    /** False for a clip that should play once and hold its last frame: a death, a spawn. */
    readonly loop: boolean
}

export interface CrowdManifest {
    readonly source: string
    readonly file: string
    readonly texture: string
    /** Sizes of the two files, for anything that plans a load. */
    readonly bytes: { readonly bin: number; readonly texture: number }
    readonly vertexCount: number
    readonly triangles: number
    /** Triangles in the character as its author made it. */
    readonly sourceTriangles: number
    readonly bones: number
    readonly boneNames: readonly string[]
    /** Rows in the pose table, and frames of animation per second. */
    readonly frames: number
    readonly fps: number
    readonly clips: readonly CrowdClip[]
    /** The standing character's height, in the mesh's own units. */
    readonly heightM: number
    /** Byte offsets of the three arrays in the file. */
    readonly offsets: { readonly vertices: number; readonly indices: number; readonly poses: number }
}

export interface CrowdAsset {
    readonly manifest: CrowdManifest
    readonly vertices: Float32Array
    readonly indices: Uint16Array
    /** `frames` rows of `bones * CROWD_POSE_STRIDE` half floats. */
    readonly poses: Uint16Array
}

export function isCrowdManifest(value: unknown): value is CrowdManifest {
    if (typeof value !== 'object' || value === null) {
        return false
    }
    const numbers = ['vertexCount', 'triangles', 'bones', 'frames', 'fps', 'heightM']
    return (
        numbers.every((key) => typeof Reflect.get(value, key) === 'number') &&
        'clips' in value &&
        Array.isArray(value.clips) &&
        'offsets' in value &&
        typeof value.offsets === 'object' &&
        'file' in value &&
        typeof value.file === 'string' &&
        'texture' in value &&
        typeof value.texture === 'string'
    )
}

const align4 = (bytes: number): number => (bytes + 3) & ~3

/** Where each array starts, and the whole file's size. */
export function crowdLayout(
    vertexCount: number,
    triangles: number,
    bones: number,
    frames: number,
): { vertices: number; indices: number; poses: number; bytes: number } {
    const vertices = 0
    const indices = vertices + vertexCount * CROWD_VERTEX_FLOATS * 4
    const poses = align4(indices + triangles * 3 * 2)
    return { vertices, indices, poses, bytes: align4(poses + frames * bones * CROWD_POSE_STRIDE * 2) }
}

export function writeCrowd(
    vertices: Float32Array,
    indices: Uint16Array,
    poses: Uint16Array,
    bones: number,
): Uint8Array {
    const frames = poses.length / (bones * CROWD_POSE_STRIDE)
    const layout = crowdLayout(vertices.length / CROWD_VERTEX_FLOATS, indices.length / 3, bones, frames)
    const out = new Uint8Array(layout.bytes)
    out.set(new Uint8Array(vertices.buffer, vertices.byteOffset, vertices.byteLength), layout.vertices)
    out.set(new Uint8Array(indices.buffer, indices.byteOffset, indices.byteLength), layout.indices)
    out.set(new Uint8Array(poses.buffer, poses.byteOffset, poses.byteLength), layout.poses)
    return out
}

/** Views onto a loaded file. Throws when the file is not the size its manifest describes. */
export function parseCrowd(manifest: CrowdManifest, buffer: ArrayBufferLike): CrowdAsset {
    const layout = crowdLayout(manifest.vertexCount, manifest.triangles, manifest.bones, manifest.frames)
    if (buffer.byteLength !== layout.bytes) {
        throw new Error(`crowd: the file is ${buffer.byteLength} bytes, the manifest describes ${layout.bytes}`)
    }
    return {
        manifest,
        vertices: new Float32Array(buffer, layout.vertices, manifest.vertexCount * CROWD_VERTEX_FLOATS),
        indices: new Uint16Array(buffer, layout.indices, manifest.triangles * 3),
        poses: new Uint16Array(buffer, layout.poses, manifest.frames * manifest.bones * CROWD_POSE_STRIDE),
    }
}

const scratch = new Float32Array(1)
const scratchBits = new Uint32Array(scratch.buffer)

/** A number as a 16-bit float: one sign bit, five of exponent, ten of fraction. Rounds to nearest. */
export function toHalf(value: number): number {
    scratch[0] = value
    const bits = scratchBits[0] ?? 0
    const sign = (bits >>> 16) & 0x8000
    const exponent = ((bits >>> 23) & 0xff) - 127 + 15
    const fraction = bits & 0x7f_ffff
    if (exponent <= 0) {
        // Too small for a normal half: a subnormal, or zero.
        if (exponent < -10) {
            return sign
        }
        const shifted = (fraction | 0x80_0000) >>> (1 - exponent)
        return sign | ((shifted + 0x1000) >>> 13)
    }
    if (exponent >= 31) {
        return sign | 0x7c00
    }
    // Adding half of the last kept bit rounds; a carry runs into the exponent, which is right.
    return (sign | (exponent << 10) | (fraction >>> 13)) + ((fraction >>> 12) & 1)
}

/** The value a 16-bit float holds. */
export function fromHalf(half: number): number {
    const sign = half & 0x8000 ? -1 : 1
    const exponent = (half >>> 10) & 0x1f
    const fraction = half & 0x3ff
    if (exponent === 0) {
        return sign * 2 ** -14 * (fraction / 1024)
    }
    if (exponent === 31) {
        return fraction === 0 ? sign * Infinity : Number.NaN
    }
    return sign * 2 ** (exponent - 15) * (1 + fraction / 1024)
}

/**
 * Which row of the pose table a character is on: `phase` is how far through its clip it is, as a fraction.
 * A looping clip wraps; any other holds its last frame. The vertex stage does the same sum (crowd.tsl.ts).
 */
export function crowdFrame(clip: CrowdClip, phase: number): number {
    const through = clip.loop ? phase - Math.floor(phase) : Math.min(Math.max(phase, 0), 0.9999)
    return clip.firstFrame + Math.min(clip.frames - 1, Math.floor(through * clip.frames))
}

/** Bone `bone`'s matrix in frame `frame`, applied to a point of the bind pose. Writes xyz into `out` at `at`. */
export function poseVertex(
    asset: CrowdAsset,
    frame: number,
    bone: number,
    x: number,
    y: number,
    z: number,
    out: Float32Array,
    at: number,
): void {
    const { poses, manifest } = asset
    const row = (frame * manifest.bones + bone) * CROWD_POSE_STRIDE
    for (let r = 0; r < 3; r++) {
        const m = row + r * 4
        out[at + r] =
            fromHalf(poses[m] ?? 0) * x +
            fromHalf(poses[m + 1] ?? 0) * y +
            fromHalf(poses[m + 2] ?? 0) * z +
            fromHalf(poses[m + 3] ?? 0)
    }
}
