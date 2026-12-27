/**
 * A phone in two hands, invented: it says what `deviceorientation` would say, a tenth of a degree at a time and sixty
 * times a second, while somebody rides by leaning it. The hands are late, they shake, and they sit, lie or stand.
 */
import { stepLeaning } from '../src/core/lean.ts'
import { STEP_S, createRider, dropFirst, dropIn, stepRider } from '../src/core/rider.ts'
import type { Hands, Rider } from '../src/core/rider.ts'
import { steerToward } from '../src/core/steady.ts'
import { FEELS, Tilt } from '../src/core/tilt.ts'
import type { Feel, Reading } from '../src/core/tilt.ts'
import { DROPS } from '../src/core/wave.ts'
import type { Ride } from './bot.ts'

const DEG = Math.PI / 180

/** Three rows of a turn: they take the screen, as it is read, to the room. */
type Rows = readonly (readonly [number, number, number])[]

const times = (a: Rows, b: Rows): Rows =>
    a.map((row) => {
        const cell = (k: 0 | 1 | 2): number => row.reduce((sum, value, i) => sum + value * (b[i]?.[k] ?? 0), 0)
        return [cell(0), cell(1), cell(2)] as const
    })
const aroundX = (deg: number): Rows => {
    const [c, s] = [Math.cos(deg * DEG), Math.sin(deg * DEG)]
    return [
        [1, 0, 0],
        [0, c, -s],
        [0, s, c],
    ]
}
const aroundY = (deg: number): Rows => {
    const [c, s] = [Math.cos(deg * DEG), Math.sin(deg * DEG)]
    return [
        [c, 0, s],
        [0, 1, 0],
        [-s, 0, c],
    ]
}
const aroundZ = (deg: number): Rows => {
    const [c, s] = [Math.cos(deg * DEG), Math.sin(deg * DEG)]
    return [
        [c, -s, 0],
        [s, c, 0],
        [0, 0, 1],
    ]
}

/** How somebody holds a phone when nothing is leaned yet. */
export interface Hold {
    /** 0 flat on a table, 90 upright, and past that the screen looks down: 160 is held over somebody on their back. */
    readonly pitch: number
    /** Lying on one side: how far the whole phone is turned with its reader. */
    readonly side?: number
    /** What `screen.orientation.angle` says. */
    readonly screen?: number
    /** Which way the person faces. */
    readonly faces?: number
}

export const HOLDS: Readonly<Record<string, Hold>> = {
    'sitting, sideways': { pitch: 50, screen: 90 },
    'sideways the other way': { pitch: 50, screen: 270, faces: 200 },
    'tall, in front of the face': { pitch: 75 },
    'flat on a table': { pitch: 0, screen: 90 },
    'on the back, phone above': { pitch: 160, screen: 90, faces: 340 },
    'on one side': { pitch: 90, side: 88, screen: 90 },
}

/** Degrees off the middle: `wheel` to the right, the right `edge` down, the top edge toward the reader, the chair. */
export interface Move {
    readonly wheel?: number
    readonly edge?: number
    readonly top?: number
    readonly chair?: number
}

const tenth = (deg: number): number => Math.round(deg * 10) / 10

/** What the phone says when it is held like this and moved by that much. */
export function readingOf(hold: Hold, { wheel = 0, edge = 0, top = 0, chair = 0 }: Move): Reading {
    const { pitch, side = 0, screen = 0, faces = 0 } = hold
    const read = times(times(aroundZ(faces - chair), aroundX(pitch)), aroundZ(-side))
    const moved = times(times(times(read, aroundZ(-wheel)), aroundY(edge)), aroundX(top))
    const m = times(moved, aroundZ(screen))
    const at = (row: number, column: 0 | 1 | 2): number => m[row]?.[column] ?? 0
    // Out of the turn come the three angles of the standard: alpha around z, then beta around x, then gamma around y,
    // which stays between -90 and 90. That is why beta goes all the way around.
    const flip = at(2, 2) < 0 ? -1 : 1
    const beta = Math.atan2(at(2, 1), Math.hypot(at(2, 0), at(2, 2)) * flip) / DEG
    const gamma = Math.atan2(-at(2, 0) * flip, at(2, 2) * flip) / DEG
    const alpha = Math.atan2(-at(0, 1) * flip, at(1, 1) * flip) / DEG
    return { alpha: tenth((alpha + 360) % 360), beta: tenth(beta), gamma: tenth(gamma), screen }
}

export interface Hand {
    /** Seconds from seeing to moving. */
    readonly lateS: number
    /** Degrees of wobble, on top of a small tremble, and how strongly the hand answers what it sees. */
    readonly wobble: number
    readonly quick: number
    /** Lets the phone sink back to the middle for half a second, every few seconds. */
    readonly forgets?: boolean
    /** Where on the wall it wants to be: 0 the foot, 1 the lip. */
    readonly wants: (rider: Rider) => number
}

