/**
 * Chainage s is distance around the center line. Integrate a heading rather than
 * displacing a straight road sideways, or cars would accelerate in the bends.
 * Positive heading turns toward +X. At zero the road runs down -Z.
 */
const STEP_M = 2
const START_M = -200
const COUNT = 12000
const xs = new Float32Array(COUNT)
const zs = new Float32Array(COUNT)
const bends = new Float32Array(COUNT)

export function heading(s: number): number {
    return -0.415 * Math.sin(s / 104) + 0.22 * Math.sin(s / 235) + 0.116 * Math.sin(s / 47)
}

export function height(s: number): number {
    return 10 * Math.cos((s + 126) / 84) + 7.5 * Math.sin(s / 177) + 1.45 * Math.cos((s - 25) / 38)
}

export function grade(s: number): number {
    return (height(s + 1) - height(s - 1)) / 2
}

let x = 0
let z = 0
for (let i = 0; i < COUNT; i++) {
    const s = START_M + i * STEP_M
    const turn = heading(s + STEP_M / 2)
    xs[i] = x
    zs[i] = z
    bends[i] = (heading(s + 1) - heading(s - 1)) / 2
    x += Math.sin(turn) * STEP_M
    z -= Math.cos(turn) * STEP_M
}

export function bend(s: number): number {
    return bends[Math.round((s - START_M) / STEP_M)] ?? 0
}

function at(table: Float32Array, s: number): number {
    const t = (s - START_M) / STEP_M
    const i = Math.floor(t)
    return (table[i] ?? 0) * (i + 1 - t) + (table[i + 1] ?? 0) * (t - i)
}

export function east(s: number): number {
    return at(xs, s)
}

export function north(s: number): number {
    return at(zs, s)
}
