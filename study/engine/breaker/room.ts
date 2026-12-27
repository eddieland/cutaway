import { stepLeaning } from './core/lean.ts'
import { createRider, dropIn } from './core/rider.ts'

export const START = 930
export const END = 1680
export const AMBER = 0xff8827
export const PULSE = 0xff207c
export const SAVE = 'breaker-study/room-1'
export const COLUMNS = 360
export const SHARDS = 24

// Centers in meters, just off the face of the slab. The board crosses each plane only once.
export const blocks = [
    { x: 1120, y: 32, z: 115 },
    { x: 1230, y: 10, z: 122 },
    { x: 1380, y: 18, z: 143 },
    { x: 1540, y: 37, z: 143 },
]

export function paint(index: number) {
    return index % 2 === 1 ? PULSE : AMBER
}

export function strike(ctx: AudioContext, index: number) {
    if (paint(index) === PULSE) {
        crack(ctx, 196, 'sawtooth')
    } else {
        crack(ctx, 740, 'triangle')
    }
}

export class Ride {
    readonly rider = createRider()
    lean = 0
    score = 0
    next = 0
    hit = -1
    flashS = -1
    color = AMBER
    constructor() {
        dropIn(this.rider, START)
    }
    get done() {
        return this.rider.x >= END || this.rider.state !== 'riding'
    }
    // A thumb on either half stands in for a gentle tilt. No motion permission needed.
    step(lean: number) {
        this.lean = lean * 0.25
        stepLeaning(this.rider, this.lean)
        const block = blocks[this.next]
        if (block && this.rider.x >= block.x) {
            const index = this.next++
            if (Math.hypot(this.rider.y - block.y, this.rider.z - block.z) < 7) {
                this.hit = index
                this.score++
                this.flashS = this.rider.timeS
                return index
            }
        }
        return -1
    }
}

// Short sound effect. The caller owns gesture unlock, mute and failure handling.
function crack(ctx: AudioContext, hz: number, type: OscillatorType) {
    const now = ctx.currentTime
    const voice = ctx.createOscillator()
    const volume = ctx.createGain()
    voice.type = type
    voice.frequency.setValueAtTime(hz, now)
    voice.frequency.exponentialRampToValueAtTime(hz * 0.24, now + 0.17)
    volume.gain.setValueAtTime(0.14, now)
    volume.gain.exponentialRampToValueAtTime(0.0001, now + 0.22)
    voice.connect(volume).connect(ctx.destination)
    voice.start(now)
    voice.stop(now + 0.23)
}

export interface Point {
    x: number
    y: number
    z: number
}

// A burst that travels down the wave with you. The same positions go to both renderers.
export function burst(ride: Ride, i: number, position: Point) {
    const age = ride.rider.timeS - ride.flashS
    if (age >= 0.6) {
        return false
    }
    if (ride.color === PULSE) {
        const angle = (i / SHARDS) * Math.PI * 2 + age * 3
        const ring = 0.4 + 9 * age
        position.x = ride.rider.x + 5
        position.y = ride.rider.y + 1 + Math.sin(angle) * ring
        position.z = ride.rider.z + Math.cos(angle) * ring
        return true
    }
    const a = i * 2.4
    const radius = 0.22 + age * (5 + (i % 6))
    position.x = ride.rider.x + 3 + (i % 5)
    position.y = ride.rider.y + 1 + Math.sin(a) * radius + age * (3 - 9 * age)
    position.z = ride.rider.z + Math.cos(a) * radius
    return true
}
