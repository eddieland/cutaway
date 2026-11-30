/** What a ray through the blocks ran into. */
export interface BlockHit {
    /** The solid block that stopped the ray. */
    x: number
    y: number
    z: number
    /** The empty block the ray was in just before: where a placed block goes. */
    beforeX: number
    beforeY: number
    beforeZ: number
}

/**
 * Walk a ray through the grid of blocks, one block at a time, until it enters a solid one.
 * At each step it crosses into whichever neighbour's wall is nearest along the ray, so no
 * block the ray touches is skipped. Writes the answer into `out` and returns true, or returns
 * false if nothing solid lies within `reachM`.
 *
 * (dx, dy, dz) need not be unit length. `solid` answers for one block; it is asked a few
 * hundred times for a tap, never per frame.
 */
export function pickBlock(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    reachM: number,
    solid: (x: number, y: number, z: number) => boolean,
    out: BlockHit,
): boolean {
    const length = Math.hypot(dx, dy, dz)
    const origin = [ox, oy, oz]
    const direction = [dx / length, dy / length, dz / length]
    const block = [Math.floor(ox), Math.floor(oy), Math.floor(oz)]
    const step = [0, 0, 0]
    /** Distance along the ray to the next wall on each axis, and between walls on that axis. */
    const next = [Infinity, Infinity, Infinity]
    const between = [Infinity, Infinity, Infinity]
    for (let axis = 0; axis < 3; axis++) {
        const d = direction[axis] ?? 0
        if (d === 0) {
            continue
        }
        step[axis] = d > 0 ? 1 : -1
        between[axis] = Math.abs(1 / d)
        const wall = (block[axis] ?? 0) + (d > 0 ? 1 : 0)
        next[axis] = (wall - (origin[axis] ?? 0)) / d
    }
    let travelled = 0
    while (travelled <= reachM) {
        // The axis whose wall comes first.
        const [nx = Infinity, ny = Infinity, nz = Infinity] = next
        const axis = nx <= ny && nx <= nz ? 0 : ny <= nz ? 1 : 2
        out.beforeX = block[0] ?? 0
        out.beforeY = block[1] ?? 0
        out.beforeZ = block[2] ?? 0
        travelled = next[axis] ?? Infinity
        block[axis] = (block[axis] ?? 0) + (step[axis] ?? 0)
        next[axis] = travelled + (between[axis] ?? Infinity)
        if (travelled <= reachM && solid(block[0] ?? 0, block[1] ?? 0, block[2] ?? 0)) {
            out.x = block[0] ?? 0
            out.y = block[1] ?? 0
            out.z = block[2] ?? 0
            return true
        }
    }
    return false
}
