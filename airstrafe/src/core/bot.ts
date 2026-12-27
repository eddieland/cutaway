import type { LinePoint } from './course.ts'
import { angleBetween, clamp, createRandom, gaussian, stepsFromRadians, vec } from './math.ts'
import type { Vec3 } from './math.ts'
import { FORWARD, LEFT, RIGHT } from './move.ts'
import type { Input } from './move.ts'
import type { Run } from './run.ts'
import { steppingOf } from './settings.ts'

/**
 * A surfer with a person's limits: it sees the world late, guesses where it is now, turns a mouse that has a top speed
 * and a wobble, presses keys late, and misjudges where the line is. It only ever sends a view angle and keys.
 */
export interface Skill {
    name: string
    /** Between seeing and acting. */
    reactionMs: number
    /** Spread of the slow wobble of the aim. */
    wobbleDeg: number
    /** Spread of the sideways misjudgment of each ramp's line. */
    misjudgeUnits: number
    /** How fast the mouse can turn the view, in degrees per second. */
    mouseDegPerS: number
    /** Extra delay on a change of strafe key, on average. */
    keyDelayMs: number
    /** Chance, at each ramp, of grabbing W for a moment as a beginner does. */
    forwardHabit: number
}

export const SKILLS = {
    beginner: {
        name: 'beginner',
        reactionMs: 290,
        wobbleDeg: 4,
        misjudgeUnits: 42,
        mouseDegPerS: 200,
        keyDelayMs: 170,
        forwardHabit: 0.12,
    },
    regular: {
        name: 'regular',
        reactionMs: 230,
        wobbleDeg: 2,
        misjudgeUnits: 24,
        mouseDegPerS: 360,
        keyDelayMs: 80,
        forwardHabit: 0.01,
    },
    expert: {
        name: 'expert',
        reactionMs: 180,
        wobbleDeg: 0.8,
        misjudgeUnits: 10,
        mouseDegPerS: 600,
        keyDelayMs: 30,
        forwardHabit: 0,
    },
} satisfies Record<string, Skill>

export type SkillId = keyof typeof SKILLS

interface Glimpse {
    position: Vec3
    velocity: Vec3
}

const WOBBLE_FADE_S = 0.35
const FORWARD_HABIT_MS = 260

/** The point on the line a distance ahead of where the bot thinks it is. */
export const pointAhead = (
    line: readonly LinePoint[],
    from: number,
    at: Vec3,
    distance: number,
): { x: number; z: number } => {
    let left = distance
    let { x, z } = at
    for (let i = from + 1; i < line.length; i += 1) {
        const next = line[i]
        const before = line[i - 1]
        if (next === undefined || before === undefined) {
            break
        }
        const along = -(next.at.x - x) * Math.sin(next.heading) - (next.at.z - z) * Math.cos(next.heading)
        if (along <= 0) {
            continue
        }
        const step = Math.hypot(next.at.x - before.at.x, next.at.z - before.at.z)
        const span = Math.min(along, step)
        if (span >= left) {
            const t = 1 - (span - left) / step
            return {
                x: before.at.x + (next.at.x - before.at.x) * t,
                z: before.at.z + (next.at.z - before.at.z) * t,
            }
        }
        left -= span
        ;({ x, z } = next.at)
    }
    const last = line.at(-1)
    return last === undefined
        ? { x, z }
        : { x: last.at.x - Math.sin(last.heading) * left, z: last.at.z - Math.cos(last.heading) * left }
}

/** What a player means to do, before any hand has done it. */
export interface Intent {
    /** Where to look, in radians. Null when there is nothing to aim at. */
    goal: number | null
    keys: number
    /** The wobble of the aim at this moment, in degrees. It is already in the goal. */
    wobble: number
}

