import { angleBetween, stepsFromRadians } from '../src/core/math.ts'
import { FORWARD, JET, JUMP, LEFT, RIGHT, SKI } from '../src/core/move.ts'
import type { Input } from '../src/core/move.ts'
import { makeCourse } from '../src/core/play.ts'
import type { CourseId } from '../src/core/play.ts'
import { createRun, createRunner, record } from '../src/core/run.ts'
import type { Run } from '../src/core/run.ts'
import { steppingOf } from '../src/core/settings.ts'
import type { Settings } from '../src/core/settings.ts'

/**
 * How Alien thinks. It plays the real simulation forward from thousands of moments at once, a tenth of a second at a
 * time, keeps the most promising, and goes on until one crosses the line. What it may do in a step is what a player
 * may: a view angle and keys. What comes out is a list of those.
 */
export interface Weights {
    /** Moments kept from one tenth to the next. */
    width: number
    /** Seconds of flight that speed and height are worth, when moments are compared. */
    tau: number
    /** Seconds between two decisions. */
    span: number
    /** Share of the kept that are there for being different, not for being ahead. */
    spare: number
    /** What falling speed is worth against flat speed, for a ramp can turn one into the other. */
    sink: number
    /** What height is worth, and the height above which more is worth nothing. */
    high: number
    mosthigh: number
    /** Seconds it may hop about on the platform before the clock starts. */
    warm: number
    /** What a unit of jetpack energy is worth. */
    fuel: number
}

interface Moment {
    run: Run
    /** Which key's turn it is, when both share the steps. */
    owed: number
    from: Moment | null
    act: number
    steps: number
    score: number
    /** Moments in one bin are much alike, and in one wide bin roughly alike. */
    bin: number
    wide: number
}

/** How hard the path bends, in full pushes a step, left positive. */
const SURF_BENDS = [0, 0.35, -0.35, 1, -1, 2, -2, 4, -4, 8, -8]
const SKI_BENDS = [0, 0.5, -0.5, 1, -1, 2, -2]
/** Added to an act: with the jump key, or the jet. */
const WITH = 100
/** The jet pushes along the look until the speed along it is this. */
const JET_SPEED = 985

const speedOf = ({ mover: { velocity: v } }: Run): number => Math.sqrt(v.x * v.x + v.z * v.z)
const headingOf = ({ mover: { velocity: v } }: Run): number => Math.atan2(-v.x, -v.z)

/** Sides in turn, so that over many steps they add up to the bend asked for. */
const takeTurn = (state: { owed: number }, bend: number): number => {
    state.owed += bend
    const side = state.owed > 0 ? 1 : -1
    state.owed -= side
    return side
}

/** The angle and keys of one step. */
const readAct = (run: Run, act: number, state: { owed: number }, input: Input): void => {
    const { settings, mover } = run
    const extra = act >= WITH
    const speed = speedOf(run)
    const heading = speed > 1 ? headingOf(run) : 0
    if (settings.ski !== null) {
        const bend = SKI_BENDS[act % WITH] ?? 0
        const side = Math.abs(bend) < 1 ? takeTurn(state, bend * 2) : Math.sign(bend)
        // Look as far off the path as the jet's limit asks, to one side and then the other: it never stops pushing.
        const free = speed > JET_SPEED ? Math.acos(JET_SPEED / speed) : 0
        const off = Math.abs(bend) === 2 ? Math.min(1.45, free + 0.5) : bend === 0 ? free : Math.max(free, 0.15)
        input.yaw = stepsFromRadians(heading + (extra ? side * off : bend * 0.7))
        input.keys = SKI | FORWARD | (extra ? JET : 0)
        return
    }
    const { engine, difficulty } = settings
    const bend = SURF_BENDS[act % WITH] ?? 0
    if (mover.onGround && !(extra && (engine.autoHop || !mover.jumpHeld))) {
        input.yaw = stepsFromRadians(heading + bend * 0.12)
        input.keys = FORWARD
        return
    }
    // At a right angle to the flight a push is all gain: the air's cap squared, every step. To bend harder than that
    // allows, push a little against the flight. It turns ever so sharply, and costs almost nothing.
    let side = Math.sign(bend)
    let against = 0
    if (Math.abs(bend) <= 1) {
        side = takeTurn(state, bend)
    } else {
        const most = difficulty.airAccelerate * engine.runSpeed * (steppingOf(settings).stepMs / 1000)
        against = Math.min(engine.airSpeedCap * (Math.abs(bend) - 1), most - engine.airSpeedCap, speed * 0.95)
    }
    input.yaw = stepsFromRadians(heading + side * (speed > 1 ? Math.asin(against / speed) : 0))
    input.keys = (side > 0 ? LEFT : RIGHT) | (extra && mover.onGround ? JUMP : 0)
}

