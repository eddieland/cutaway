/**
 * Integer arithmetic helpers. The sim is fixed-point: every quantity is an
 * integer and every multiplier is in `tuning.scale` units. Floating point
 * would make replay depend on the engine (ADR 0001).
 */

/**
 * Exact integer division, written without `Math.floor` so the intent is on the
 * page. It floors a non-negative `a` and truncates a negative one toward 0,
 * and it never returns -0. `b` must be positive.
 */
export function idiv(a: number, b: number): number {
    return (a - (a % b)) / b
}

/** Confines `value` to `[lo, hi]`. Every meter and stat passes through here. */
export function clamp(value: number, lo: number, hi: number): number {
    if (value < lo) {
        return lo
    }
    if (value > hi) {
        return hi
    }
    return value
}
