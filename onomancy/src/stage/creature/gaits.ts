import { clamp01, damp, lerp, smoothstep } from '../core/rng.ts'
import type { Gait } from '../looks/looks.ts'
import type { Manner } from './plan.ts'
import { ARCH, ARCH_REST } from './plan.ts'
import type { Pose } from './pose.ts'
import type { Carriage, Rig } from './rig.ts'
import type { Feeling } from './types.ts'

/** The body's part of a walk, for each way to walk that there is. The feet do theirs in `feet.ts`. */

/** What a gait knows, each frame. */
export interface Going {
    dtS: number
    pose: Pose
    carriage: Carriage
    rig: Rig
    gait: Gait
    feeling: Feeling
    /** Meters a second now, and at its own walk. */
    speed: number
    walkM: number
    turnRate: number
    /** Radians it leans into starting and stopping. */
    lean: number
}

/** Where it is in its walk. It outlives a rebuilt body, so a step goes on when the body grows. */
export interface Rhythm {
    /** 0 to 1, once around for each foot. */
    cycle: number
    /** Radians, for what never stands still. */
    swim: number
    /** Radians it has rolled since it last stood up, how fast it still does, and how dizzy that makes it. */
    roll: number
    rollV: number
    dizzy: number
}

const TAU = Math.PI * 2

export const GAITS: Record<Manner['gait'], (g: Going, at: Rhythm) => void> = { step, swim, roll, inch, flit, slide }

function step(g: Going, at: Rhythm): void {
    const { pose: out, carriage, rig, speed, walkM, feeling, turnRate } = g
    const { manner } = rig
    const { bounce, sway, stomp } = g.gait
    const { heightM } = rig.body.size
    const go = clamp01(speed / Math.max(0.05, walkM * 0.6))
    const run = clamp01((speed / Math.max(0.05, walkM) - 1) / 0.8)
    const happy = 1 + feeling.joy * 0.5 - feeling.sad * 0.5 - feeling.tired * 0.4
    const turning = clamp01(Math.abs(turnRate) * 0.5)
    carriage.waveRad = manner.wave * Math.max(go, turning * 0.4)
    const travelM = rig.travelM * (1 + run * 0.35) * (0.86 + bounce * 0.14)
    const hz = speed <= 0 ? 0 : Math.max(0.75, (speed * manner.duty) / travelM)
    at.cycle = (at.cycle + hz * g.dtS) % 1
    const { cycle } = at
    carriage.wavePhase = cycle * TAU
    // A left hind foot is in the air from 0 to 1 - duty: that is when the right one carries it.
    const mid = (1 - manner.duty) / 2
    const side = Math.cos((cycle - mid) * TAU)
    const twice = Math.cos((cycle - mid) * TAU * (manner.bounds ? 1 : 2))
    const bobM = manner.bob * (0.5 + bounce) * happy * (1 + run * 1.1)
    carriage.riseM = twice * bobM * heightM * go
    out.crouch += go * (0.06 + run * 0.12)
    out.squash -= twice * go * bobM * 0.55
    out.roll += side * manner.waddle * (0.45 + sway) * go * happy
    out.shiftX -= side * manner.waddle * 0.22 * go
    out.pitch +=
        g.lean + run * 0.05 * go + (manner.bounds ? -Math.cos((cycle - mid - 0.1) * TAU) : -twice) * manner.nod * go
    out.twist -= side * manner.twist * go
    out.flare += Math.max(0, twice) * (manner.rattle ?? 0) * go * happy
    // The head arrives a little late.
    out.headP += Math.cos((cycle - mid - 0.13) * TAU * 2) * (0.025 + manner.nod * 0.4) * go * (1 + stomp * 0.5)
    out.reach += Math.cos((cycle - mid - 0.2) * TAU * 2) * manner.headBob * go
    out.headR += Math.cos((cycle - mid - 0.12) * TAU) * 0.05 * go * sway
    if (manner.arms === 'swing') {
        const armSwing = Math.sin((cycle - mid + 0.25) * TAU) * (0.35 + run * 0.3) * go
        out.foreLz += armSwing
        out.foreRz -= armSwing
        out.foreLy += run * 0.35 + Math.abs(armSwing) * 0.12
        out.foreRy += run * 0.35 + Math.abs(armSwing) * 0.12
    } else if (manner.arms === 'flap') {
        const flap = run * (0.5 + 0.5 * Math.sin(cycle * TAU * 2))
        out.foreLy += flap
        out.foreRy += flap
        out.foreLx += run * 0.5
        out.foreRx += run * 0.5
    }
    out.side += turnRate * 0.1
    out.roll -= turnRate * go * 0.05
}

