/**
 * Seeded PRNG. Thin wrapper over pure-rand exposing pure `(rng) -> [value, rng]`
 * functions. The only source of randomness in the sim.
 *
 * `RngState` is the generator's internal state as plain numbers, so it lives
 * inside `State`, survives `JSON.stringify`, and makes replay total: there is
 * no hidden generator instance anywhere.
 */
import { uniformInt } from 'pure-rand/distribution/uniformInt'
import { xoroshiro128plus, xoroshiro128plusFromState } from 'pure-rand/generator/xoroshiro128plus'

/** Opaque to everything but this module. Plain data; do not interpret it. */
export type RngState = readonly number[]

/** The generator state a seed starts from. Same seed, same state, always. */
export function seedRng(seed: number): RngState {
    return xoroshiro128plus(seed).getState()
}

/**
 * One uniform integer in `[lo, hi]`, both included, plus the state to draw
 * from next. Callers thread the returned state; nothing here mutates.
 */
export function nextInt(rng: RngState, lo: number, hi: number): readonly [number, RngState] {
    const generator = xoroshiro128plusFromState(rng)
    const value = uniformInt(generator, lo, hi)
    return [value, generator.getState()]
}
