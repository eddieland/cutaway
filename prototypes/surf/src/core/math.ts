/** The arithmetic the simulation runs on. Only + - * / and Math.sqrt, which every engine must round the same way. */

export interface Vec3 {
    x: number
    y: number
    z: number
}

export const vec = (x: number, y: number, z: number): Vec3 => ({ x, y, z })

export const copyInto = (out: Vec3, from: Vec3): void => {
    out.x = from.x
    out.y = from.y
    out.z = from.z
}

export const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z

/** Not Math.hypot, whose last bit is the engine's own business: Math.sqrt must be exact, so replays agree. */
export const flatLength = (x: number, z: number): number =>
    // oxlint-disable-next-line unicorn/prefer-modern-math-apis -- hypot may differ between browsers, sqrt may not
    Math.sqrt(x * x + z * z)

export const horizontalSpeed = (v: Vec3): number => flatLength(v.x, v.z)

export const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value))

/**
 * A view angle is a whole number of steps, 65,536 to the turn, so a recorded input is exact. Heading 0 looks along -z
 * (three's camera) and grows to the left.
 */
export const TURN = 65_536
const QUARTER = TURN / 4

export const stepsFromRadians = (radians: number): number => wrapSteps(Math.round((radians / (2 * Math.PI)) * TURN))
export const radiansFromSteps = (steps: number): number => (steps / TURN) * 2 * Math.PI
export const wrapSteps = (steps: number): number => ((steps % TURN) + TURN) % TURN

/** Sine over the first quarter turn, by its series. Math.sin may differ in the last bit from one browser to the next. */
const quarterSine = (x: number): number => {
    const q = x * x
    return (
        x *
        (1 -
            (q / 6) *
                (1 - (q / 20) * (1 - (q / 42) * (1 - (q / 72) * (1 - (q / 110) * (1 - (q / 156) * (1 - q / 210)))))))
    )
}

/** Sine of an angle in whole turns. */
export const sinTurns = (turns: number): number => {
    const wrapped = turns - Math.floor(turns)
    const inHalf = wrapped >= 0.5 ? wrapped - 0.5 : wrapped
    const folded = inHalf > 0.25 ? 0.5 - inHalf : inHalf
    const value = quarterSine(folded * 2 * Math.PI)
    return wrapped >= 0.5 ? -value : value
}

export const sinSteps = (steps: number): number => sinTurns(steps / TURN)

export const cosSteps = (steps: number): number => sinSteps(steps + QUARTER)

/** The shortest signed way from one angle to another, in radians. */
export const angleBetween = (from: number, to: number): number => {
    const full = 2 * Math.PI
    const wrapped = (((to - from) % full) + full) % full
    return wrapped > Math.PI ? wrapped - full : wrapped
}

/** A small seeded generator (mulberry32): the same seed gives the same numbers on every machine. */
export const createRandom = (seed: number): (() => number) => {
    let a = Math.trunc(seed)
    return () => {
        a = Math.trunc(a + 0x6d_2b_79_f5)
        let t = Math.imul(a ^ (a >>> 15), 1 | a)
        t ^= t + Math.imul(t ^ (t >>> 7), 61 | t)
        return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
    }
}

/** A bell-shaped error with a standard deviation of 1. The bot's only: it uses Math.log and Math.cos. */
export const gaussian = (random: () => number): number =>
    Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random())
