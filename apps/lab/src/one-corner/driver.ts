/**
 * A driver that is not a person: it follows a wanted line with its left thumb and plays back a pedal with its right.
 * The solver searches over such drivers, and the coach uses one to ask "your drive, but with the other pedal here".
 */
import { STEP_S, createCar, driftFromRoad, placeCar, stepCar, thumbForPull } from './car.ts'
import type { Car } from './car.ts'
import { HALF_ROAD_M, readAt } from './corner.ts'
import type { Corner } from './corner.ts'

/** What was done at each meter of the road. `n` is the line; the rest is what drew it. */
export interface Drive {
    readonly timeS: number
    /** Seconds since the start, speed, line, thumbs and tires, one entry a meter. */
    readonly at: Float32Array
    readonly speed: Float32Array
    readonly n: Float32Array
    readonly steer: Float32Array
    readonly pedal: Float32Array
    readonly used: Float32Array
    readonly push: Float32Array
    /** The furthest the middle of the car got from the middle of the road, and where. */
    widestM: number
    widestAt: number
}

export function emptyDrive(corner: Corner): Drive & { timeS: number } {
    const make = (): Float32Array => new Float32Array(corner.lengthM + 1)
    return {
        timeS: 0,
        at: make(),
        speed: make(),
        n: make(),
        steer: make(),
        pedal: make(),
        used: make(),
        push: make(),
        widestM: 0,
        widestAt: 0,
    }
}

/** Fills a `Drive` while a car is stepped. */
export class Recorder {
    readonly drive: Drive & { timeS: number }
    private readonly corner: Corner
    private meter = -1
    private lastS = 0
    private lastT = 0

    constructor(corner: Corner) {
        this.corner = corner
        this.drive = emptyDrive(corner)
    }

    /** Call after every step. True once the car has crossed the finish. */
    note(car: Car): boolean {
        const { drive } = this
        const end = this.corner.lengthM
        while (this.meter < end && car.s >= this.meter + 1) {
            this.meter += 1
            const i = this.meter
            const part = car.s > this.lastS ? (i - this.lastS) / (car.s - this.lastS) : 1
            drive.at[i] = this.lastT + (car.timeS - this.lastT) * Math.min(1, Math.max(0, part))
            drive.speed[i] = Math.hypot(car.speed, car.side)
            drive.n[i] = car.n
            drive.steer[i] = car.steer
            drive.pedal[i] = car.pedal
            drive.used[i] = car.used
            drive.push[i] = Math.max(car.pushFront, car.pushRear)
        }
        if (Math.abs(car.n) > drive.widestM) {
            drive.widestM = Math.abs(car.n)
            drive.widestAt = car.s
        }
        this.lastS = car.s
        this.lastT = car.timeS
        if (this.meter < end) {
            return false
        }
        drive.timeS = drive.at[end] ?? 0
        return true
    }

    /** The car left for good: hold what was last seen, so that the rest can still be compared. */
    giveUp(): Drive {
        const { drive } = this
        const last = Math.max(0, this.meter)
        for (const table of [drive.at, drive.speed, drive.n, drive.steer, drive.pedal, drive.used, drive.push]) {
            table.fill(table[last] ?? 0, last)
        }
        drive.timeS = Infinity
        drive.widestM = Math.max(drive.widestM, HALF_ROAD_M + 5)
        return drive
    }
}

export function isOff(drive: Drive): boolean {
    return drive.widestM > HALF_ROAD_M
}

export interface Plan {
    /** The line to follow and the pedal to give, one entry a meter. */
    readonly n: Float32Array
    readonly pedal: Float32Array
    /** Speeds to hold as well, where they are above zero: the pedal gives a little more or less to stay on them. */
    readonly speed?: Float32Array
}

const LOOK_S = 0.1

/** The left thumb: bend the car's path so that it meets the wanted line. */
export function steerAlong(car: Car, corner: Corner, line: Float32Array): number {
    const ahead = car.s + car.speed * LOOK_S
    const step = 3
    const before = readAt(line, ahead - step)
    const here = readAt(line, ahead)
    const after = readAt(line, ahead + step)
    const bendM = readAt(corner.bend, ahead)
    // The bend of a line that itself wanders across a bending road.
    const lineBend = (before - 2 * here + after) / (step * step)
    const wantBend = bendM / Math.max(0.35, 1 - here * bendM) + lineBend
    const wrong = car.n - readAt(line, car.s)
    const angle = driftFromRoad(car, corner) - Math.atan2(readAt(line, car.s + 1) - readAt(line, car.s - 1), 2)
    const v = car.speed
    const beat = 3.4
    const pull = v * v * wantBend - beat * beat * wrong - 2 * 0.9 * beat * v * Math.sin(angle)
    return thumbForPull(car, corner, pull)
}

const MOST_STEPS = Math.round(24 / STEP_S)

/** How far the last plan got, in meters, so that a search can tell a near miss from a far one. */
export const reach = { lastM: 0 }

/** Drive a plan from the start to the finish. Null if it never gets there. */
export function drivePlan(corner: Corner, plan: Plan, widestM = 30): (Drive & { timeS: number }) | null {
    const car = createCar()
    placeCar(car, corner)
    const recorder = new Recorder(corner)
    recorder.note(car)
    for (let i = 0; i < MOST_STEPS; i++) {
        const hold = plan.speed === undefined ? 0 : (plan.speed[Math.floor(car.s)] ?? 0)
        const more = hold > 0 ? Math.max(-0.6, Math.min(0.6, (hold - car.speed) * 0.2)) : 0
        const pedal = Math.max(-0.9, Math.min(1, readAt(plan.pedal, car.s) + more))
        stepCar(car, corner, steerAlong(car, corner, plan.n), more === 0 ? readAt(plan.pedal, car.s) : pedal)
        if (recorder.note(car)) {
            return recorder.drive
        }
        if (Math.abs(car.n) > widestM) {
            break
        }
    }
    reach.lastM = car.s
    return null
}
