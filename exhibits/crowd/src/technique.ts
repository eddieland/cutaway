/**
 * E4.3 Crowd: the technique.
 *
 * A rigged character is a mesh hung on a skeleton. To animate one the ordinary way, every frame, script
 * works out where each bone is, sends those matrices to the GPU, and draws: one skeleton, one upload and
 * one draw call per character. A few hundred characters use up a phone's frame.
 *
 * Baked animation turns that inside out. Before the page ever loads, every pose of every clip is worked out
 * once and written into a table: one row per frame of animation, a matrix per bone (the bake is
 * `tools/bake/src/crowd.ts`; the table's layout is `packages/core/src/crowd.ts`). The table is a texture.
 * At run time a character is three numbers: which clip, how far through it, how fast. The vertex stage
 * turns those into a row of the table and reads its bones from that row
 * (`packages/gfx/src/crowd.tsl.ts`, the page to read next). Ten thousand characters are one draw, and
 * script touches none of them.
 *
 * What is given up: a pose can only be one that was baked. No blending from a walk into a run, no head
 * that turns to look at you, no ragdoll; and motion advances a whole frame at a time (slow the clock to a
 * quarter and you can see it step).
 *
 * This file is what is left for script to do: decide who stands where on which clip, answer "which row is
 * this character reading now?" for the X-ray, and, for the break-it switch, pose skeletons the ordinary way.
 *
 * A note on `!`: TypeScript cannot prove that a typed-array index is in range, so reads are marked with `!`.
 */
import { CROWD_POSE_STRIDE, crowdFrame, fromHalf, hashCell, hashToFloat, nextHash } from '@cutaway/core'
import type { CrowdAsset, CrowdClip } from '@cutaway/core'

/** Meters between characters, and how tall one stands. */
export const SPACING_M = 1.15
export const HEIGHT_M = 1.1

/** The whole crowd as flat arrays: everything a character is, at run time. */
export interface CrowdLayout {
    readonly count: number
    readonly x: Float32Array
    readonly z: Float32Array
    readonly yawRad: Float32Array
    readonly scale: Float32Array
    /** Which clip, as an index into the bake's list. */
    readonly clip: Uint8Array
    /** Where in its clip the character was at time zero, 0..1. */
    readonly phase: Float32Array
    /** Clip lengths played per second: its own tempo. */
    readonly ratePerS: Float32Array
    /** The block's size on the ground. */
    readonly widthM: number
    readonly depthM: number
}

/** How far a place in the grid is from its middle, with depth counted double. */
function reachOf(place: number, columns: number, rows: number): number {
    return ((place % columns) - (columns - 1) / 2) ** 2 + (2 * (Math.floor(place / columns) - (rows - 1) / 2)) ** 2
}

/**
 * Step 1. Who stands where, doing what. Places are a grid of ranks, handed out from the middle outwards, so
 * the first N characters are always a filled oval, twice as wide as deep, and adding characters moves nobody.
 * Clip, beat and tempo are a hash of (seed, character): character 17 is the same in any crowd (E6.1).
 */
export function layOutCrowd(seed: number, count: number, clips: readonly CrowdClip[], fps: number): CrowdLayout {
    const columns = Math.max(1, Math.ceil(Math.sqrt(count * 2.6)))
    const rows = Math.max(1, Math.ceil(columns / 2))
    // Every place in the grid, nearest the middle first. Depth counts double, which makes the oval.
    const places = Array.from({ length: columns * rows }, (_, place) => place).toSorted(
        (a, b) => reachOf(a, columns, rows) - reachOf(b, columns, rows) || a - b,
    )
    const looping = clips.map((clip, index) => (clip.loop ? index : -1)).filter((index) => index >= 0)
    const layout: CrowdLayout = {
        count,
        x: new Float32Array(count),
        z: new Float32Array(count),
        yawRad: new Float32Array(count),
        scale: new Float32Array(count),
        clip: new Uint8Array(count),
        phase: new Float32Array(count),
        ratePerS: new Float32Array(count),
        widthM: columns * SPACING_M,
        depthM: rows * SPACING_M,
    }
    for (let i = 0; i < count; i++) {
        const place = places[i]!
        let h = hashCell(seed, i, 22)
        layout.x[i] = ((place % columns) - (columns - 1) / 2 + (hashToFloat(h) - 0.5) * 0.5) * SPACING_M
        h = nextHash(h)
        layout.z[i] = (Math.floor(place / columns) - (rows - 1) / 2 + (hashToFloat(h) - 0.5) * 0.5) * SPACING_M
        h = nextHash(h)
        layout.yawRad[i] = (hashToFloat(h) - 0.5) * 0.9
        h = nextHash(h)
        layout.scale[i] = 0.9 + hashToFloat(h) * 0.2
        h = nextHash(h)
        const clip = looping[Math.floor(hashToFloat(h) * looping.length)]!
        layout.clip[i] = clip
        h = nextHash(h)
        layout.phase[i] = hashToFloat(h)
        h = nextHash(h)
        // 0.85 to 1.15 of the speed the clip was authored at.
        layout.ratePerS[i] = ((0.85 + hashToFloat(h) * 0.3) * fps) / clips[clip]!.frames
    }
    return layout
}

/** How far back the first `count` characters reach from the middle, in meters: the oval's short radius. */
export function crowdReachM(count: number): number {
    // An oval of half-axes 2b and b holds 2 pi b^2 / spacing^2 places.
    return Math.sqrt(count / (2 * Math.PI)) * SPACING_M
}

/**
 * Step 2. The one sum the technique does per character: which row of the table is it on? The vertex stage
 * does this for every vertex of every character; script only does it for the one the X-ray points at, and
 * for the break-it switch.
 */
export function rowOf(layout: CrowdLayout, clips: readonly CrowdClip[], i: number, timeS: number): number {
    return crowdFrame(clips[layout.clip[i]!]!, layout.phase[i]! + timeS * layout.ratePerS[i]!)
}

/** The character nearest a point on the ground, or -1 when none is within a stride of it. */
export function pickCharacter(layout: CrowdLayout, count: number, x: number, z: number): number {
    let best = -1
    let bestD = SPACING_M * SPACING_M
    for (let i = 0; i < count; i++) {
        const dx = layout.x[i]! - x
        const dz = layout.z[i]! - z
        const d = dx * dx + dz * dz
        if (d < bestD) {
            bestD = d
            best = i
        }
    }
    return best
}

/**
 * Step 3, the break-it path only. The table unpacked for script: half floats to floats, and each bone's
 * three rows to a whole 4 x 4 matrix in the column-major layout three's `Matrix4` uses. An ordinary skinned
 * mesh would get these from an animation mixer walking its skeleton; here they are copied from the bake,
 * which is the cheapest that step can ever be.
 */
export function unpackPoses(asset: CrowdAsset): Float32Array {
    const { poses, manifest } = asset
    const matrices = new Float32Array(manifest.frames * manifest.bones * 16)
    for (let m = 0; m < manifest.frames * manifest.bones; m++) {
        for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 4; c++) {
                matrices[m * 16 + c * 4 + r] = fromHalf(poses[m * CROWD_POSE_STRIDE + r * 4 + c]!)
            }
        }
        matrices[m * 16 + 15] = 1
    }
    return matrices
}

/** Where a frame's matrices start in what `unpackPoses` returns: `bones` matrices of sixteen floats follow. */
export function frameOffset(asset: CrowdAsset, frame: number): number {
    return frame * asset.manifest.bones * 16
}