const middling = (): number => 0.6
const carving = (rider: Rider): number => (Math.sin(rider.x / 60) > 0 ? 0.8 : 0.35)
export const STEADY: Hand = { lateS: 0.22, wobble: 0.6, quick: 2, wants: middling }
export const CARVER: Hand = { lateS: 0.22, wobble: 0.6, quick: 2.2, wants: carving }
export const CLUMSY: Hand = { lateS: 0.42, wobble: 5, quick: 2.6, forgets: true, wants: middling }

const isAway = (hand: Hand, i: number, person: number): boolean =>
    hand.forgets === true && (i + person * 131) % 620 < 60

/** What the eyes tell the hand: how far to lean, from -1 to 1. They see the board on the wall, and not the numbers. */
export function sees(rider: Rider, hand: Hand): number {
    if (rider.contact < 0.3) {
        return 0.1
    }
    const climb = rider.vy / Math.max(10, Math.hypot(rider.vx, rider.vy, rider.vz))
    return Math.max(-0.9, Math.min(0.75, (hand.wants(rider) - rider.up) * hand.quick - climb * 0.5 + 0.12))
}

const drift = (t: number, person: number): number =>
    (Math.sin(t * 2.3 + person * 1.7) + Math.sin(t * 0.9 + person * 2.9)) * 0.5

const lateOf = (hand: Hand, person: number): number => Math.round((hand.lateS + (person % 5) * 0.015) / STEP_S)

/** Ride until home, or until it is plain that these hands never get there. */
function until(step: (rider: Rider, i: number) => void): Ride {
    const rider = createRider()
    dropFirst(rider)
    const falls: string[] = []
    for (let i = 0; i < 240 * 120 && rider.state !== 'home' && falls.length < 12; i++) {
        step(rider, i)
        if (rider.state === 'swallowed' || rider.state === 'lost') {
            falls.push(`${rider.state} at ${Math.round(rider.x)}`)
            dropIn(rider, DROPS.findLast((x) => x <= rider.x) ?? 0)
        }
    }
    return { timeS: rider.timeS, falls, home: rider.state === 'home' }
}

/** One ride with nothing but the phone's own readings between the hand and the board. A number is a hand that never
 * moves: that many degrees to the right, from the first second on. */
export function rideByTilt(hand: Hand | number, hold: Hold, person = 0, feel: Feel = 'normal'): Ride {
    const tilt = new Tilt()
    tilt.feel = feel
    const seen: number[] = []
    const isOnBack = hold.pitch > 90
    // The flatter the phone, the more people push an edge down rather than turn a wheel.
    const edge = isOnBack ? 0 : Math.cos(hold.pitch * DEG) ** 2
    let wrist = 0
    return until((rider, i) => {
        const t = i * STEP_S
        if (typeof hand === 'number') {
            wrist = t < 1 ? 0 : hand
        } else {
            seen.push(isAway(hand, i, person) ? 0 : sees(rider, hand) * FEELS[feel])
            // A wrist takes about a tenth of a second to get there.
            wrist += ((seen[i - lateOf(hand, person)] ?? 0) - wrist) * 0.08
        }
        if (i % 2 === 0) {
            const wobble = typeof hand === 'number' ? 0 : hand.wobble
            const by = wrist + Math.sin(t * 58 + person) * 0.25 + drift(t, person) * wobble
            const reading = readingOf(hold, {
                wheel: by * (1 - edge),
                edge: by * edge,
                top: Math.sin(t * 0.7 + person) * 4,
                // Somebody sitting turns with the chair or the bus. In bed only the phone's own gyro wanders.
                chair: t * (isOnBack ? 0.03 : 0.4),
            })
            tilt.read(reading.alpha, reading.beta, reading.gamma, reading.screen)
            if (i === 0) {
                tilt.setMiddle(0.5)
            }
            tilt.step(2 * STEP_S)
        }
        stepLeaning(rider, tilt.lean)
    })
}

/** The same late and wobbling hands with a mouse and the key held down, to have something to compare with. */
export function rideByMouse(hand: Hand, person = 0): Ride {
    const eyes: Hands = { side: 0, ahead: 0, yaw: 0 }
    const hands: Hands = { side: 0, ahead: 0, yaw: 0 }
    const seen: number[] = []
    let wrist = 0
    return until((rider, i) => {
        steerToward(rider, eyes, hand.wants(rider), hand.quick * 0.5)
        seen.push(eyes.yaw)
        wrist += ((seen[i - lateOf(hand, person)] ?? 0) - wrist) * 0.08
        hands.yaw = wrist + (drift(i * STEP_S, person) * hand.wobble) / FEELS.normal / 2
        hands.side = isAway(hand, i, person) ? 0 : 1
        stepRider(rider, hands)
    })
}