/** Through the air as a jellyfish goes through water: it closes, it rises, it opens, it sinks. */
function swim(g: Going, at: Rhythm): void {
    const { pose: out, carriage, rig, speed, walkM, feeling } = g
    const { bounce, sway } = g.gait
    const go = clamp01(speed / Math.max(0.05, walkM * 0.6))
    const run = clamp01((speed / Math.max(0.05, walkM) - 1) / 0.8)
    at.swim += g.dtS * (0.42 + speed * 0.55 + feeling.fear * 0.5) * TAU
    const beat = Math.sin(at.swim)
    const close = Math.cos(at.swim)
    const soft = Math.sin(at.swim * 0.5 + 1)
    const still = 1 - clamp01(out.crouch + out.sit)
    carriage.riseM = beat * (0.035 + 0.05 * go) * (0.6 + bounce * 0.8) * rig.body.size.heightM * still
    out.flare += (-close * (0.16 + 0.35 * go) + 0.1) * (0.4 + still * 0.6)
    out.squash += close * (0.012 + 0.03 * go)
    out.roll += soft * (0.03 + rig.manner.waddle * go * (0.5 + sway)) - g.turnRate * 0.12
    out.shiftX += soft * 0.02 * still
    out.pitch += go * (0.2 + run * 0.22) + close * 0.03 * go
    const late = Math.sin(at.swim - 0.9) * (0.12 + 0.2 * go)
    out.foreLy += late
    out.foreRy += late
    out.foreLz -= go * (0.35 + close * 0.3)
    out.foreRz -= go * (0.35 + close * 0.3)
    out.pitch += g.lean * 1.4
}

/**
 * In a ball, head over heels. It cannot stop where it wants to: it goes past, rocks back, and stands up with the sky
 * still going around.
 */
function roll(g: Going, at: Rhythm): void {
    const { pose: out, carriage, rig, speed, walkM, dtS } = g
    const radiusM = Math.max(0.05, (rig.body.size.ball?.y ?? 0.5) - rig.clearM)
    const go = smoothstep(0.1, 0.35, speed / Math.max(0.05, walkM))
    if (go > 0.5) {
        at.rollV = damp(at.rollV, speed / radiusM, 12, dtS)
        at.dizzy = Math.min(1, at.dizzy + dtS * 0.45)
    } else {
        // On to where its face is in front again, and there it swings.
        const home = Math.round((at.roll + at.rollV * 0.18) / TAU) * TAU
        const rate = 1.05 * TAU
        at.rollV += (rate * rate * (home - at.roll) - 0.34 * rate * at.rollV) * dtS
        at.dizzy = Math.max(0, at.dizzy - dtS * 0.4)
    }
    at.roll += at.rollV * dtS
    if (go < 0.5 && Math.abs(at.rollV) < 0.25 && Math.abs(Math.sin(at.roll / 2)) < 0.03) {
        at.roll = damp(at.roll, Math.round(at.roll / TAU) * TAU, 9, dtS)
    }
    if (go < 0.5 && Math.abs(at.roll) > TAU * 0.99) {
        at.roll -= Math.sign(at.roll) * TAU * Math.floor(Math.abs(at.roll) / TAU + 0.01)
    }
    const rolling = clamp01(Math.max(go, Math.abs(Math.sin(at.roll / 2)) * 4, Math.abs(at.rollV) * 0.5))
    at.swim = damp(at.swim, rolling, rolling > at.swim ? 14 : 5, dtS)
    const ball = at.swim
    out.tipPitch += at.roll
    out.tuck = Math.max(out.tuck, ball)
    out.crouch = lerp(out.crouch, 1, ball)
    // A ball with a face on it is not quite round.
    carriage.riseM = Math.abs(Math.sin(at.roll)) * ball * rig.body.size.heightM * 0.02 * (0.5 + g.gait.bounce)
    out.roll -= g.turnRate * ball * 0.1
    const lid = ball * 0.75
    out.lidL += lid
    out.lidR += lid
    out.lowL += ball * 0.7
    out.lowR += ball * 0.7
    out.smile += ball * 0.6
    const sway = at.dizzy * (1 - ball)
    const t = at.cycle * TAU
    at.cycle = (at.cycle + dtS * 0.62) % 1
    out.roll += Math.sin(t) * sway * 0.13
    out.pitch += Math.cos(t) * sway * 0.08
    out.gazeX += Math.cos(t * 2) * sway * 0.4
    out.gazeY += Math.sin(t * 2) * sway * 0.35
    out.gazeOn += sway * 1.2
    out.pupil -= sway * 0.15
    out.pitch += g.lean * 0.5
}

