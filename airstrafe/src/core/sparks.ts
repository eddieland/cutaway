import type { Course, LinePoint } from './course.ts'
import { cosSteps, flatLength, sinSteps, stepsFromRadians, vec } from './math.ts'
import type { Vec3 } from './math.ts'
import type { Run } from './run.ts'

/**
 * Sparks: lights to fly through, laid out from the course's own line. They are a pure function of the course and the
 * use, and what a run collects is a pure function of where it went. So the inputs alone replay both, and a run with
 * sparks moves exactly like one without.
 */
export type SparkUse = 'guide' | 'dare' | 'flow'

export interface Spark {
    /** The middle of the light. */
    at: Vec3
    heading: number
    /** Distance along the line. Sparks are in this order. */
    s: number
    section: number
    /** How far to the right of the line it hangs. */
    aside: number
    /** Dares only: where on the ramp it tempts you. */
    dare: DareKind | null
}

export type DareKind = 'high' | 'gap'

/** From the feet to the middle of the body. */
const BODY_HALF = 36
/** How near the body has to pass. The hull is 16 wide, so this forgives a lot. */
export const REACH = 90
/** A dare asks for more, or the safe line would sweep it up in passing. */
export const DARE_REACH = 60
export const reachOf = (spark: Spark): number => (spark.dare === null ? REACH : DARE_REACH)
/** Time between two sparks at the speed the course was laid out for. */
const EVERY_S = 0.4
const LEAST_APART = 260
/** The first ones come once the first ramp is under you, and the last leave the finish ring alone. */
const LEAD_IN = 260
const LEAD_OUT = 200
/**
 * A run flies higher than the line in a gap, because every ramp starts under the arc that leads to it. The sparks show
 * where you fly: they rise this far by the end of a gap, and come down to the line over the first stretch of the ramp.
 */
const FLIGHT_RISE = 105
const LANDING = 550
/** Going high for a dare costs speed, so the arc after it is this much lower than the usual one. */
const DARE_ARC_BELOW = 55

/**
 * The trail hangs a little below the line. Someone who only chases it errs toward the ridge, and over the ridge is the
 * worse way to go. Further down helps them more, and starts to cost the better players (docs/SPARKS.md).
 */
const TRAIL_BELOW = 25

interface Face {
    half: number
    slant: number
    /** From the ridge out to the line. */
    inset: number
}

/** The shape of a section's ramp, read off the ramp as it was built, so width and steepness sliders count. */
const faceOf = (course: Course, section: number): Face => {
    const shape = course.ramps.find(({ name }) => name === course.sections[section]?.name)
    const start = course.line.find((point) => point.section === section && point.side !== 0)
    if (shape === undefined || start === undefined) {
        return { half: 1, slant: 0, inset: 0 }
    }
    const ridge = shape.ridge[0]
    const edge = shape.right[0]
    const half = flatLength(edge.x - ridge.x, edge.z - ridge.z)
    return {
        half,
        slant: (ridge.y - edge.y) / half,
        inset: flatLength(start.at.x - ridge.x, start.at.z - ridge.z),
    }
}

interface Place {
    from: LinePoint
    to: LinePoint
    t: number
}

const placeAt = (line: readonly LinePoint[], s: number): Place | null => {
    for (let i = 0; i + 1 < line.length; i += 1) {
        const from = line[i]
        const to = line[i + 1]
        if (from !== undefined && to !== undefined && s >= from.s && s < to.s) {
            return { from, to, t: (s - from.s) / (to.s - from.s) }
        }
    }
    return null
}

/** Which side of the ridge the section rides: 1 when the ramp is on the left. */
const sideOf = (course: Course, section: number): number =>
    course.line.find((point) => point.section === section && point.side !== 0)?.side ?? 1

/** The stretch of the line that lies on a section's ramp. */
const rampSpan = (course: Course, section: number): { start: number; end: number } => {
    const on = course.line.filter((point) => point.section === section && point.side !== 0)
    return { start: on[0]?.s ?? 0, end: on.at(-1)?.s ?? 0 }
}

