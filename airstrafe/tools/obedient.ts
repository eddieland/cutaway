import { angleBetween, clamp, createRandom, gaussian, stepsFromRadians } from '../src/core/math.ts'
import { FORWARD, LEFT, RIGHT } from '../src/core/move.ts'
import type { Input } from '../src/core/move.ts'
import { createForecast, LEAD_S, needed, secondsLeft } from '../src/core/flight.ts'
import type { Landing } from '../src/core/flight.ts'
import { makeCourse } from '../src/core/play.ts'
import type { CourseId } from '../src/core/play.ts'
import { createRun, createRunner } from '../src/core/run.ts'
import type { Run } from '../src/core/run.ts'
import { createWitness } from '../src/core/why.ts'
import type { Fall, Why } from '../src/core/why.ts'
import { steppingOf } from '../src/core/settings.ts'
import type { Settings } from '../src/core/settings.ts'
import { TOO_HIGH_UNITS, TOO_LOW_UNITS } from '../src/app/words.ts'

/**
 * Somebody new who does what the game tells them and nothing else. They hold the key the hint names and look along the
 * ramp, a little off and not steadily, and do not know which way. They have no idea where the good line is, which every
 * bot in src/core does: what they get right, the help told them. Its limits are set by hand, like the bots'.
 */
export interface Told {
    /** The coach's word while it is on the screen: turn this way from the ramp. 1 is toward it, -1 away. */
    turn: -1 | 0 | 1
    /** Where the light says they are going. Null when there is none. */
    landing: Landing | null
    /** Why they fell, said right after it. Null when the game does not say. */
    fell: Fall | null
}

const SEES_MS = 290
const READS_MS = 650
const KEY_MS = 200
const TOLD_TURN = 5
/** How far they turn on a ramp where they fell before, in degrees: toward it, or away from it. */
const LEARNED_TURN = 3
/** "Before it ends", to somebody who has seen the ramp once. */
const BEFORE_END_S = 1.3
/** How far off along the ramp somebody looks who was told to look along it, in degrees: one mistake for each ramp. */
const OFF_DEG = 3.5
const WOBBLE_DEG = 2.5

export const createObedient = (seed: number): ((run: Run, told: Told) => Input) => {
    const random = createRandom(seed)
    let wobble = 0
    let off = 0
    let section = -1
    let view = 0
    let key = 0
    /** What they make of what they were told at each ramp: a turn for all of it, and one for its end. Told twice, twice. */
    const learned = new Map<number, { all: number; end: number }>()
    let unread: { fell: Fall; at: number } | null = null
    const learn = (section: number, why: Why): void => {
        const now = learned.get(section) ?? { all: 0, end: 0 }
        now.end += why === 'low' ? LEARNED_TURN : why === 'slow' ? 2 * LEARNED_TURN : 0
        now.all += why === 'bottom' ? LEARNED_TURN : why === 'top' || why === 'slow' ? -LEARNED_TURN : 0
        learned.set(section, now)
    }
    const lesson = (run: Run): number => {
        const { all, end } = learned.get(run.section) ?? { all: 0, end: 0 }
        return clamp(all + (secondsLeft(run) < BEFORE_END_S ? end : 0), -8, 8)
    }
    const seen: { heading: number; key: number; told: Told; side: number }[] = []

    return (run, told) => {
        const { wallMs } = steppingOf(run.settings)
        const dt = wallMs / 1000
        const { line } = run.course
        const beside = line[run.lineIndex]
        const next = line.slice(run.lineIndex).find((point) => point.side !== 0)
        if (run.placed !== null || run.tick === 0) {
            view = ((run.placed ?? 0) / 65_536) * 2 * Math.PI
            seen.length = 0
            section = -1
        }
        if (next !== undefined && section !== next.section) {
            ;({ section } = next)
            off = gaussian(random) * OFF_DEG
        }
        if (told.fell !== null) {
            unread = { fell: told.fell, at: run.tick + Math.round(READS_MS / wallMs) }
        }
        if (unread !== null && run.tick >= unread.at) {
            learn(unread.fell.section, unread.fell.why)
            unread = null
        }
        // What the screen says now: the next ramp's key, and its direction, from the moment this one ends.
        const side = next?.side ?? 1
        seen.push({ heading: (beside?.side === 0 ? next : beside)?.heading ?? 0, key: side === 1 ? LEFT : RIGHT, told, side })
        const ago = (ms: number): (typeof seen)[number] | undefined => seen[Math.max(0, seen.length - 1 - Math.round(ms / wallMs))]
        const saw = ago(SEES_MS)
        const read = ago(READS_MS)
        key = ago(KEY_MS + SEES_MS)?.key ?? key
        wobble += (-wobble * dt) / 0.35 + gaussian(random) * WOBBLE_DEG * Math.sqrt((2 * dt) / 0.35)
        // To the left is positive. The ridge is on the left of a right face.
        const uphill = saw?.side ?? 1
        let turn = off + wobble + ((read?.told.turn ?? 0) * TOLD_TURN + (beside?.side === 0 ? 0 : lesson(run))) * uphill
        const landing = saw?.told.landing ?? null
        if (landing !== null && saw !== undefined) {
            // They turn the way the light has to go: to the arrows, or off the front of a ramp to its lower side.
            const right = landing.high * -(next?.side ?? 1)
            const wanted = landing.on === 'front' ? 90 * (next?.side ?? 1) : 0
            turn += clamp((right - wanted) * 0.12, -10, 10)
        }
        const goal = (saw?.heading ?? 0) + (turn * Math.PI) / 180
        view += clamp(angleBetween(view, goal) * Math.min(1, dt * 9), -4 * dt, 4 * dt)
        return { yaw: stepsFromRadians(view), keys: run.phase === 'ready' ? FORWARD : key }
    }
}