const copyRun = (run: Run): Run => {
    const { mover } = run
    return {
        ...run,
        mover: {
            ...mover,
            position: { ...mover.position },
            velocity: { ...mover.velocity },
            rampNormal: { ...mover.rampNormal },
        },
        splitsMs: [],
        fallsBySection: [],
    }
}

const cell = (...parts: number[]): number => parts.reduce((sum, part) => (sum * 1009 + Math.floor(part)) % 2 ** 40, 17)

export const plan = (
    id: CourseId,
    settings: Settings,
    weights: Weights,
): { timeMs: number; splitsMs: number[]; inputs: number[] } | null => {
    const course = makeCourse(id, settings)
    const { line } = course
    // The stepper reads `brushes` every time it moves, so it can be shown only the ones in reach. Same result, faster.
    const reachable = { ...course }
    const step = createRunner(reachable, settings)
    const dt = steppingOf(settings).wallMs / 1000
    const steps = Math.max(1, Math.round(weights.span / dt))
    const { gravity } = settings.difficulty
    const skiing = settings.ski !== null
    const bends = skiing ? SKI_BENDS : SURF_BENDS

    const show = (run: Run): void => {
        const { position: p, velocity: v } = run.mover
        const flat = 60 + (speedOf(run) + 400) * weights.span * 1.6
        const tall = 120 + (Math.abs(v.y) + 900) * weights.span * 1.6
        reachable.brushes = course.brushes.filter(
            ({ min, max }) =>
                p.x > min.x - flat &&
                p.x < max.x + flat &&
                p.z > min.z - flat &&
                p.z < max.z + flat &&
                p.y > min.y - tall &&
                p.y < max.y + tall,
        )
    }

    const rate = (moment: Moment): void => {
        const { run } = moment
        const { position: p, velocity: v, energy } = run.mover
        const speed = speedOf(run)
        if (run.phase === 'ready') {
            const height = skiing ? p.y - 200 : Math.min(0, p.y)
            moment.score = speed * speed + 2 * gravity * height + (skiing ? 4000 * energy : 0)
            moment.bin = cell(p.x / 60, p.z / 60, (headingOf(run) / Math.PI) * 8, p.y / 40, v.y > 0 ? 1 : 0)
            return
        }
        const a = line[run.lineIndex]
        const b = line[run.lineIndex + 1] ?? a
        if (a === undefined || b === undefined) {
            return
        }
        const along = -(p.x - a.at.x) * Math.sin(a.heading) - (p.z - a.at.z) * Math.cos(a.heading)
        const part = Math.min(1.5, Math.max(-0.5, along / Math.max(1, b.s - a.s)))
        const s = a.s + (b.s - a.s) * part
        const height = p.y - (a.at.y + (b.at.y - a.at.y) * part)
        const off = angleBetween(a.heading, headingOf(run))
        const worth =
            speed * speed +
            weights.sink * v.y * v.y +
            2 * gravity * weights.high * Math.min(height, weights.mosthigh)
        const ahead = Math.min(weights.tau, (course.length - s) / 1500)
        moment.score =
            s + ahead * Math.sqrt(Math.max(1, worth)) * (0.6 + 0.4 * Math.cos(off)) + weights.fuel * energy
        moment.bin = cell(run.astray / 70, height / 70, off / 0.12, v.y / 250, energy / 25)
        moment.wide = cell(run.astray / 160, height / 160, off / 0.3, v.y / 400, run.section)
    }

    /** The best, but few of a kind. */
    const best = (sorted: readonly Moment[], width: number, ofAKind: number): Moment[] => {
        const held = new Map<number, number>()
        const kept: Moment[] = []
        for (const moment of sorted) {
            const count = held.get(moment.bin) ?? 0
            if (count < ofAKind) {
                held.set(moment.bin, count + 1)
                kept.push(moment)
            }
            if (kept.length >= width) {
                break
            }
        }
        return kept
    }
    /** And some of every kind there is: the fastest of all are often too high or too low for the next ramp. */
    const choose = (moments: Moment[]): Moment[] => {
        moments.sort((a, b) => b.score - a.score)
        const kept = best(moments, Math.round(weights.width * (1 - weights.spare)), 3)
        const seen = new Set(kept.map(({ wide }) => wide))
        const others = moments.filter(({ wide }) => !seen.has(wide) && seen.add(wide))
        const every = Math.max(1, others.length / Math.max(1, weights.width - kept.length))
        for (let i = 0; i < others.length; i += every) {
            const other = others[Math.floor(i)]
            if (other !== undefined) {
                kept.push(other)
            }
        }
        return kept
    }

    const input: Input = { yaw: 0, keys: 0 }
    /** Everything that can follow from these moments, one decision on. Falls are dropped. */
    const follow = (moments: readonly Moment[], ready: boolean): Moment[] => {
        const next: Moment[] = []
        for (const from of moments) {
            show(from.run)
            for (let i = 0; i < bends.length * (ready || skiing ? 2 : 1); i += 1) {
                const act = i < bends.length ? i : i - bends.length + WITH
                const run = copyRun(from.run)
                const state = { owed: from.owed }
                let taken = 0
                while (taken < steps && run.phase !== 'finished' && run.falls === 0) {
                    readAct(run, act, state, input)
                    step(run, input)
                    taken += 1
                    if (ready && run.phase === 'running') {
                        break
                    }
                }
                if (run.falls === 0) {
                    const moment = { run, owed: state.owed, from, act, steps: taken, score: 0, bin: 0, wide: 0 }
                    rate(moment)
                    next.push(moment)
                }
            }
        }
        return next
    }

    // Before the clock: every way over the start line that a few seconds of hopping about can lead to.
    const nothing: Moment = {
        run: createRun(course, settings),
        owed: 0,
        from: null,
        act: 0,
        steps: 0,
        score: 0,
        bin: 0,
        wide: 0,
    }
    let beam = [nothing]
    const started: Moment[] = []
    for (let t = 0; t < weights.warm; t += steps * dt) {
        const next = follow(beam, true)
        started.push(...next.filter(({ run }) => run.phase === 'running'))
        const still = next.filter(({ run }) => run.phase === 'ready').toSorted((a, b) => b.score - a.score)
        beam = best(still, Math.round(weights.width / 2), 2)
    }
    beam = best(
        started.toSorted((a, b) => b.score - a.score),
        weights.width,
        6,
    )

    // Against the clock.
    let first: Moment | null = null
    while (first === null && beam.length > 0) {
        const next = follow(beam, false)
        for (const moment of next) {
            if (moment.run.phase === 'finished' && (first === null || moment.run.timeMs < first.run.timeMs)) {
                first = moment
            }
        }
        beam = choose(next)
    }
    if (first === null) {
        return null
    }

    // Play it once more from the start, on the whole course, and write down what was pressed.
    const acts: Moment[] = []
    for (let moment: Moment | null = first; moment !== null; moment = moment.from) {
        acts.unshift(moment)
    }
    const run = createRun(course, settings)
    const real = createRunner(course, settings)
    const state = { owed: 0 }
    const inputs: number[] = []
    for (const { act, steps: count } of acts) {
        for (let i = 0; i < count; i += 1) {
            readAct(run, act, state, input)
            record(inputs, input)
            real(run, input)
        }
    }
    return run.phase === 'finished' && run.falls === 0
        ? { timeMs: run.timeMs, splitsMs: run.splitsMs, inputs }
        : null
}
