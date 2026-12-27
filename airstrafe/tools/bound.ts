import type { Course } from '../src/core/course.ts'
import type { Settings } from '../src/core/settings.ts'
import { steppingOf } from '../src/core/settings.ts'

interface Spot {
    x: number
    z: number
}
/** One crossing line of the course: everything with `x * nx + z * nz >= c` is past it. */
interface Crossing {
    nx: number
    nz: number
    c: number
}

const far = (a: Spot, b: Spot): number => Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2)
const past = ({ nx, nz, c }: Crossing, { x, z }: Spot): number => x * nx + z * nz - c

/** The best place to touch a crossing on the way from one spot to another: on the straight way, or as light bounces. */
const touchBetween = (line: Crossing, a: Spot, b: Spot): Spot => {
    const da = past(line, a)
    const db = past(line, b)
    if (da >= 0) {
        return a
    }
    const mirrored = db >= 0 ? b : { x: b.x - 2 * db * line.nx, z: b.z - 2 * db * line.nz }
    const share = -da / (Math.abs(db) - da)
    return { x: a.x + (mirrored.x - a.x) * share, z: a.z + (mirrored.z - a.z) * share }
}

/** The shortest way from the first spot past these crossings in order: pull it tight until it stops. */
const pullTight = (lines: readonly Crossing[], guess: Spot[]): Spot[] => {
    const spots = guess
    for (let round = 0; round < 20_000; round += 1) {
        let moved = 0
        for (const [i, line] of lines.entries()) {
            const before = spots[i]
            const at = spots[i + 1]
            if (before === undefined || at === undefined) {
                continue
            }
            const after = spots[i + 2]
            const back = Math.min(0, past(line, before))
            const straight = { x: before.x - back * line.nx, z: before.z - back * line.nz }
            const next = after === undefined ? straight : touchBetween(line, before, after)
            moved = Math.max(moved, far(at, next))
            spots[i + 1] = next
        }
        if (moved < 1e-4) {
            break
        }
    }
    return spots
}

/**
 * The least distance over the ground from a start past every crossing line of the course in order, which is all
 * that a run is checked for. It starts with the last crossing alone and adds the one missed by most, until none is
 * missed. Crossings left out can only make it shorter, so it is never too long for that reason.
 * Checked against another solver for starts within 2,000 units of the middle. Far outside, pulling one spot at a time
 * can stick, and the way comes out too long.
 */
export const shortest = ({ line, startZone }: Course, start: Spot): number => {
    const all = line.flatMap(({ at, heading }) => {
        const nx = -Math.sin(heading)
        const nz = -Math.cos(heading)
        return at.z < -startZone ? [{ nx, nz, c: at.x * nx + at.z * nz }] : []
    })
    let used = [all.length - 1]
    let spots: Spot[] = []
    for (;;) {
        const lines = used.flatMap((i) => all[i] ?? [])
        const guess = [start, ...used.flatMap((i) => line.at(i - all.length)?.at ?? [])]
        spots = pullTight(lines, guess)
        // Walk it, and see which crossing is not made in its turn.
        let worst = -1
        let missed = 0.5
        for (let leg = 0; leg < used.length; leg += 1) {
            const to = spots[leg + 1]
            for (let i = (used[leg - 1] ?? -1) + 1; to !== undefined && i < (used[leg] ?? 0); i += 1) {
                const short = -past(all[i] ?? { nx: 0, nz: 0, c: 0 }, to)
                if (short > missed) {
                    missed = short
                    worst = i
                }
            }
        }
        if (worst === -1) {
            break
        }
        used = [...used, worst].toSorted((a, b) => a - b)
    }
    return spots.reduce((sum, spot, i) => sum + far(spot, spots[i - 1] ?? spot), 0)
}

/**
 * A time that nobody beats who comes over the start line here, with this speed, rise and height. Speed has two sources.
 * In the air a step adds at most the air cap squared to the speed squared, and that only for a perfect strafe. And
 * height turns into speed: here all of it, at the start line, down to the lowest floor of the course. Touching a ramp
 * only takes. The strafe assist is a third source and skis are a fourth, so with either there is no such time.
 */
export const boundMs = (
    course: Course,
    settings: Settings,
    entry: { x: number; y: number; z: number; speed: number; rise: number },
): number | null => {
    if (settings.ski !== null || settings.difficulty.strafeAssist > 0) {
        return null
    }
    const { wallMs, stepMs } = steppingOf(settings)
    const dt = stepMs / 1000
    const goal = shortest(course, entry)
    const lowest = Math.min(...course.line.map(({ floor }) => floor))
    const given = entry.speed ** 2 + entry.rise ** 2 + 2 * settings.difficulty.gravity * (entry.y - lowest)
    let at = 0
    let steps = 0
    while (at < goal) {
        steps += 1
        at += Math.sqrt(given + steps * settings.engine.airSpeedCap ** 2) * dt
    }
    return steps * wallMs
}
