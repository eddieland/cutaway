import { FixedClock } from '@cutaway/core'

import type { Attempt } from './attempts.ts'
import { berth, locate, underway, watch } from './attempts.ts'
import { actions, course, finalRun, mix, pace, reprieve, tide } from './pace.ts'
import { relay, collect } from './relay.ts'

export const tau = Math.PI * 2
export function clamp(x: number, low = 0, high = 1) {
    return Math.max(low, Math.min(x, high))
}
export function ease(time: number, start: number, end: number) {
    const x = clamp((time - start) / (end - start))
    return x * x * (3 - 2 * x)
}
export function delta(a: number) {
    return Math.atan2(Math.sin(a), Math.cos(a))
}
export function sand(x: number, z: number) {
    const edge = -z + Math.sin(x * 0.21) * 1.5
    return -Math.max(
        0.9,
        4.6 -
            z * 0.14 +
            0.5 * Math.sin(z * 0.5 + x * 0.24) +
            Math.sin(0.31 * x) * 0.48 +
            38 * ease(edge, 19, 32) +
            0.5 * Math.max(0, edge - 28),
    )
}
export function wave(x: number, z: number, t: number) {
    return (
        Math.sin(x * 0.82 + z * 1.15 + t * 1.84) * 0.072 +
        Math.sin(x * 1.93 - z * 1.4 + t * 2.3) * 0.039 +
        Math.sin(z * 3.3 + x * 0.3 - t * 2.6) * 0.026
    )
}
const lap = [
    [0, 10],
    [3.2, 5],
    [6, 0],
    [13, -8],
    [6, -14],
    [-3, -15],
    [-10, -9],
    [-13, -2],
    [-13, 9],
    [-6, 14],
]
export class Swim {
    readonly clock = new FixedClock(1 / pace.hz)
    time = 0
    kiteX = -2
    kiteZ = -14
    kiteY = 0
    get flying() {
        return this.attached === 'kite' || this.isLast('kite')
    }
    get probing() {
        return this.attached === 'dive' || this.isLast('dive')
    }
    penX = 11
    penZ = 5
    penY = 0
    get inPen() {
        return this.attached === 'pen' || this.isLast('pen')
    }
    pierX = -14
    pierZ = 12
    pierY = 0
    isLast(stop: Attempt) {
        return this.time >= tide.measure && this.choice === stop && !this.trip
    }
    began: Record<Attempt, number> = {
        boat: Infinity,
        pier: Infinity,
        pen: Infinity,
        bell: Infinity,
        kite: Infinity,
        dive: Infinity,
        float: Infinity,
    }
    trip: Attempt | null = null
    attached: Attempt | null = null
    choice: Attempt = 'float'
    arrived = -100
    leftBoat = -100
    exitX = 0
    exitZ = 0
    rang = -100
    still = 0
    visited = new Set<Attempt>()
    wait = 0
    delayed = 0
    get aboard() {
        return this.attached === 'boat'
    }
    get following() {
        return this.guide || this.clock.timeS < this.glideUntil
    }
    get rising() {
        return this.diving || this.depth > 0.1
    }
    kickUp() {
        this.diving = false
        if (this.clock.timeS - this.kick >= pace.kickS) {
            this.kick = this.clock.timeS
        }
    }
    get riding() {
        return this.trip !== null || (this.following && !this.done && this.leg < 16)
    }
    x = 0
    z = 16
    y = 0.34
    yaw = 0
    pitch = -0.09
    looked = -10
    vx = 0
    vz = 0
    vy = 0
    breath = 0
    beatAt = 0
    bpm = mix.restBpm
    kick = -10
    glideUntil = -10
    gasp = -10
    chime = -10
    stroke = 0
    effort = 0
    air = 1
    idle = 0
    forward = 0
    side = 0
    turn = 0
    tilt = 0
    diving = false
    catching = false
    guide = false
    rings = 0
    targetX = 0
    targetZ = 10
    targetY = 0
    lastRing = -10
    swell = 1
    leg = 0
    progress = 0
    done = false
    carry = false
    picked = 0
    pairX = 0
    pairZ = 0
    get pair() {
        return (this.leg === 1 || this.leg === 6) && this.picked === 0
    }
    get sounding() {
        return Math.round(Math.max(0, this.y - this.floor(this.x, this.z)))
    }
    startX = 0
    startZ = 0
    offset = 0
    shipX = -7.4
    shipY = 0
    shipZ = -6
    bellX = 5
    bellY = 0
    bellZ = -2
    shadeZ = 100
    shadeOrigin = 0
    launched = 0
    lift = 0
    lineAngle = 0
    floor(x: number, z: number) {
        return sand(x, z) + this.lift * Math.exp(-((x + 5) ** 2 + (z + 8) ** 2) * 0.019)
    }
    get inLight() {
        return Math.abs(this.shadeZ - this.z) > course.shadeWidthM / 2
    }
    get holding() {
        return (this.carry && this.leg !== 9) || (this.leg === 11 && !this.done)
    }
    get finished() {
        return this.time >= tide.end
    }
    get sink() {
        return ease(this.time, tide.gather, tide.dark)
    }
    get showRing() {
        return (
            !this.trip &&
            !this.attached &&
            !this.done &&
            this.leg < 14 &&
            this.leg !== 9 &&
            !(this.leg === 6 && this.carry)
        )
    }
    get focus() {
        return this.angle
    }
    sea() {
        const t = this.time
        this.swell =
            1 -
            0.985 *
                ease(t, tide.lull, tide.lull + course.lullInS) *
                (1 - ease(t, tide.shade, tide.shade + course.lullOutS))
        this.lineAngle = ease(t, tide.anchor, tide.anchor + course.tensionS) * 0.98
        this.lift =
            course.liftM *
            ease(t, tide.sounding, tide.sounding + course.heaveS) *
            (1 - ease(t, tide.vanishing, tide.back))
        this.shadeZ = this.shadeOrigin + 3 - (t - tide.shade) * course.shadowSpeed
        this.offset = course.sweepM * ease(t, tide.lip + course.sandS, tide.open + course.crossingS)
        this.shipX = -7.4 - 7 * ease(t, tide.stern, tide.undertow) + 12 * ease(t, tide.lip, tide.open)
        this.shipZ = -6 - 8 * ease(t, tide.stern, tide.undertow) - this.offset
        const out = ease(t, tide.lip, tide.open) * (1 - ease(t, tide.open + course.crossingS, tide.measure))
        this.shipX -= out * 6
        this.shipZ += out * 8
        const slide = ease(this.clock.timeS - this.began.boat, reprieve.boat, reprieve.boat + actions.breakS)
        this.shipZ += actions.beachM * ease(this.clock.timeS - this.began.boat, 0, reprieve.boat) * (1 - slide)
        this.shipX -= slide * 6 * (1 - ease(t, tide.measure, tide.gather))
        const raft = Math.max(
            ease(t, tide.lip, tide.open),
            ease(this.clock.timeS - this.began.pier, reprieve.pier, reprieve.pier + 12),
        )
        this.pierX = -14 + 5 * raft
        this.pierZ = 12 - 11 * raft - this.offset - 19 * ease(t, tide.lip, tide.open)
        this.pierY = raft * 0.28 - (this.isLast('pier') ? ease(t, tide.gather, tide.below) * 18 : 0)
        this.penZ = 5 - this.offset - 24 * ease(t, tide.lip, tide.open)
        this.penY = this.isLast('pen') ? -6 * ease(t, tide.gather, tide.below) : 0
        const drag = ease(this.clock.timeS - this.began.kite, reprieve.kite, reprieve.kite + actions.breakS)
        this.kiteZ = -14 + 3 * ease(this.clock.timeS - this.began.kite, 0, reprieve.kite) - 11 * drag - this.offset
        this.kiteY = this.isLast('kite') ? -23 * ease(t, tide.gather, tide.below + 2) : 0
        this.shipY = -11 * ease(t, tide.gather + 3, tide.below + 6)
        this.bellX = 5 - 13 * ease(t, tide.vanishing, tide.back)
        this.bellY = -3.7 * ease(t, tide.vanishing, tide.vanishing + 6) * (1 - ease(t, tide.back - 4, tide.back))
        const toll = this.clock.timeS - this.rang
        this.still = ease(toll, 0, actions.replyS) * (1 - ease(toll, actions.stillS, actions.stillS + 3))
        this.lineAngle *= 1 - 0.72 * this.still
        this.swell *= 1 - 0.79 * this.still
        if (this.inPen) {
            this.swell *= 1 - 0.9 * ease(this.clock.timeS - this.arrived, 0, 2)
        }
        if (this.attached === 'bell') {
            this.bellY -= 3 * ease(toll, reprieve.bell, reprieve.bell + 6)
        }
        if (this.isLast('bell')) {
            this.bellY -= 25 * ease(t, tide.gather - 7, tide.below + 3)
        }
        this.bellZ = -2 - 8 * ease(t, tide.vanishing, tide.back) - this.offset - 6 * ease(t, tide.undertow, tide.lip)
        // The same current that took the swimmer now draws the floating landmarks past them.
        const sweep = ease(t, tide.gather - 2, tide.below)
        this.shipX += 5 * sweep
        this.shipZ -= 6 * sweep
        this.bellX += 6 * sweep
        this.bellZ -= 6 * sweep
        this.penX = 11 - 11 * sweep
        this.penZ -= 5 * sweep
        this.pierX += 9 * sweep
        this.pierZ -= 14 * sweep
        this.kiteZ -= 6 * sweep
        this.kiteX = -2 + 3 * sweep
    }
    constructor() {
        this.clock.maxStepsPerFrame = 30
    }
    get surface() {
        return this.swell * wave(this.x, this.z, this.clock.timeS)
    }
    get depth() {
        return Math.max(0, this.surface - this.y)
    }
    get range() {
        return Math.hypot(this.x - this.targetX, this.z - this.targetZ)
    }
    get angle() {
        return Math.atan2(this.targetX - this.x, this.z - this.targetZ)
    }
    look(dx: number, dy: number) {
        this.yaw = delta(this.yaw + dx)
        this.pitch = clamp(this.pitch + dy, -1.52, 1.56)
    }
    release() {
        this.forward = 0
        this.side = 0
        this.tilt = 0
        this.turn = 0
        this.guide = false
        this.glideUntil = -10
    }
    goal() {
        const point = lap[this.rings % lap.length]
        this.targetX = point?.[0] ?? 0
        this.targetZ = point?.[1] ?? 10
        this.targetY = 0
        relay(this)
    }
    tick() {
        if (this.finished) {
            return
        }
        this.clock.step()
        const dt = this.clock.stepS
        if (this.wait > 0 && this.clock.tick % 2 === 0) {
            this.wait--
            this.delayed++
        }
        this.time = (this.clock.tick - this.delayed) * dt
        const t = this.time
        const previous = this.offset
        this.sea()
        this.goal()
        berth(this)
        this.look(this.turn * dt * 1.95, this.tilt * dt * 1.25)
        const aim = delta(this.focus - this.yaw)
        if (this.riding && !this.attached && this.range > 0.72) {
            this.look(
                clamp(aim, -0.55, 0.55) * dt * 4,
                (Math.atan2(this.targetY - this.y, Math.max(2, this.range)) - this.pitch) * dt * 3,
            )
        }
        const tug = this.leg === 5 && !this.trip && !this.done && this.range < 2.75
        const brake = this.leg >= 3 && this.leg < 15 ? clamp((this.range - 0.7) * 1.1) : 1
        const push = this.attached ? 0 : this.riding ? (tug ? 1 : clamp(1.3 - Math.abs(aim)) * brake) : this.forward
        const effort = Math.min(1, Math.hypot(push, this.side))
        this.effort += (effort - this.effort) * dt * 5
        this.idle = effort > 0.05 ? 0 : this.idle + dt
        this.stroke += (dt * this.effort * tau) / pace.strokeS
        const force = tug ? clamp((this.range - 1.5) * 0.8) : 1
        const power =
            (force * pace.speedMps * (1 + 0.44 * Math.cos(this.stroke))) / Math.max(1, Math.hypot(push, this.side))
        const drag = dt / (effort > 0 ? 0.27 : pace.glideS)
        this.vx += ((Math.sin(this.yaw) * push + Math.cos(this.yaw) * this.side) * power - this.vx) * drag
        this.vz += ((-Math.cos(this.yaw) * push + Math.sin(this.yaw) * this.side) * power - this.vz) * drag
        const pull = ease(t, tide.slack, tide.slack + 6) * (1 - ease(t, tide.offWatch, tide.offWatch + 5))
        const back = ease(t, tide.backwash, tide.backwash + 3) * (1 - ease(t, tide.lull, tide.lull + 1))
        const current = 0.74 * ease(t, tide.undertow, tide.undertow + 6) + 1.84 * ease(t, tide.open - 4, tide.open + 6)
        const exposure = (1 - this.still * 0.87) * (1 - 0.7 * ease(this.depth, 1.3, 5))
        const drift = t >= tide.measure ? Math.sin(((t - tide.measure) * tau) / course.foldS) : 0
        const guideHome = ease(t, tide.lip + course.sandS, tide.open)
        this.x = clamp(
            this.x + dt * (this.vx + back * 0.68 * exposure + drift * 1.4 - this.x * guideHome * 0.14),
            -31,
            31,
        )
        const vz = this.vz - (pull * 0.87 + current) * exposure - (this.z + this.offset + 13) * guideHome * 0.14
        this.z = clamp(this.z + dt * vz - (this.offset - previous), -41 - this.offset, 21 - this.offset)
        if (this.depth > 0.25) {
            this.gasp = Infinity
        }
        if (this.depth === 0 && this.gasp === Infinity) {
            this.gasp = this.clock.timeS
        }
        this.breath += (dt * tau * (1 + 0.52 * this.effort)) / mix.inhaleS
        const pulse =
            this.attached === 'float'
                ? mix.restBpm - 9
                : Math.max(
                      mix.restBpm + (mix.swimBpm - mix.restBpm) * this.effort,
                      mix.deepBpm * ease(t, tide.measure, tide.below),
                  )
        this.bpm += (pulse - this.bpm) * dt * 0.6
        if (this.clock.timeS - this.beatAt >= 60 / this.bpm) {
            this.beatAt = this.clock.timeS
        }
        this.air = clamp(this.air + dt * (this.depth > 0.05 ? -1 / pace.lungsS : 1 / pace.refillS))
        if (this.air <= 0.2) {
            this.diving = false
            this.catching = true
        }
        if (this.air >= 0.96) {
            this.catching = false
        }
        const down = this.diving && !this.catching
        const shelf = this.probing ? 9 : 18
        const arrest = this.following && this.targetY < -1 && this.y < this.targetY + 0.08
        const pass = t - tide.measure
        const heave = ease(pass, 0, finalRun.diveInS) * (1 - ease(pass, finalRun.releaseS, finalRun.breatheS))
        const dip = heave * (3.6 + Math.sin(((t - tide.measure) * tau) / course.foldS) * 2.3)
        const taken =
            dip +
            finalRun.sinkM * this.sink ** 1.62 +
            (this.isLast('dive') ? finalRun.depthM * (heave + this.sink * (1 - this.sink)) : 0)
        const lift = clamp(
            (this.surface + (this.aboard && t < tide.gather ? 1.84 : 0.33) - this.y - taken) * 5,
            -3.5,
            2.3,
        )
        const kick = pace.kickMps * (1 - ease(this.clock.timeS - this.kick, 0, pace.kickS)) * ease(this.depth, 0, 1)
        this.vy +=
            ((down && this.sink === 0 ? (arrest || this.depth > shelf ? 0 : -pace.diveMps) : lift + kick) - this.vy) *
            dt *
            5
        this.y = Math.max(this.floor(this.x, this.z) + 0.52, this.y + dt * this.vy)
        if (this.done && this.leg === 12 && !this.trip && !this.attached) {
            this.x += (this.shipX + 5.6 - this.x) * dt * 2
            this.z += (this.shipZ + 1 - this.z) * dt * 2
        }
        underway(this)
        watch(this)
        const draw = dt * ease(t, tide.measure + 6, tide.below) * (1.18 + 4 * ease(t, tide.below - 3, tide.below + 5))
        const gather = this.trip || (this.attached && t < tide.gather) ? 0 : draw
        this.x -= this.x * gather
        this.z += (-course.sweepM - 24 - this.z) * gather
        if (!this.trip && !this.attached) {
            collect(this)
        }
        if (
            this.clock.timeS - this.looked > actions.graceS &&
            (!this.attached || t >= tide.gather) &&
            !this.trip &&
            (this.idle > pace.idleS || t >= tide.below) &&
            t >= tide.measure &&
            this.turn === 0 &&
            this.tilt === 0
        ) {
            let tilt = -0.11 + 1.63 * ease(t, tide.gather + finalRun.focusS, tide.below + 3)
            let yaw = this.angle
            if (t >= tide.gather && this.choice !== 'float' && this.choice !== 'dive') {
                const before = this.angle
                locate(this, this.choice)
                yaw = before + delta(this.angle - before) * ease(t, tide.gather, tide.gather + finalRun.focusS)
                const angle = Math.atan2(this.targetY - this.y, Math.max(1.8, this.range))
                tilt +=
                    (angle - tilt) *
                    ease(t, tide.gather, tide.gather + 5) *
                    (1 - ease(t, tide.below - 3, tide.below + 2))
            }
            if (this.isLast('float')) {
                tilt = -0.04 + 1.6 * ease(t, tide.gather - 3, tide.below - 5)
            }
            this.look(delta(yaw - this.yaw) * dt * 0.5, (tilt - this.pitch) * dt * 0.4)
        }
    }
}
