import type { Course, LinePoint } from './course.ts'
import { angleBetween, clamp, createRandom, gaussian, stepsFromRadians } from './math.ts'
import { FORWARD, LEFT, RIGHT } from './move.ts'
import type { Input } from './move.ts'
import type { Run } from './run.ts'
import { steppingOf } from './settings.ts'
import type { Spark } from './sparks.ts'

/** How far before and after a dare the line leaves its usual place for it. */
const DETOUR = 1100

/** How far aside the player means to be at a place on the line, to pass through the sparks. */
const asideAt = (sparks: readonly Spark[], s: number): number => {
    let bend = 0
    let before: Spark | null = null
    for (const spark of sparks) {
        if (spark.dare !== null) {
            const off = Math.abs(spark.s - s) / DETOUR
            bend += off < 1 ? spark.aside * (0.5 + 0.5 * Math.cos(Math.PI * off)) : 0
        } else if (spark.s >= s) {
            const t = before === null ? 1 : (s - before.s) / (spark.s - before.s)
            return (before?.aside ?? spark.aside) * (1 - t) + spark.aside * t
        } else {
            before = spark
        }
    }
    return bend
}

/** The course's line, moved sideways to run through the sparks. */
export const lineThrough = (course: Course, sparks: readonly Spark[]): LinePoint[] =>
    course.line.map((point) => {
        const aside = asideAt(sparks, point.s)
        const { x, y, z } = point.at
        const at = { x: x + Math.cos(point.heading) * aside, y, z: z - Math.sin(point.heading) * aside }
        return { ...point, at }
    })

/** The run it is given, with one thing changed: the course's line goes through the sparks. */
export const throughSparks = (sparks: readonly Spark[]): ((run: Run) => Run) => {
    let real: Run | null = null
    let seen: Run | null = null
    return (run) => {
        if (run !== real || seen === null) {
            real = run
            const course: Course = { ...run.course, line: lineThrough(run.course, sparks) }
            seen = Object.create(run, { course: { value: course } }) as Run
        }
        return seen
    }
}

/** Any bot, following the sparks and not the course's own line. */
export const chase = (bot: (run: Run) => Input, sparks: readonly Spark[]): ((run: Run) => Input) => {
    const see = throughSparks(sparks)
    return (run) => bot(see(run))
}

const NOVICE_LATE_S = 0.29
const NOVICE_WOBBLE_DEG = 4
/** Closer than this it is past before the eyes have it. */
const NOVICE_LOOK_S = 0.35

/**
 * Someone who has read nothing and knows nothing of surfing. They look at the nearest thing that glows, the next spark
 * if there are any and the next ring if not, and hold the key on the side it lies.
 */
export const createNovice = (sparks: readonly Spark[], seed: number): ((run: Run) => Input) => {
    const random = createRandom(seed)
    const input: Input = { yaw: 0, keys: 0 }
    const seen: { x: number; z: number; vx: number; vz: number }[] = []
    let view = 0
    let wobble = 0
    let key = LEFT
    return (run) => {
        const dt = steppingOf(run.settings).wallMs / 1000
        if (run.placed !== null || run.tick === 0) {
            view = ((run.placed ?? 0) / 65_536) * 2 * Math.PI
            seen.length = 0
        }
        const { position, velocity } = run.mover
        seen.push({ x: position.x, z: position.z, vx: velocity.x, vz: velocity.z })
        const old = seen.length * dt > NOVICE_LATE_S ? seen.shift() : seen[0]
        if (run.phase === 'ready' || old === undefined) {
            input.yaw = stepsFromRadians(view)
            input.keys = FORWARD
            return input
        }
        const x = old.x + old.vx * NOVICE_LATE_S
        const z = old.z + old.vz * NOVICE_LATE_S
        const speed = Math.hypot(old.vx, old.vz)
        const here = run.course.line[run.lineIndex]?.s ?? 0
        const last = run.course.line.at(-1)
        const goal =
            sparks.find(
                (spark) => spark.s > here && Math.hypot(spark.at.x - x, spark.at.z - z) > 60 + speed * NOVICE_LOOK_S,
            )?.at ??
            run.course.sections[run.section + 1]?.spawn ??
            last?.at
        if (goal === undefined) {
            return input
        }
        const wanted = Math.atan2(-(goal.x - x), -(goal.z - z))
        const off = angleBetween(Math.atan2(-old.vx, -old.vz), wanted)
        if (Math.abs(off) > 0.012) {
            key = off > 0 ? LEFT : RIGHT
        }
        wobble += (-wobble * dt) / 0.35 + gaussian(random) * NOVICE_WOBBLE_DEG * Math.sqrt((2 * dt) / 0.35)
        view += clamp(angleBetween(view, wanted + (wobble * Math.PI) / 180) * 7, -3.5, 3.5) * dt
        input.yaw = stepsFromRadians(view)
        input.keys = key
        return input
    }
}