/** The surfer's eyes and head: what it sees, how late, and what it wants. A hand turns that into input. */
export const createSurfer = (
    skill: Pick<Skill, 'reactionMs' | 'wobbleDeg' | 'misjudgeUnits' | 'keyDelayMs' | 'forwardHabit'>,
    seed: number,
): ((run: Run) => Intent) => {
    const random = createRandom(seed)
    const seen: Glimpse[] = []
    let wobble = 0
    let misjudged = 0
    let section = -1
    let key = 0
    let wantedKey = 0
    let keyWaitMs = 0
    let forwardMs = 0
    let writeAt = 0

    return (run) => {
        const { wallMs, stepMs } = steppingOf(run.settings)
        const dt = wallMs / 1000
        const { line } = run.course
        const delaySteps = Math.max(1, Math.round(skill.reactionMs / wallMs))
        if (run.placed !== null || run.tick === 0) {
            seen.length = 0
            writeAt = 0
        }
        const { position, velocity } = run.mover
        const slot = seen[writeAt % delaySteps]
        // The oldest glimpse kept is the one a reaction time ago.
        const old: Glimpse = slot ?? { position: vec(position.x, position.y, position.z), velocity: { ...velocity } }
        const lateS = (Math.min(writeAt, delaySteps) * stepMs) / 1000
        // Guess where that has got to by now.
        const x = old.position.x + old.velocity.x * lateS
        const z = old.position.z + old.velocity.z * lateS
        const vx = old.velocity.x
        const vz = old.velocity.z
        seen[writeAt % delaySteps] = { position: { ...position }, velocity: { ...velocity } }
        writeAt += 1

        const beside = line[run.lineIndex]
        const next = line[run.lineIndex + 1]
        if (beside === undefined || next === undefined) {
            return { goal: null, keys: 0, wobble }
        }
        if (section !== beside.section) {
            ;({ section } = beside)
            misjudged = gaussian(random) * skill.misjudgeUnits
            forwardMs = random() < skill.forwardHabit ? FORWARD_HABIT_MS : 0
        }
        wobble += (-wobble * dt) / WOBBLE_FADE_S
        wobble += gaussian(random) * skill.wobbleDeg * Math.sqrt((2 * dt) / WOBBLE_FADE_S)

        const speed = Math.hypot(vx, vz)
        if (run.phase === 'ready') {
            return { goal: null, keys: FORWARD, wobble }
        }

        // Aim at a point on the line ahead, off by however much this ramp was misjudged.
        const ahead = pointAhead(line, run.lineIndex, vec(x, 0, z), 90 + speed * 0.42)
        const aimHeading = Math.atan2(-(ahead.x - x), -(ahead.z - z))
        const reachAhead = Math.hypot(ahead.x - x, ahead.z - z)
        const wanted = aimHeading + misjudged / Math.max(200, reachAhead)
        const going = Math.atan2(-vx, -vz)
        const off = angleBetween(going, wanted)

        // Which key: into the ramp when on one, and otherwise the way the path has to bend.
        const side = beside.side === 0 ? next.side : beside.side
        const onRamp = beside.side !== 0
        const intoRamp = side === 1 ? LEFT : RIGHT
        const outward = side === 1 ? -off : off
        let choice = off > 0 ? LEFT : RIGHT
        if (onRamp) {
            choice = speed > 500 && outward > 0.16 ? LEFT + RIGHT - intoRamp : intoRamp
        } else if (Math.abs(off) < 0.05) {
            choice = intoRamp
        }
        if (choice !== wantedKey) {
            wantedKey = choice
            keyWaitMs = skill.keyDelayMs * (0.5 + random())
        }
        keyWaitMs -= wallMs
        if (keyWaitMs <= 0) {
            key = wantedKey
        }

        // Look where the path should go; the push settles the path a hair to the key's side of the view.
        const lead = Math.asin(clamp(30 / Math.max(speed, 60), 0, 1)) * (wantedKey === LEFT ? -1 : 1)
        const goal = wanted + lead * 0.6 + (wobble * Math.PI) / 180
        forwardMs = Math.max(0, forwardMs - wallMs)
        return { goal, keys: key + (forwardMs > 0 && onRamp ? FORWARD : 0), wobble }
    }
}

/** The surfer with a mouse and keys. */
export const createBot = (skill: Skill, seed: number): ((run: Run) => Input) => {
    const surfer = createSurfer(skill, seed)
    const input: Input = { yaw: 0, keys: 0 }
    let view = 0
    let turning = 0

    return (run) => {
        const dt = steppingOf(run.settings).wallMs / 1000
        if (run.placed !== null || run.tick === 0) {
            view = ((run.placed ?? 0) / 65_536) * 2 * Math.PI
            turning = 0
        }
        const { goal, keys, wobble } = surfer(run)
        if (goal !== null) {
            const most = (skill.mouseDegPerS * Math.PI) / 180
            const rate = clamp(angleBetween(view, goal) * 9, -most, most)
            turning += (rate - turning) * Math.min(1, dt * 25)
            view += turning * dt
        } else if (run.phase === 'ready') {
            view += wobble * 0.002
        } else {
            return input
        }
        input.yaw = stepsFromRadians(view)
        input.keys = keys
        return input
    }
}