/** Half of what a phone held upright shows from side to side, and a screen from top to bottom, looking straight ahead. */
const ASIDE = Math.tan((31 * Math.PI) / 180)
const ABOVE = Math.tan((39 * Math.PI) / 180)
const LEVEL = -0.12

/** Whether a spot is on the screen, of a phone and of a desk. */
const isInView = ({ mover, settings }: Run, yaw: number, { at }: Landing): boolean => {
    const x = at.x - mover.position.x
    const y = at.y - mover.position.y - settings.engine.eyeHeight
    const z = at.z - mover.position.z
    const turned = (yaw / 65_536) * 2 * Math.PI
    const flat = -x * Math.sin(turned) - z * Math.cos(turned)
    const aside = x * Math.cos(turned) - z * Math.sin(turned)
    const ahead = flat * Math.cos(LEVEL) + y * Math.sin(LEVEL)
    const above = y * Math.cos(LEVEL) - flat * Math.sin(LEVEL)
    return ahead > 0 && Math.abs(aside) < ahead * ASIDE && Math.abs(above) < ahead * ABOVE
}

/** What the game says to them now, and what they see. On a course that does not teach, the coach is silent. */
export const tell = (run: Run, landing: Landing | null, lights: boolean, yaw: number): Told => {
    const { course, mover, settings } = run
    const beside = course.line[run.lineIndex]
    const seen = lights && landing !== null && needed(landing) > 0.3 && isInView(run, yaw, landing) ? landing : null
    const silent = course.spec.startHint === ''
    if (silent || !mover.onRamp || beside === undefined || beside.side === 0) {
        return { turn: 0, landing: seen, fell: null }
    }
    const high = -run.astray * beside.side
    const wide = settings.difficulty.rampWidth
    const leaves = lights && secondsLeft(run) < LEAD_S
    return { turn: high > TOO_HIGH_UNITS * wide && !leaves ? -1 : high < -TOO_LOW_UNITS * wide ? 1 : 0, landing: seen, fell: null }
}

/** What of the help there is. The hints and the coach always are. */
export interface Help {
    lights?: boolean
    reasons?: boolean
}

/** A whole run of theirs. */
export const obey = (id: CourseId, settings: Settings, seed: number, { lights = false, reasons = false }: Help, limitS = 120): Run => {
    const course = makeCourse(id, settings)
    const run = createRun(course, settings)
    const step = createRunner(course, settings)
    const forecast = createForecast(course, settings)
    const hand = createObedient(seed)
    const { wallMs } = steppingOf(settings)
    const witness = createWitness(course, settings)
    let told: Told = { turn: 0, landing: null, fell: null }
    let input: Input = { yaw: 0, keys: 0 }
    while (run.phase !== 'finished' && run.tick * wallMs < limitS * 1000) {
        if (run.tick % 2 === 0 && told.fell === null) {
            // As often as a screen shows something new.
            told = tell(run, lights ? forecast(run, input) : null, lights, input.yaw)
        }
        input = hand(run, told)
        told = { ...told, fell: null }
        step(run, input)
        const fell = witness.after(run, input)
        if (fell !== null && reasons) {
            told = { turn: 0, landing: null, fell }
        }
    }
    return run
}