/** How far over the line a run flies here. */
const flightRise = (course: Course, s: number, section: number): number => {
    const { start, end } = rampSpan(course, section)
    if (s > end) {
        const next = course.sections[section + 1]?.s ?? course.length
        const t = Math.min(1, (s - end) / (next - end))
        return FLIGHT_RISE * t * (2 - t)
    }
    return section === 0 ? 0 : FLIGHT_RISE * Math.max(0, 1 - (s - start) / LANDING)
}

/** Hang a spark beside the line, `out` units away from the ridge, on the slope of the ramp it belongs to. */
const hang = (course: Course, s: number, out: number, dare: DareKind | null = null): Spark | null => {
    const place = placeAt(course.line, s)
    if (place === null) {
        return null
    }
    const { from, to, t } = place
    const heading = from.heading + (to.heading - from.heading) * t
    const steps = stepsFromRadians(heading)
    const { slant } = faceOf(course, from.section)
    const aside = out * sideOf(course, from.section)
    return {
        at: vec(
            from.at.x + (to.at.x - from.at.x) * t + cosSteps(steps) * aside,
            from.at.y + (to.at.y - from.at.y) * t - out * slant + BODY_HALF + flightRise(course, s, from.section),
            from.at.z + (to.at.z - from.at.z) * t - sinSteps(steps) * aside,
        ),
        heading,
        s,
        section: from.section,
        aside,
        dare,
    }
}

/** The speed the course was laid out for, between the start of one ramp and the next. */
const speedAt = (course: Course, s: number): number => {
    const next = course.sections.findIndex((section) => section.s > s)
    const from = course.sections[(next === -1 ? course.sections.length : next) - 1]
    const to = course.sections[next]
    if (from === undefined || to === undefined) {
        return from?.speed ?? 1000
    }
    return from.speed + ((to.speed - from.speed) * (s - from.s)) / (to.s - from.s)
}

/** A trail down the whole line. Guide and flow share it: they differ in what the game makes of a miss. */
const layTrail = (course: Course): Spark[] => {
    const sparks: Spark[] = []
    let s = (course.sections[0]?.s ?? 0) + LEAD_IN
    while (s < course.length - LEAD_OUT) {
        const spark = hang(course, s, TRAIL_BELOW)
        if (spark !== null) {
            sparks.push(spark)
        }
        s += Math.max(LEAST_APART, speedAt(course, s) * EVERY_S)
    }
    return sparks
}

export interface Dare {
    /** The section's name in the course. */
    ramp: string
    kind: DareKind
    /** Where along the ramp, or along the gap after it, from 0 to 1. */
    along: number
    /** Where across the ramp's width, from the ridge (0) to the lower edge (1). The line is at 0.42. */
    across: number
}

/**
 * High near the ridge, where a step more is over the top, or high across a gap, which you have to leave high for. Low
 * ones were tried and dropped: a dive gains speed, so they cost nothing (docs/SPARKS.md).
 */
const DARES: Record<string, readonly Dare[]> = {
    'first-light': [
        { ramp: 'hold', kind: 'high', along: 0.6, across: 0.1 },
        { ramp: 'swap', kind: 'gap', along: 0.5, across: 0.14 },
        { ramp: 'bend', kind: 'gap', along: 0.5, across: 0.14 },
        { ramp: 'fly', kind: 'high', along: 0.6, across: 0.08 },
    ],
    'long-water': [
        { ramp: 'slip', kind: 'high', along: 0.6, across: 0.1 },
        { ramp: 'lean', kind: 'gap', along: 0.5, across: 0.14 },
        { ramp: 'hook', kind: 'gap', along: 0.5, across: 0.14 },
        { ramp: 'climb', kind: 'high', along: 0.55, across: 0.1 },
        { ramp: 'answer', kind: 'gap', along: 0.5, across: 0.2 },
        { ramp: 'last', kind: 'high', along: 0.5, across: 0.1 },
    ],
}

