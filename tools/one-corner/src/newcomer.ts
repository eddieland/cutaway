/**
 * Somebody who has never played, made of numbers: a thumb that shakes, eyes and hands that are a third of a second
 * late, no idea of the better driver's line or speeds. It drives in the middle of the road and brakes for what it
 * sees; after leaving the road it is more careful. Everything it does goes through pixels of thumb, so that two ways of
 * reading a thumb can be compared.
 *
 *   node tools/one-corner/src/newcomer.ts [corner]     share of tries that stay on the road, and the steadiness test
 */
import { createCar, driftFromRoad, placeCar, stepCar, thumbForPull } from '../../../apps/lab/src/one-corner/car.ts'
import type { Car } from '../../../apps/lab/src/one-corner/car.ts'
import {
    SHORT_PEDAL_PX,
    longPedal,
    longPedalHeight,
    steerCurve,
    steerWay,
} from '../../../apps/lab/src/one-corner/controls.ts'
import { HALF_ROAD_M, gripAt, layCorner, placeOnRoad, readAt } from '../../../apps/lab/src/one-corner/corner.ts'
import type { Corner } from '../../../apps/lab/src/one-corner/corner.ts'
import { CORNERS } from '../../../apps/lab/src/one-corner/corners.ts'
import { Help } from '../../../apps/lab/src/one-corner/help.ts'
import { createRng } from '../../../packages/core/src/rng.ts'
import type { Rng } from '../../../packages/core/src/rng.ts'

/** A phone held upright, in CSS pixels: the long pedal's length there, and where a left thumb lands. */
const LONG_PX = 330
const LANDS_PX = 100

export interface Controls {
    readonly name: string
    readonly steer: (px: number) => number
    readonly pedal: (px: number) => number
    readonly steerPx: (value: number) => number
    readonly pedalPx: (value: number) => number
    readonly helps: boolean
}

/** Find the pixels for a value by halving: good enough for any rising curve. */
function inverse(curve: (px: number) => number, from: number, to: number): (value: number) => number {
    return (value) => {
        let [low, high] = [from, to]
        for (let i = 0; i < 14; i++) {
            const middle = (low + high) / 2
            if (curve(middle) < value) {
                low = middle
            } else {
                high = middle
            }
        }
        return (low + high) / 2
    }
}

const clamp = (value: number): number => Math.max(-1, Math.min(1, value))

const oldSteer = (px: number): number => clamp(px / 74) * (0.55 + 0.45 * Math.abs(clamp(px / 74)))
const newSteer = (px: number): number => steerCurve(clamp(px / steerWay(LANDS_PX)))
const shortPedal = (px: number): number => clamp(px / SHORT_PEDAL_PX)

const SHORT = { pedal: shortPedal, pedalPx: (value: number): number => value * SHORT_PEDAL_PX }
const LONG = {
    pedal: (px: number): number => longPedal(px / LONG_PX),
    pedalPx: (value: number): number => longPedalHeight(value) * LONG_PX,
}
const OLD_WHEEL = { steer: oldSteer, steerPx: inverse(oldSteer, -74, 74) }
const NEW_WHEEL = { steer: newSteer, steerPx: inverse(newSteer, -112, 112) }

export const BEFORE: Controls = { name: 'before', ...OLD_WHEEL, ...SHORT, helps: false }
export const AFTER: Controls = { name: 'new controls', ...NEW_WHEEL, ...LONG, helps: false }
export const HELPED: Controls = { ...AFTER, name: 'new controls + help', helps: true }
const OLD_HELPED: Controls = { ...BEFORE, name: 'old controls + help', helps: true }

/** A thumb: it travels to where it is sent, misses a little, wanders and trembles. */
class Thumb {
    px: number
    private readonly rng: Rng
    private goal: number
    private missed = 0
    private wander = 0
    private readonly phase: number

    constructor(px: number, rng: Rng) {
        this.px = px
        this.goal = px
        this.rng = rng
        this.phase = rng.next() * 6
    }

