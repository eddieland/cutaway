/**
 * The exploded frame's layout (E5.1, E7.1): passes laid along a line in the order they ran, each taking as much line
 * as it took milliseconds, so the stack is a ruler and its widest gap the pass to look at first.
 */

/**
 * Where each layer of the exploded frame stands. `ms[i]` is the time of the plan's pass i; the stack runs from the
 * frame's first instant at the back to its last at the front (position 0), `metersPerMs` to the millisecond. A
 * layer stands where its pass finished, since that is when its picture exists; the gap behind it is its duration.
 * Writes positions (meters, zero or negative) into `out` and returns the frame's total in milliseconds.
 */
export function layoutStack(ms: ArrayLike<number>, count: number, metersPerMs: number, out: Float64Array): number {
    let totalMs = 0
    for (let i = 0; i < count; i++) {
        totalMs += Math.max(0, ms[i] ?? 0)
    }
    let endMs = 0
    for (let i = 0; i < count; i++) {
        endMs += Math.max(0, ms[i] ?? 0)
        out[i] = (endMs - totalMs) * metersPerMs
    }
    return totalMs
}

/**
 * Meters per millisecond, so the whole stack is `lengthM` long whatever the device: a phone's 2 ms and a software
 * renderer's 2,000 ms both fill the view, and the ruler's numbers say which it was. Below `floorMs` the scale stops
 * growing, so a frame that is nearly free looks nearly free.
 */
export function stackScale(totalMs: number, lengthM: number, floorMs = 0.5): number {
    return lengthM / Math.max(totalMs, floorMs)
}

/** The ruler's tick spacing: 1, 2 or 5 times a power of ten, giving at most `maxTicks` ticks along `totalMs`. */
export function rulerStepMs(totalMs: number, maxTicks = 12): number {
    const rough = Math.max(totalMs, 1e-3) / maxTicks
    const power = 10 ** Math.floor(Math.log10(rough))
    for (const multiple of [1, 2, 5, 10]) {
        if (power * multiple >= rough) {
            return power * multiple
        }
    }
    return power * 10
}
