import { FixedClock } from '@cutaway/core'

import { pace, tide } from './pace.ts'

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
    [4, 4],
    [10, 0],
    [13, -8],
    [6, -14],
    [-3, -15],
    [-9, -10],
    [-13, -2],
    [-10, 7],
    [-6, 14],
]
export class Swim {
    readonly clock = new FixedClock(1 / pace.hz)
    time = 0
    x = 0
    z = 16
    y = 0.34
    yaw = 0
    pitch = -0.09
    vx = 0
    vz = 0
    vy = 0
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
    }
    goal() {
        const point = lap[this.rings % lap.length]
        this.targetX = point?.[0] ?? 0
        this.targetZ = point?.[1] ?? 10
        this.targetY = 0
        if (this.time >= tide.minnows && this.time < tide.slack) {
            this.targetX += Math.sin(this.time * 0.62) * 2.3
            this.targetY = -1.45
        }
        if (this.time >= tide.offWatch && this.time < tide.hem) {
            this.targetX = -9
            this.targetZ = -5
        }
        if (this.time >= tide.hem) {
            this.targetX = 5
            this.targetZ = -2
            this.targetY = -2.2
        }
    }
    tick() {
        this.clock.step()
        const dt = this.clock.stepS
        this.time = this.clock.timeS
        const t = this.time
        this.goal()
        this.look(this.turn * dt * 1.95, this.tilt * dt * 1.25)
        const aim = delta(this.angle - this.yaw)
        if (this.guide) {
            this.look(
                clamp(aim, -0.55, 0.55) * dt * 4,
                (Math.atan2(this.targetY - this.y, Math.max(2, this.range)) - this.pitch) * dt * 3,
            )
        }
        const push = this.guide ? clamp(1.3 - Math.abs(aim)) : this.forward
        const effort = Math.min(1, Math.hypot(push, this.side))
        this.effort += (effort - this.effort) * dt * 5
        this.idle = effort > 0.05 ? 0 : this.idle + dt
        this.stroke += (dt * this.effort * tau) / pace.strokeS
        const power = (pace.speedMps * (1 + 0.44 * Math.cos(this.stroke))) / Math.max(1, Math.hypot(push, this.side))
        const drag = dt / (effort > 0 ? 0.27 : pace.glideS)
        this.vx += ((Math.sin(this.yaw) * push + Math.cos(this.yaw) * this.side) * power - this.vx) * drag
        this.vz += ((-Math.cos(this.yaw) * push + Math.sin(this.yaw) * this.side) * power - this.vz) * drag
        const pull = ease(t, tide.slack, tide.slack + 6) * (1 - ease(t, tide.offWatch, tide.offWatch + 5))
        this.x = clamp(this.x + dt * this.vx, -34, 34)
        this.z = clamp(this.z + dt * (this.vz - pull * 0.87), -39, 21)
        this.air = clamp(this.air + dt * (this.depth > 0.05 ? -1 / pace.lungsS : 1 / pace.refillS))
        if (this.air <= 0.2) {
            this.diving = false
            this.catching = true
        }
        if (this.air >= 0.96) {
            this.catching = false
        }
        const down = this.diving && !this.catching
        const lift = clamp((this.surface + 0.33 - this.y) * 5, -1, 2.3)
        this.vy += ((down ? -pace.diveMps : lift) - this.vy) * dt * 5
        this.y = Math.max(sand(this.x, this.z) + 0.52, this.y + dt * this.vy)
        if (Math.hypot(this.range, this.y - this.targetY) < pace.ringRadiusM && t - this.lastRing > 1) {
            this.lastRing = t
            this.rings++
            this.goal()
        }
    }
}