    /** The further it is sent, the more it misses. */
    send(px: number): void {
        const far = Math.abs(px - this.goal)
        if (far > 3) {
            this.missed = (this.rng.next() + this.rng.next() - 1) * (7 + far * 0.25)
        }
        this.goal = px
    }

    /** Where it stands on the glass now. */
    move(dtS: number, timeS: number): number {
        this.wander += (this.rng.next() - 0.5) * 60 * Math.sqrt(dtS) - this.wander * 2.2 * dtS
        const way = this.goal + this.missed - this.px
        this.px += Math.max(-650 * dtS, Math.min(650 * dtS, way * 14 * dtS))
        return this.px + this.wander * 0.35 + Math.sin(timeS * 2 * Math.PI * 8.5 + this.phase) * 1.6
    }
}

/** The speed that looks right to someone who sees the road and believes in the tires a little too much or little. */
function feltSpeeds(corner: Corner, trust: number): Float32Array {
    const speed = new Float32Array(corner.lengthM + 60).fill(75)
    for (let s = 0; s < speed.length; s++) {
        const bend = Math.abs(readAt(corner.bend, s))
        speed[s] = Math.min(75, Math.sqrt((9.6 * gripAt(corner, s, 0) * trust) / Math.max(1e-4, bend)))
    }
    for (let s = speed.length - 2; s >= 0; s--) {
        const stop = 7.5 * gripAt(corner, s, 0) * Math.min(1, trust)
        speed[s] = Math.min(speed[s] ?? 0, Math.sqrt((speed[s + 1] ?? 0) ** 2 + 2 * stop))
    }
    return speed
}

/**
 * Eyes on a point up the road, and a thumb that bends the path toward it: how people steer, and why being late does
 * not throw them off a straight road. They also know roughly where the car will be when the thumb has answered.
 */
function steerByEye(car: Car, corner: Corner): number {
    const turned = car.heading + car.yawRate * LATE_S
    const middle = car.heading + (car.yawRate * LATE_S) / 2
    const x = car.x + Math.cos(middle) * car.speed * LATE_S
    const y = car.y + Math.sin(middle) * car.speed * LATE_S
    const farM = 6 + car.speed * 0.75
    const point = placeOnRoad(corner, Math.min(corner.lengthM, car.s + car.speed * LATE_S + farM), 0)
    const angle = Math.atan2(point.y - y, point.x - x) - turned
    const bend = (2 * Math.sin(angle)) / Math.max(4, Math.hypot(point.x - x, point.y - y))
    // And everyone sees the edge of the road coming.
    const soon = car.n + car.speed * Math.sin(driftFromRoad(car, corner)) * 0.7
    const near = Math.sign(soon) * Math.max(0, Math.abs(soon) - 2)
    return thumbForPull(car, corner, car.speed * car.speed * bend - near * 2.2)
}

const LATE_S = 0.35
const LATE_STEPS = 84
const THINK_STEPS = 36

