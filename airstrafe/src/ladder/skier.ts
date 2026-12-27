import { angleBetween, clamp, createRandom, gaussian, stepsFromRadians } from '../core/math.ts'
import { FORWARD, JET, LEFT, RIGHT, SKI } from '../core/move.ts'
import type { Input } from '../core/move.ts'
import type { Run } from '../core/run.ts'
import { steppingOf } from '../core/settings.ts'
import { slopeAtLanding } from '../core/ski-bot.ts'
import type { Hands, Pressure, Style } from './surfer.ts'

/** Jetting is worth most while already rising fast: the push is the same, and it works over more height each second. */
const RISING = 300
/** Lit with less than this, the jet is out before it has done much. */
const FULL = 30
/** Someone who does not know better holds the jet whenever there is any, for a stretch about this long. */
const FIDGET_S = 0.7

/**
 * A skier with a person's limits. What practice teaches here is when to jet. `plan` is how often they wait for the
 * moment it pays, off a crest and going up, where a beginner just holds it. `habit` takes the skis off now and then,
 * and whoever is not calm shakes while ahead of their best.
 */
export const createPersonSkier = (
    { hands, style, habit, plan }: { hands: Hands; style: Style; habit: number; plan: number },
    seed: number,
    pressure: Pressure,
): ((run: Run) => Input) => {
    const random = createRandom(seed)
    const input: Input = { yaw: 0, keys: 0 }
    let wobble = 0
    let misjudged = 0
    let section = -1
    let view = 0
    let jetting = false
    let wanted = false
    let waitMs = 0
    let knows = true
    let fidgetS = 0
    let fidget = false
    let walkS = 0

    return (run) => {
        const { wallMs } = steppingOf(run.settings)
        const dt = wallMs / 1000
        const { line } = run.course
        const { position: p, velocity: v, energy, onGround } = run.mover
        if (run.placed !== null) {
            view = (run.placed / 65_536) * 2 * Math.PI
        }
        const beside = line[run.lineIndex]
        if (beside === undefined) {
            return input
        }
        if (section !== beside.section) {
            ;({ section } = beside)
            misjudged = gaussian(random) * hands.lineUnits * 6
            knows = random() < plan
        }
        const split = run.splitsMs.at(-1)
        const best = pressure.bestSplitsMs[run.splitsMs.length - 1]
        const onRecord = split !== undefined && best !== undefined && split < best && run.falls === 0
        const shaky = 1 + (onRecord ? hands.nerves : 0)
        wobble += -wobble * dt * 3 + gaussian(random) * hands.wobbleDeg * shaky * Math.sqrt(6 * dt)
        const gate = line.find((point) => point.section > beside.section) ?? line.at(-1) ?? beside
        const speed = Math.hypot(v.x, v.z)
        const toGate = Math.atan2(-(gate.at.x + misjudged - p.x), -(gate.at.z - p.z))
        const going = speed > 60 ? Math.atan2(-v.x, -v.z) : toGate
        const off = angleBetween(going, toGate)

        // When to jet, decided late and pressed later.
        fidgetS -= dt
        if (fidgetS <= 0) {
            fidgetS = FIDGET_S * (0.5 + random())
            fidget = random() < 0.6
        }
        const paying = v.y > RISING * (wanted ? 0.2 : 1) && energy > (wanted ? 2 : FULL)
        const judge = ((hands.wobbleDeg * shaky) / 40) * gaussian(random)
        const steering = Math.abs(off) > 0.22 && energy > 35
        const saves = (steering || slopeAtLanding(run, Math.max(0, judge)) > -0.02) && energy > 3
        // Anybody who has skied a little also asks: do I come down on a slope that falls away?
        const answer = knows ? paying || saves : fidget && energy > 3
        if (answer !== wanted) {
            wanted = answer
            waitMs = hands.reactionMs * 0.6 + hands.keyDelayMs * random()
        }
        waitMs -= wallMs
        if (waitMs <= 0) {
            jetting = wanted
        }

        // Look past the gate's side to bend the path back.
        const goal = toGate + clamp(off * 1.2 * style.overturn, -0.9, 0.9) + (wobble * Math.PI) / 180
        const most = ((hands.turnDegPerS * Math.PI) / 180) * dt
        view += clamp(angleBetween(view, goal) * Math.min(1, dt * 8), -most, most)
        if (walkS > 0) {
            walkS -= dt
        } else if (onGround && random() < habit * dt * 0.5) {
            // Lets go of the skis, as one lets go of a slide that got fast.
            walkS = 0.3 + random() * 0.5
        }
        const lean = Math.abs(off) > 0.06 ? (off > 0 ? LEFT : RIGHT) : 0
        input.yaw = stepsFromRadians(view)
        input.keys = FORWARD | lean | (walkS > 0 ? 0 : SKI) | (jetting ? JET : 0)
        return input
    }
}