/** The front goes and the back waits. Then the back comes, and the front is surprised every time. */
function inch(g: Going, at: Rhythm): void {
    const { pose: out, rig, speed, walkM, dtS } = g
    const go = smoothstep(0.02, 0.2, speed / Math.max(0.05, walkM))
    // Each end stands still while the other one moves, as long as the length grows and shrinks at an even pace.
    const drawM = rig.drawM
    at.cycle = (at.cycle + (speed * dtS) / Math.max(0.05, drawM)) % 1
    const { cycle } = at
    const length = Math.abs(cycle * 2 - 1)
    const angle = Math.acos(lerp(Math.cos(ARCH[1]), Math.cos(ARCH[0]), length))
    out.arch += (angle - ARCH_REST) * go
    const arrives = smoothstep(0.38, 0.5, cycle) * (1 - smoothstep(0.55, 0.8, cycle)) * go
    out.squash += arrives * 0.05
    out.headP -= arrives * 0.16 + (length - 0.5) * 0.22 * go
    out.browL += arrives * 0.9
    out.browR += arrives * 0.9
    out.lidL -= arrives * 0.3
    out.lidR -= arrives * 0.3
    out.reach += (length - 0.4) * 0.35 * go
    out.flare += arrives * 0.6
    out.headR += Math.sin(cycle * TAU) * 0.06 * go * g.gait.sway
    out.side += g.turnRate * 0.22
    out.pitch += g.lean * 0.4
}

/** A moth on its way to a lamp: up, not straight, and with more wing than plan. It lands with both feet and is glad. */
function flit(g: Going, at: Rhythm): void {
    const { pose: out, speed, walkM, dtS } = g
    const go = clamp01(speed / Math.max(0.05, walkM))
    const flies = go > 0.12 || Math.abs(g.turnRate) > 0.9 ? 1 : 0
    at.swim = damp(at.swim, flies, flies > at.swim ? 5 : 3.4, dtS)
    const up = at.swim < 0.01 ? 0 : at.swim
    at.cycle = (at.cycle + dtS * (0.55 + go * 0.25)) % 1
    const t = at.cycle * TAU
    const lost = up * (0.6 + g.gait.sway * 0.7)
    out.hop +=
        up * (0.24 + go * 0.12) + lost * (Math.sin(t * 2) * 0.06 + Math.sin(t * 3 + 1) * 0.045) * smoothstep(0.3, 1, up)
    out.hopX += Math.sin(t + 2) * 0.09 * lost
    out.flap += up
    out.pitch += go * 0.24 * up + Math.cos(t * 2) * 0.08 * lost + g.lean
    out.roll += Math.sin(t * 2 + 0.6) * 0.12 * lost - g.turnRate * 0.12 * up
    out.headP -= go * 0.16 * up
    // Its feet do not know what to do.
    out.hindLz += Math.sin(t * 6) * 0.35 * up
    out.hindRz -= Math.sin(t * 6) * 0.35 * up
    out.browL += up * 0.25
    out.browR += up * 0.25
}

/** On one wide foot. A ripple goes through the foot, the neck goes first, and what is on its back sways after it. */
function slide(g: Going, at: Rhythm): void {
    const { pose: out, carriage, speed, walkM, dtS } = g
    const go = clamp01(speed / Math.max(0.05, walkM * 0.7))
    at.cycle = (at.cycle + dtS * (0.3 + 0.55 * go)) % 1
    const t = at.cycle * TAU
    carriage.waveRad = 0.045 * go
    carriage.wavePhase = t
    out.squash += Math.sin(t) * 0.022 * go
    out.reach += (0.22 + Math.sin(t) * 0.2) * go
    out.headP -= Math.cos(t) * 0.07 * go
    out.roll += Math.sin(t + 1) * (0.02 + 0.035 * g.gait.sway) * go
    out.headR -= Math.sin(t + 0.4) * 0.07 * go
    out.side += g.turnRate * 0.35
    out.pitch += g.lean * 0.4
}
