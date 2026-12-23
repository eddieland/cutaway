/**
 * A driver's brain: a network of ten neurons that turns eight numbers into two. The Learning wing's exhibits all train
 * this one network, each in its own way; how it thinks never changes, only the 90 weights do.
 */
import { hashCell } from '@cutaway/core'

/** What a driver senses: seven distances to the edge of the road, and its own speed. Each is about 0 to 1. */
export const INPUTS = 8
export const HIDDEN = 8
/** What a driver does: steer (-1 is full left) and pedal (-1 is brake, 1 is gas). */
export const OUTPUTS = 2
/** Each neuron has one weight for every number it reads, and one more, its bias, which it adds whatever it reads. */
export const WEIGHTS = HIDDEN * (INPUTS + 1) + OUTPUTS * (HIDDEN + 1)
/** Where the second layer's weights start. */
export const OUTPUT_AT = HIDDEN * (INPUTS + 1)

/**
 * One layer of neurons. Each adds up its inputs, every one times its own weight, then its bias, and squashes the
 * sum into -1..1. The squash is what lets a second layer do more than the first: without it, two layers would be
 * one layer in disguise.
 */
export function layer(
    weights: Float32Array | Float64Array,
    at: number,
    from: Float32Array | Float64Array,
    into: Float32Array | Float64Array,
): void {
    const stride = from.length + 1
    for (let n = 0; n < into.length; n++) {
        const row = at + n * stride
        let sum = weights[row + from.length] ?? 0
        for (let i = 0; i < from.length; i++) {
            sum += (weights[row + i] ?? 0) * (from[i] ?? 0)
        }
        into[n] = Math.tanh(sum)
    }
}

/** A driver's thought: what it senses becomes eight hidden numbers, and those become what it does. */
export interface Thought {
    readonly senses: Float32Array
    readonly hidden: Float32Array
    readonly action: Float32Array
}

export function createThought(): Thought {
    return {
        senses: new Float32Array(INPUTS),
        hidden: new Float32Array(HIDDEN),
        action: new Float32Array(OUTPUTS),
    }
}

/** Think: `thought.senses` in, `thought.action` out. The driver is the 90 weights that start at `at`. */
export function think(weights: Float32Array, at: number, thought: Thought): void {
    layer(weights, at, thought.senses, thought.hidden)
    layer(weights, at + OUTPUT_AT, thought.hidden, thought.action)
}

/**
 * A random number with a bell-shaped spread, about -3 to 3, that depends only on where it is used: the same seed,
 * generation, driver and weight always give the same number, on any device and in any order. The four bytes of a
 * hash are four dice, and the sum of a few dice is bell-shaped.
 */
export function bell(seed: number, generation: number, driver: number, weight: number): number {
    const h = hashCell(hashCell(seed, generation, driver), weight, 0)
    const dice = (h & 255) + ((h >>> 8) & 255) + ((h >>> 16) & 255) + (h >>> 24)
    return (dice / 255 - 2) * Math.sqrt(3)
}
