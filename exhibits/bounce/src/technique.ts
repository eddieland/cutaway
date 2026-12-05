/**
 * E5.4 Bounce, the part only the exhibit has: probes going stale, and being gathered again.
 *
 * The light itself is in three files in `packages/core`, written to be read in this order:
 *
 *   sh.ts            how a probe stores light: twelve floats
 *   probe-gather.ts  how a probe gets its light: rays, and what each one sees. This is the bake
 *   probe-grid.ts    how a pixel reads the probes: the blend of the eight round it, and the visibility test
 *
 * A baked probe is a memory of the light at one moment. Move something and the memory is wrong: the probes near the
 * red wall still hold its red after it has gone, and the place it has gone to gets none. Nothing in the frame notices,
 * because the frame only reads probes. So somebody has to say which probes a change has spoiled, and gather them
 * again; and gathering is the slow part, so it is rationed: a few probes a frame, the ones that matter most first.
 */
import { probePosition } from '@cutaway/core'
import type { ProbeGridShape } from '@cutaway/core'

/** Something that moved disturbs the light this far round it. Further off, the change is too faint to chase. */
export const STALE_REACH_M = 4.5
/** Probes gathered again in one frame: about 200 rays each, in script, inside a 5 ms budget. */
export const RELIGHT_PER_FRAME = 4

/** Which probes hold out-of-date light. */
export interface StaleSet {
    /** 1 for a stale probe. */
    readonly flags: Uint8Array
    /** How many are flagged. */
    count: number
}

export function createStaleSet(probes: number): StaleSet {
    return { flags: new Uint8Array(probes), count: 0 }
}

const at = new Float32Array(3)

/**
 * Something that fills the box from (minX, minZ) to (maxX, maxZ) on the ground has appeared, or gone. Flag every
 * probe within `STALE_REACH_M` of it. Returns how many were newly flagged.
 *
 * Moving a wall is two calls: one for where it was, one for where it is.
 */
export function markStale(
    grid: ProbeGridShape,
    stale: StaleSet,
    minX: number,
    minZ: number,
    maxX: number,
    maxZ: number,
): number {
    const probes = grid.nx * grid.ny * grid.nz
    let marked = 0
    for (let index = 0; index < probes; index++) {
        if (stale.flags[index] === 1) {
            continue
        }
        probePosition(grid, index, at)
        // Distance from the probe to the box, across the ground: zero inside it.
        const dx = Math.max(minX - at[0]!, 0, at[0]! - maxX)
        const dz = Math.max(minZ - at[2]!, 0, at[2]! - maxZ)
        if (dx * dx + dz * dz <= STALE_REACH_M * STALE_REACH_M) {
            stale.flags[index] = 1
            marked += 1
        }
    }
    stale.count += marked
    return marked
}

/** Every probe is out of date: a grid that was never baked. */
export function markAllStale(stale: StaleSet): void {
    stale.flags.fill(1)
    stale.count = stale.flags.length
}

/**
 * The stale probe nearest the point (x, y, z), or -1 when none is left. The nearest first, because the viewer is
 * looking at the thing that moved, and the probes beside it are the ones that are most wrong.
 */
export function nearestStale(grid: ProbeGridShape, stale: StaleSet, x: number, y: number, z: number): number {
    let best = -1
    let bestSq = Infinity
    if (stale.count === 0) {
        return best
    }
    for (let index = 0; index < stale.flags.length; index++) {
        if (stale.flags[index] === 0) {
            continue
        }
        probePosition(grid, index, at)
        const sq = (at[0]! - x) ** 2 + (at[1]! - y) ** 2 + (at[2]! - z) ** 2
        if (sq < bestSq) {
            bestSq = sq
            best = index
        }
    }
    return best
}

/**
 * One frame's ration. Gather up to `budget` stale probes again, nearest (x, y, z) first; `gather(index)` does the
 * work (it is `gatherProbe` from core, the bake's own function) and says how many rays it cast. Returns the rays
 * cast this frame.
 */
export function relight(
    grid: ProbeGridShape,
    stale: StaleSet,
    budget: number,
    x: number,
    y: number,
    z: number,
    gather: (index: number) => number,
): number {
    let rays = 0
    for (let n = 0; n < budget; n++) {
        const index = nearestStale(grid, stale, x, y, z)
        if (index < 0) {
            break
        }
        rays += gather(index)
        stale.flags[index] = 0
        stale.count -= 1
    }
    return rays
}
