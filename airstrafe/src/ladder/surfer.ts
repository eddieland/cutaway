import { pointAhead } from '../core/bot.ts'
import { angleBetween, clamp, createRandom, gaussian, stepsFromRadians, vec } from '../core/math.ts'
import { FORWARD, JUMP, LEFT, RIGHT } from '../core/move.ts'
import type { Input } from '../core/move.ts'
import type { Run } from '../core/run.ts'
import { steppingOf } from '../core/settings.ts'

/** What a surfer can do at this moment of their life. Every number is a limit of a person, not a bonus. */
export interface Hands {
    /** Between seeing and acting. */
    reactionMs: number
    /** Spread of the slow wobble of the aim. */
    wobbleDeg: number
    /** How fast the view turns at most. */
    turnDegPerS: number
    /** Extra delay on a change of strafe key, on average. */
    keyDelayMs: number
    /** Spread of the sideways misjudgment of each ramp's line. */
    lineUnits: number
    /** How far ahead they aim, in seconds of flight. */
    planS: number
    /** After a fall or a scare, how long until the hands are steady again. */
    recoverS: number
    /** Share of a good hop-and-swing run-up they can do, 0 to 1. Below about a half they just walk off. */
    runUp: number
    /** How much the hands shake when a record is on: 0 is not at all. */
    nerves: number
}

/** How they like to surf, which practice does not change. */
export interface Style {
    /** Where on the face they ride, in units from the line: positive is up toward the ridge. */
    ride: number
    /** Over 1 they turn past what is needed and have to come back. */
    overturn: number
    /**
     * How far they look against the push. The push stops when it has turned the path to the look, so looking further
     * keeps more of it, and leaves less room on the ramp.
     */
    greed: number
}

export interface Pressure {
    /** The clock at each checkpoint of the best run so far, or empty. */
    bestSplitsMs: readonly number[]
}

const WOBBLE_FADE_S = 0.35
const HOP_FROM = 200
const SWING_S = 0.5
const SWING_DEG = 35
/** A first-timer's gaze goes to the wall beside them and not along it. */
const STARE_DEG = 30
/** Falling this much faster than the course does, or this far off the line, is when they let go of everything. */
const SCARY_UNITS = 70

/**
 * A surfer with a person's limits, style and nerves. It sends a view angle and keys, like a player. `habit` is how much
 * of a first-timer is in them, 0 to 1: they hold forward, look at the ramp and let go in a panic, because the ramp
 * comes, not because a number says so.
 */