/** One try. Returns its time, or null if the car left the road. */
export function firstDrive(
    corner: Corner,
    controls: Controls,
    trust: number,
    rng: Rng,
    note?: (car: Car, steer: number, pedal: number) => void,
): number | null {
    const car = createCar()
    placeCar(car, corner)
    const speeds = feltSpeeds(corner, trust)
    const seen: Car[] = Array.from({ length: LATE_STEPS }, () => ({ ...car }))
    const left = new Thumb(0, rng)
    const right = new Thumb(controls.pedalPx(1), rng)
    const help = new Help(corner)
    for (let i = 0; i < 26 * 240; i++) {
        // What the eyes know is a third of a second old.
        const old = seen[i % LATE_STEPS] ?? car
        if (i % THINK_STEPS === 0) {
            left.send(controls.steerPx(clamp(steerByEye(old, corner))))
            // People do look ahead: at the speed they will need when their thumb has answered.
            const there = old.s + old.speed * 0.45
            const [now, soon] = [readAt(speeds, there), readAt(speeds, there + 5)]
            const pull = (soon * soon - now * now) / 10 + (now - old.speed) * 1.6
            const wanted = pull < -0.8 ? Math.max(-0.85, pull / 11) : pull < 0.4 ? 0.12 : Math.min(1, pull / 5)
            right.send(controls.pedalPx(old.pushRear > 1.5 ? Math.min(0, wanted) : wanted))
        }
        Object.assign(old, car)
        const t = i / 240
        let pedal = controls.pedal(right.move(1 / 240, t))
        if (controls.helps) {
            pedal = help.ease(car, corner, pedal)
        }
        const steer = controls.steer(left.move(1 / 240, t))
        stepCar(car, corner, steer, pedal)
        note?.(car, steer, pedal)
        if (Math.abs(car.n) > HALF_ROAD_M) {
            return null
        }
        if (car.s >= corner.lengthM) {
            return car.timeS
        }
    }
    return null
}

export interface Share {
    /** Of all tries, and of people who got round within three. */
    readonly onRoad: number
    readonly withinThree: number
}

export function shareOnRoad(corner: Corner, controls: Controls, people: number): Share {
    let stayed = 0
    let made = 0
    for (let person = 0; person < people; person++) {
        const rng = createRng(100 + person).fork(corner.spec.id)
        let trust = rng.range(0.9, 2)
        let once = false
        for (let i = 0; i < 3; i++) {
            const time = firstDrive(corner, controls, trust, rng)
            stayed += time === null ? 0 : 1
            once ||= time !== null
            trust *= time === null ? 0.82 : 1.03
        }
        made += once ? 1 : 0
    }
    return { onRoad: stayed / people / 3, withinThree: made / people }
}

/** Hold a value for ten seconds. Returns how far from it the car's control strays, as a standard deviation. */
export function unsteady(read: (px: number) => number, px: number): number {
    let sum = 0
    let count = 0
    for (let person = 0; person < 40; person++) {
        const thumb = new Thumb(px, createRng(person + 1))
        for (let i = 0; i < 2400; i++) {
            sum += (read(thumb.move(1 / 240, i / 240)) - read(px)) ** 2
            count += 1
        }
    }
    return Math.sqrt(sum / count)
}

const percent = (part: number): string => `${(part * 100).toFixed(0)} %`.padStart(6)

if (process.argv[1]?.endsWith('newcomer.ts') === true) {
    for (const [name, value] of [
        ['straight on', 0],
        ['a gentle bend', 0.25],
        ['a hard bend', 0.6],
    ] as const) {
        const [a, b] = [BEFORE, AFTER].map((c) => unsteady(c.steer, c.steerPx(value)))
        console.log(
            `steering, ${name}: strays ${((a ?? 0) * 100).toFixed(1)} before, ${((b ?? 0) * 100).toFixed(1)} now`,
        )
    }
    for (const value of [0.5, -0.5]) {
        const [a, b] = [BEFORE, AFTER].map((c) => unsteady(c.pedal, c.pedalPx(value)))
        console.log(
            `pedal at ${value}: strays ${((a ?? 0) * 100).toFixed(1)} before, ${((b ?? 0) * 100).toFixed(1)} now`,
        )
    }
    const all = [BEFORE, OLD_HELPED, AFTER, HELPED]
    console.log(
        `\n${''.padEnd(16)}${all.map((c) => c.name.padStart(22)).join('')}   (tries on the road | round within three)`,
    )
    for (const spec of CORNERS.filter((one) => process.argv[2] === undefined || one.id === process.argv[2])) {
        const corner = layCorner(spec)
        const cells = all.map((controls) => {
            const share = shareOnRoad(corner, controls, 60)
            return `${percent(share.onRoad)} |${percent(share.withinThree)}`.padStart(22)
        })
        console.log(spec.name.padEnd(16) + cells.join(''))
    }
}
