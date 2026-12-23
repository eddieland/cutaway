/**
 * The car: what it can sense, and what steering and the pedal do to it. No car touches another, so each can be
 * stepped without asking about the rest: thousands at once on a GPU, or a few hundred in a loop here.
 */
import { hashCell } from '@cutaway/core'

import { INPUTS } from './brain.ts'
import { LINE_POINTS, alongAt, roomAt } from './track.ts'
import type { Track } from './track.ts'

/** One simulation step. */
export const STEP_S = 1 / 60
/** Seven rays, from hard left to hard right of where the car points. */
export const RAYS = INPUTS - 1
export const RAY_ANGLES = [-1.5, -0.8, -0.35, 0, 0.35, 0.8, 1.5] as const
export const RAY_RANGE_M = 30
export const RAY_STEPS = 14
export const TOP_SPEED = 24
/** The car never stops: with the pedal all the way back it still rolls this fast, so every driver goes somewhere. */
export const CRAWL = 4
export const GAS = 10
export const BRAKE = 18
/** The tightest circle the wheels allow, and the most sideways pull the tires hold. */
export const TIGHTEST_M = 5.5
export const GRIP = 16
/** Progress is only believed in steps this small: a road that crosses itself is not a shortcut. */
export const JUMP_M = 6

export interface Car {
    x: number
    z: number
    heading: number
    speed: number
    /** Meters gained along the track since the start. Backwards counts against it. */
    gainedM: number
    /** How far round the track it was last seen, in meters. */
    alongM: number
    crashed: boolean
}

export function createCar(): Car {
    return { x: 0, z: 0, heading: 0, speed: 0, gainedM: 0, alongM: 0, crashed: false }
}

/** Put a car on the start line, `sideM` to the right of the middle. */
export function toStart(car: Car, track: Track, sideM: number): void {
    car.x = track.startX - Math.sin(track.startHeading) * sideM
    car.z = track.startZ + Math.cos(track.startHeading) * sideM
    car.heading = track.startHeading
    car.speed = 0
    car.gainedM = 0
    car.alongM = alongAt(track, car.x, car.z)
    car.crashed = false
}

/**
 * How far a ray goes before it leaves the road. The grid says how far the nearest edge is in any direction, so a
 * step of that length can never jump over one: big steps in the open, small ones by the edge.
 */
export function look(track: Track, x: number, z: number, dx: number, dz: number): number {
    let far = 0
    for (let i = 0; i < RAY_STEPS; i++) {
        const room = roomAt(track, x + dx * far, z + dz * far)
        if (room < 0.05) {
            break
        }
        far += room
    }
    return Math.min(far, RAY_RANGE_M)
}

/** Where a driver lines up: up to two meters either side of the middle, so that no two starts are quite alike. */
export function startSideM(seed: number, generation: number, driver: number): number {
    return driver === 0 ? 0 : ((hashCell(seed, generation, driver) & 255) / 255) * 4 - 2
}

/** Everything the driver knows about the world: seven distances and a speed, each scaled to about 0 to 1. */
export function sense(track: Track, car: Car, out: Float32Array): void {
    for (let r = 0; r < RAYS; r++) {
        const angle = car.heading + (RAY_ANGLES[r] ?? 0)
        out[r] = look(track, car.x, car.z, Math.cos(angle), Math.sin(angle)) / RAY_RANGE_M
    }
    out[RAYS] = car.speed / TOP_SPEED
}

/** One step of the car. Faster than its tires can hold, it turns less than the wheels ask, and runs wide. */
export function drive(track: Track, car: Car, steer: number, pedal: number): void {
    if (car.crashed) {
        return
    }
    // The pedal asks for a speed, and the engine or the brakes take the car there. Let go, it cruises half-way.
    const wanted = CRAWL + (TOP_SPEED - CRAWL) * (pedal * 0.5 + 0.5)
    car.speed += Math.min(GAS * STEP_S, Math.max(-BRAKE * STEP_S, wanted - car.speed))
    car.heading += steer * Math.min(car.speed / TIGHTEST_M, GRIP / Math.max(car.speed, 1)) * STEP_S
    car.x += Math.cos(car.heading) * car.speed * STEP_S
    car.z += Math.sin(car.heading) * car.speed * STEP_S
    const along = alongAt(track, car.x, car.z)
    let gained = along - car.alongM
    gained -= Math.round(gained / track.lengthM) * track.lengthM
    if (Math.abs(gained) < JUMP_M) {
        car.gainedM += gained
        car.alongM = along
    }
    car.crashed = roomAt(track, car.x, car.z) < 0
}

/**
 * A steady hand on the wheel: the steering that brings the car round to a point. Whoever uses it knows where the road
 * goes, which the drivers never do.
 */
export function steerTowards(car: Car, x: number, z: number): number {
    const turn = Math.atan2(z - car.z, x - car.x) - car.heading
    return Math.max(-1, Math.min(1, Math.atan2(Math.sin(turn), Math.cos(turn)) * 1.8))
}

/** How far ahead a steady hand looks: further when faster. */
export function lookAheadM(speed: number): number {
    return 5 + speed * 0.35
}

/** The pedal that asks for a speed: the way round from `drive`. */
export function pedalFor(speed: number): number {
    return Math.max(-1, Math.min(1, ((speed - CRAWL) / (TOP_SPEED - CRAWL)) * 2 - 1))
}

/** Which way the road runs at a point of its middle line, in radians. */
function roadHeading(track: Track, i: number): number {
    const a = ((i % LINE_POINTS) + LINE_POINTS) % LINE_POINTS
    const b = (a + 2) % LINE_POINTS
    const { line } = track
    return Math.atan2((line[b * 2 + 1] ?? 0) - (line[a * 2 + 1] ?? 0), (line[b * 2] ?? 0) - (line[a * 2] ?? 0))
}

/** Put a moving car somewhere on the track: `alongM` round it, `sideM` to the right of the middle, turned by `turn`. */
export function putOnLine(car: Car, track: Track, alongM: number, sideM: number, turn: number, speed: number): void {
    const i = Math.floor((alongM / track.lengthM) * LINE_POINTS) % LINE_POINTS
    const heading = roadHeading(track, i)
    car.x = (track.line[i * 2] ?? 0) - Math.sin(heading) * sideM
    car.z = (track.line[i * 2 + 1] ?? 0) + Math.cos(heading) * sideM
    car.heading = heading + turn
    car.speed = speed
    car.gainedM = 0
    car.alongM = alongAt(track, car.x, car.z)
    car.crashed = roomAt(track, car.x, car.z) < 0
}

/**
 * A teacher for when nobody is at the wheel: it follows the middle of the road and slows for bends, by looking at the
 * map, which the drivers never see. Writes steer and pedal into `out`.
 */
export function steadyHand(track: Track, car: Car, out: Float32Array): void {
    const perM = LINE_POINTS / track.lengthM
    const here = car.alongM * perM
    const ahead = Math.round(here + lookAheadM(car.speed) * perM) % LINE_POINTS
    out[0] = steerTowards(car, track.line[ahead * 2] ?? 0, track.line[ahead * 2 + 1] ?? 0)
    let bend = 0
    for (let m = 0; m < 4 + car.speed * 1.1; m += 3) {
        const turn =
            roadHeading(track, Math.round(here + (m + 4) * perM)) - roadHeading(track, Math.round(here + m * perM))
        bend = Math.max(bend, Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) / 4)
    }
    out[1] = pedalFor(Math.min(20, Math.sqrt(10 / Math.max(bend, 0.01))))
}