export const createPersonSurfer = (
    { hands, style, habit }: { hands: Hands; style: Style; habit: number },
    seed: number,
    pressure: Pressure,
): ((run: Run) => Input) => {
    const random = createRandom(seed)
    let greed = style.greed
    const input: Input = { yaw: 0, keys: 0 }
    const seen: { x: number; z: number; vx: number; vz: number }[] = []
    let writeAt = 0
    let wobble = 0
    let misjudged = 0
    let section = -1
    let key = 0
    let wantedKey = 0
    let keyWaitMs = 0
    let view = 0
    let turning = 0
    let rattled = 0
    let forwardS = 0
    let stareS = 0
    let panicS = 0
    let swingS = 0
    let hadPanic = false

    return (run) => {
        const { wallMs, stepMs } = steppingOf(run.settings)
        const dt = wallMs / 1000
        const { line } = run.course
        const { position: p, velocity: v } = run.mover
        if (run.news === 'fall') {
            rattled = 1
        }
        if (run.placed !== null || run.tick === 0) {
            seen.length = 0
            writeAt = 0
            // The assist holds the line by itself, and pulls against whoever looks away from it.
            greed = style.greed * Math.max(0, 1 - 1.2 * run.settings.difficulty.strafeAssist)
            view = ((run.placed ?? 0) / 65_536) * 2 * Math.PI
            turning = 0
        }
        rattled *= Math.exp(-dt / Math.max(0.05, hands.recoverS))
        const split = run.splitsMs.at(-1)
        const best = pressure.bestSplitsMs[run.splitsMs.length - 1]
        const onRecord = split !== undefined && best !== undefined && split < best && run.falls === 0
        const shaky = 1 + rattled * 1.2 + (onRecord ? hands.nerves : 0)

        const delay = Math.max(1, Math.round(hands.reactionMs / wallMs))
        const old = seen[writeAt % delay] ?? { x: p.x, z: p.z, vx: v.x, vz: v.z }
        const lateS = (Math.min(writeAt, delay) * stepMs) / 1000
        const x = old.x + old.vx * lateS
        const z = old.z + old.vz * lateS
        const { vx, vz } = old
        seen[writeAt % delay] = { x: p.x, z: p.z, vx: v.x, vz: v.z }
        writeAt += 1

        const beside = line[run.lineIndex]
        const next = line[run.lineIndex + 1]
        if (beside === undefined || next === undefined) {
            return input
        }
        if (section !== beside.section) {
            ;({ section } = beside)
            misjudged = gaussian(random) * hands.lineUnits
            hadPanic = false
            if (random() < habit) {
                // W has always been the key that goes, so it goes down until the ramp throws them off or teaches them.
                forwardS = (0.5 + random() * 2.5) * habit
            }
            stareS = random() < habit ? (0.6 + random()) * habit : 0
        }
        wobble += (-wobble * dt) / WOBBLE_FADE_S
        wobble += gaussian(random) * hands.wobbleDeg * shaky * Math.sqrt((2 * dt) / WOBBLE_FADE_S)
        if (run.phase === 'ready') {
            const quick = Math.hypot(v.x, v.z)
            if (hands.runUp < 0.5 || quick < HOP_FROM) {
                view += wobble * 0.002
                input.yaw = stepsFromRadians(view)
                input.keys = FORWARD
                return input
            }
            // Hop, and swing view and key together: in the air every swing adds speed, and nothing rubs it off.
            swingS += dt
            const beat = (swingS / SWING_S) * 2 * Math.PI
            const swing = Math.sin(beat) * SWING_DEG * hands.runUp + wobble
            view = (swing * Math.PI) / 180
            input.yaw = stepsFromRadians(view)
            // A jump needs the key up before it goes down.
            input.keys = (Math.cos(beat) > 0 ? LEFT : RIGHT) | (run.mover.onGround && !run.mover.jumpHeld ? JUMP : 0)
            return input
        }
        swingS = 0

        const speed = Math.hypot(vx, vz)
        const ahead = pointAhead(line, run.lineIndex, vec(x, 0, z), 90 + speed * hands.planS)
        const reach = Math.hypot(ahead.x - x, ahead.z - z)
        const side = beside.side === 0 ? next.side : beside.side
        const aside = (misjudged + style.ride * side) / Math.max(200, reach)
        const wanted = Math.atan2(-(ahead.x - x), -(ahead.z - z)) + aside
        const going = Math.atan2(-vx, -vz)
        const off = angleBetween(going, wanted)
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
            keyWaitMs = hands.keyDelayMs * (0.5 + random()) * shaky
        }
        keyWaitMs -= wallMs
        if (keyWaitMs <= 0) {
            key = wantedKey
        }
        const lead = Math.asin(clamp(30 / Math.max(speed, 60), 0, 1)) * (wantedKey === LEFT ? -1 : 1)
        let stare = 0
        let held = key
        if (onRamp) {
            if (stareS > 0) {
                stareS -= dt
                stare = ((side * STARE_DEG * Math.PI) / 180) * habit
            }
            if (forwardS > 0) {
                forwardS -= dt
                held |= FORWARD
            }
            const scared = -run.astray * side < -SCARY_UNITS || Math.abs(off) > 0.5
            if (scared && !hadPanic && random() < habit) {
                hadPanic = true
                panicS = 0.4 + random() * 0.8
            }
        }
        if (panicS > 0) {
            panicS -= dt
            held = 0
        }
        const goal = going + off * style.overturn + lead * greed + (wobble * Math.PI) / 180 + stare
        const most = (hands.turnDegPerS * Math.PI) / 180
        const rate = clamp(angleBetween(view, goal) * 9, -most, most)
        turning += (rate - turning) * Math.min(1, dt * 25)
        view += turning * dt
        input.yaw = stepsFromRadians(view)
        input.keys = held
        return input
    }
}