const hangDare = (course: Course, dare: Dare): Spark | null => {
    const section = course.sections.findIndex(({ name }) => name === dare.ramp)
    const { start, end } = rampSpan(course, section)
    const { half, inset } = faceOf(course, section)
    const next = course.sections[section + 1]?.s ?? course.length
    const s = dare.kind === 'gap' ? end + (next - end) * dare.along : start + (end - start) * dare.along
    const spark = section === -1 ? null : hang(course, s, dare.across * half - inset, dare.kind)
    if (spark !== null && dare.kind === 'gap') {
        spark.at.y -= DARE_ARC_BELOW
    }
    return spark
}

export const laySparks = (course: Course, use: SparkUse): Spark[] => {
    if (course.terrain !== null) {
        return []
    }
    if (use !== 'dare') {
        return layTrail(course)
    }
    return (DARES[course.spec.id] ?? []).flatMap((dare) => hangDare(course, dare) ?? [])
}

/** What one run has done with the sparks. */
export interface Haul {
    taken: boolean[]
    count: number
    /** Taken in a row, without passing one by. */
    chain: number
    longest: number
    /** The spark taken in the last step, or -1. */
    took: number
    /** Whether one was passed by in the last step. */
    missed: boolean
    /** The first spark not yet passed. */
    next: number
    /** Where the body was a step ago: the reach is swept from there. */
    from: Vec3
}

export const createHaul = (sparks: readonly Spark[], run: Run): Haul => ({
    taken: sparks.map(() => false),
    count: 0,
    chain: 0,
    longest: 0,
    took: -1,
    missed: false,
    next: 0,
    from: { ...run.mover.position },
})

/** How near the body came to a point on its way through one step, squared. */
const nearest = (from: Vec3, to: Vec3, point: Vec3): number => {
    const dx = to.x - from.x
    const dz = to.z - from.z
    const long = dx * dx + dz * dz
    const t = long === 0 ? 1 : ((point.x - from.x) * dx + (point.z - from.z) * dz) / long
    const at = t < 0 ? 0 : t > 1 ? 1 : t
    const x = from.x + dx * at - point.x
    const z = from.z + dz * at - point.z
    // The body is as tall as a person, so a spark level with any part of it is level with it.
    const above = Math.max(0, Math.abs(from.y + (to.y - from.y) * at + BODY_HALF - point.y) - BODY_HALF)
    return x * x + z * z + above * above
}

/** Call after every step of a run. It reads where the run went, and never touches it. */
export const collect = (sparks: readonly Spark[], haul: Haul, run: Run): void => {
    haul.took = -1
    haul.missed = false
    const { position } = run.mover
    if (run.news === 'fall') {
        // A fall gives the ramp back with its sparks on it, and takes what they were worth.
        const again = run.phase === 'ready' ? 0 : run.section
        for (const [i, spark] of sparks.entries()) {
            if (spark.section >= again && haul.taken[i] === true) {
                haul.taken[i] = false
                haul.count -= 1
            }
        }
        const back = sparks.findIndex((spark) => spark.section >= again)
        haul.next = back === -1 ? sparks.length : back
        haul.chain = 0
    } else if (run.phase !== 'finished' || run.news === 'finish') {
        const here = run.course.line[run.lineIndex]?.s ?? 0
        for (let i = haul.next; i < sparks.length; i += 1) {
            const spark = sparks[i]
            if (spark === undefined || spark.s > here + 600) {
                break
            }
            if (haul.taken[i] !== true && nearest(haul.from, position, spark.at) <= reachOf(spark) ** 2) {
                haul.taken[i] = true
                haul.took = i
                haul.count += 1
                haul.chain += 1
                haul.longest = Math.max(haul.longest, haul.chain)
            }
        }
        for (let spark = sparks[haul.next]; spark !== undefined; spark = sparks[haul.next]) {
            const steps = stepsFromRadians(spark.heading)
            const past = -(position.x - spark.at.x) * sinSteps(steps) - (position.z - spark.at.z) * cosSteps(steps)
            if (past <= reachOf(spark) || spark.s > here + 600) {
                break
            }
            if (haul.taken[haul.next] !== true) {
                haul.missed = true
                haul.chain = 0
            }
            haul.next += 1
        }
    }
    haul.from.x = position.x
    haul.from.y = position.y
    haul.from.z = position.z
}
