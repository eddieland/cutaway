/**
 * E4.1 Swarm: the update rule, in script.
 *
 * Every particle is two vec4s, laid out exactly as the GPU buffers hold them:
 *
 *   position  x, y, z, temper     temper (0.5 to 1.5) makes each particle orbit at its own radius
 *   velocity  x, y, z, unused     the fourth lane keeps each particle 16 bytes, which a GPU likes
 *
 * One step, for every particle on its own (no particle reads another, which is what lets a GPU run them all at
 * once):
 *
 *   1. pull:  accelerate towards the target, with a strength that does not depend on distance
 *   2. swirl: accelerate sideways round the vertical line through the target, harder for a higher temper
 *   3. drag:  lose a share of the velocity, so speeds settle instead of growing
 *   4. move:  position += velocity * dt
 *
 * The balance of the three forces puts each particle on an orbit whose radius grows with its temper, so the swarm
 * settles into a disk round the target and streams after it when the target moves.
 *
 * `swarm.tsl.ts` is this same rule as a compute kernel. The break-it switch runs this one instead.
 */
import type { Rng } from '@cutaway/core'

/** Floats per particle in each buffer. */
export const LANES = 4
/** Sideways acceleration for a particle of temper 1, meters per second squared. */
export const SWIRL_M_PER_S2 = 16
/** Share of the velocity lost per second. */
export const DRAG_PER_S = 1.6
/** Keeps the pull finite when a particle sits on the target: distance is measured as sqrt(d² + this²). */
export const SOFTENING_M = 1
/** Where the swarm starts: a ball round the origin, lifted off the ground. */
export const START_RADIUS_M = 22
export const TEMPER_MIN = 0.5
export const TEMPER_MAX = 1.5

export interface SwarmState {
    /** x, y, z, temper per particle. */
    readonly position: Float32Array
    /** x, y, z, 0 per particle. */
    readonly velocity: Float32Array
    readonly capacity: number
}

export interface Target {
    x: number
    y: number
    z: number
}

/** Scatter `capacity` particles at rest through a ball. The same seed gives the same swarm. */
export function seedSwarm(rng: Rng, capacity: number): SwarmState {
    const position = new Float32Array(capacity * LANES)
    const velocity = new Float32Array(capacity * LANES)
    for (let i = 0; i < capacity; i++) {
        // A point in the ball by rejection: uniform, and simple to read.
        let x = rng.range(-1, 1)
        let y = rng.range(-1, 1)
        let z = rng.range(-1, 1)
        while (x * x + y * y + z * z > 1) {
            x = rng.range(-1, 1)
            y = rng.range(-1, 1)
            z = rng.range(-1, 1)
        }
        const at = i * LANES
        position[at] = x * START_RADIUS_M
        position[at + 1] = 6 + y * START_RADIUS_M * 0.3
        position[at + 2] = z * START_RADIUS_M
        position[at + 3] = rng.range(TEMPER_MIN, TEMPER_MAX)
    }
    return { position, velocity, capacity }
}

/**
 * Advance particles `from` (inclusive) to `to` (exclusive) by one step of `dtS` seconds. This loop is the cost
 * the break-it switch shows: one pass over every particle, in script, every frame.
 */
export function stepSwarm(
    state: SwarmState,
    from: number,
    to: number,
    target: Target,
    pullMPerS2: number,
    dtS: number,
): void {
    const { position: p, velocity: v } = state
    const keep = 1 - DRAG_PER_S * dtS
    for (let i = from; i < to; i++) {
        const at = i * LANES
        const temper = p[at + 3] ?? 1
        const dx = target.x - (p[at] ?? 0)
        const dy = target.y - (p[at + 1] ?? 0)
        const dz = target.z - (p[at + 2] ?? 0)
        // oxlint-disable-next-line unicorn/prefer-modern-math-apis -- this loop is the measured cost; hypot is slower
        const distance = Math.sqrt(dx * dx + dy * dy + dz * dz + SOFTENING_M * SOFTENING_M)
        // 1. Pull: the direction to the target, at a fixed strength.
        const pull = pullMPerS2 / distance
        // 2. Swirl: the direction to the target turned a quarter round the vertical, at a strength set by temper.
        const swirl = (SWIRL_M_PER_S2 * temper) / distance
        const ax = dx * pull - dz * swirl
        const ay = dy * pull
        const az = dz * pull + dx * swirl
        // 3. Drag, then 4. move.
        const vx = ((v[at] ?? 0) + ax * dtS) * keep
        const vy = ((v[at + 1] ?? 0) + ay * dtS) * keep
        const vz = ((v[at + 2] ?? 0) + az * dtS) * keep
        v[at] = vx
        v[at + 1] = vy
        v[at + 2] = vz
        p[at] = (p[at] ?? 0) + vx * dtS
        p[at + 1] = (p[at + 1] ?? 0) + vy * dtS
        p[at + 2] = (p[at + 2] ?? 0) + vz * dtS
    }
}

/**
 * The fastest any particle can go: the largest acceleration divided by the drag. Each step adds at most
 * `accel * dt` and then keeps `1 - drag * dt` of the total, so a speed above this always shrinks.
 */
export function speedBoundMPerS(pullMPerS2: number): number {
    return (pullMPerS2 + SWIRL_M_PER_S2 * TEMPER_MAX) / DRAG_PER_S
}

/** Particles within `radiusM` of the target. For tests, and nothing per frame. */
export function countNear(state: SwarmState, count: number, target: Target, radiusM: number): number {
    const p = state.position
    let near = 0
    for (let i = 0; i < count; i++) {
        const at = i * LANES
        const dx = (p[at] ?? 0) - target.x
        const dy = (p[at + 1] ?? 0) - target.y
        const dz = (p[at + 2] ?? 0) - target.z
        near += dx * dx + dy * dy + dz * dz <= radiusM * radiusM ? 1 : 0
    }
    return near
}
