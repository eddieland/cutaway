import type { Intent, Skill } from './bot.ts'
import { angleBetween, clamp, createRandom, gaussian, stepsFromRadians } from './math.ts'
import { FORWARD, JET, LEFT, RIGHT, SKI } from './move.ts'
import type { Input } from './move.ts'
import type { Run } from './run.ts'
import { steppingOf } from './settings.ts'

const LOOK_AHEAD_S = 3
const LOOK_STEP_S = 0.06

/** The slope, along the way it is going, where coasting would come down. Positive rises. */
export const slopeAtLanding = (run: Run, judgeS: number): number => {
    const { terrain } = run.course
    if (terrain === null) {
        return 0
    }
    const { position: p, velocity: v } = run.mover
    const g = run.settings.difficulty.gravity
    const speed = Math.max(1, Math.hypot(v.x, v.z))
    for (let t = LOOK_STEP_S; t < LOOK_AHEAD_S; t += LOOK_STEP_S) {
        const x = p.x + v.x * t
        const z = p.z + v.z * t
        const ground = terrain.height(x, z)
        if (p.y + v.y * t - 0.5 * g * t * t <= ground) {
            const past = judgeS + 0.12
            return (terrain.height(x + v.x * past, z + v.z * past) - ground) / (speed * past)
        }
    }
    return -1
}

/**
 * A skier with the same limits as the surfer. It holds the skis, turns toward the next gate, and asks one question,
 * late and a little wrong: if I coast from here, do I come down on a slope that falls away? If not, it jets.
 */
export const createSkierMind = (
    skill: Pick<Skill, 'reactionMs' | 'wobbleDeg' | 'misjudgeUnits' | 'keyDelayMs'>,
    seed: number,
): ((run: Run) => Intent) => {
    const random = createRandom(seed)
    let wobble = 0
    let misjudged = 0
    let section = -1
    let pressed = false
    let wanted = false
    let waitMs = 0

    return (run) => {
        const { wallMs } = steppingOf(run.settings)
        const dt = wallMs / 1000
        const beside = run.course.line[run.lineIndex]
        if (beside === undefined) {
            return { goal: null, keys: 0, wobble }
        }
        if (beside.section !== section) {
            ;({ section } = beside)
            misjudged = gaussian(random) * skill.misjudgeUnits * 6
        }
        wobble += -wobble * dt * 3 + gaussian(random) * skill.wobbleDeg * Math.sqrt(6 * dt)
        const gate = run.course.line.find((point) => point.section > beside.section) ?? run.course.line.at(-1) ?? beside
        const { position: p, velocity: v } = run.mover
        const speed = Math.hypot(v.x, v.z)
        const toGate = Math.atan2(-(gate.at.x + misjudged - p.x), -(gate.at.z - p.z))
        const going = speed > 60 ? Math.atan2(-v.x, -v.z) : toGate
        const off = angleBetween(going, toGate)
        // Look past the gate's side to bend the path back, as far as a wrist would.
        const goal = toGate + clamp(off * 1.2, -0.7, 0.7) + (wobble * Math.PI) / 180

        // The answer is a reaction time old by the time the finger moves, and off by a bit of time either way.
        const judge = (skill.wobbleDeg / 40) * gaussian(random)
        const steering = Math.abs(off) > 0.22 && run.mover.energy > 35
        const answer = (steering || slopeAtLanding(run, Math.max(0, judge)) > -0.02) && run.mover.energy > 3
        if (answer !== wanted) {
            wanted = answer
            waitMs = skill.reactionMs * 0.6 + skill.keyDelayMs * random()
        }
        waitMs -= wallMs
        if (waitMs <= 0) {
            pressed = wanted
        }
        const lean = Math.abs(off) > 0.06 ? (off > 0 ? LEFT : RIGHT) : 0
        return { goal, keys: FORWARD | SKI | lean | (pressed ? JET : 0), wobble }
    }
}

/** The skier with a mouse and keys. */
export const createSkiBot = (skill: Skill, seed: number): ((run: Run) => Input) => {
    const skier = createSkierMind(skill, seed)
    const input: Input = { yaw: 0, keys: 0 }
    let view = 0

    return (run) => {
        const dt = steppingOf(run.settings).wallMs / 1000
        if (run.placed !== null) {
            view = (run.placed / 65_536) * 2 * Math.PI
        }
        const { goal, keys } = skier(run)
        if (goal === null) {
            return input
        }
        const most = ((skill.mouseDegPerS * Math.PI) / 180) * dt
        view += clamp(angleBetween(view, goal) * Math.min(1, dt * 8), -most, most)
        input.yaw = stepsFromRadians(view)
        input.keys = keys
        return input
    }
}
