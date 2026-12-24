import type { Better } from './better.ts'
import { HALF_ROAD_M } from './corner.ts'
import type { Corner } from './corner.ts'
/**
 * The coach: one sentence about the one thing that costs the most.
 *
 * It does not guess from the shape of a line. It takes the drive just made, puts one piece of the better driver into it
 * (the braking, the letting go, the gas, or the line), drives the result again through the same physics, and looks at
 * the clock. The piece that wins the most time is the one it talks about, and the time is the time that was won.
 */
import { drivePlan, isOff } from './driver.ts'
import type { Drive, Plan } from './driver.ts'

export type HintKind = 'brake' | 'release' | 'gas' | 'line' | 'thumb' | 'none'

export interface Hint {
    readonly kind: HintKind
    readonly text: string
    /** Seconds the change is worth when the same drive is repeated with it; 0 when it only keeps the car on the road. */
    readonly worthS: number
    /** Where on the road it happens, for the camera and for the mark painted on the next try. */
    readonly atM: number
    readonly swaps: number
}

/** Below this nobody can act on a hint. */
const WORTH_SAYING_S = 0.025

interface Phases {
    readonly brakeAt: number
    readonly deepest: number
    readonly releaseFrom: number
    readonly releaseTo: number
    readonly slowestAt: number
    readonly gasAt: number
}

/** Where the pedals change, read from a drive: the first real braking to the slowest point and the gas after it. */
export function phasesOf(drive: Drive, corner: Corner): Phases {
    const { pedal, speed } = drive
    const end = corner.spec.turnOutM
    let slowestAt = 0
    for (let s = 1; s <= Math.min(end + 20, speed.length - 1); s++) {
        if ((speed[s] ?? 0) < (speed[slowestAt] ?? 0)) {
            slowestAt = s
        }
    }
    let brakeAt = -1
    let deepest = 0
    let releaseFrom = slowestAt
    let releaseTo = slowestAt
    for (let s = 4; s <= slowestAt; s++) {
        const p = pedal[s] ?? 0
        if (p < -0.12) {
            brakeAt = brakeAt < 0 ? s : brakeAt
            deepest = Math.min(deepest, p)
            releaseTo = s
        }
        if (p < Math.min(-0.12, deepest * 0.75)) {
            releaseFrom = s
        }
    }
    let gasAt = slowestAt
    while (gasAt < pedal.length - 1 && (pedal[gasAt] ?? 0) < 0.15) {
        gasAt += 1
    }
    return { brakeAt, deepest, releaseFrom, releaseTo, slowestAt, gasAt }
}

function mix(corner: Corner, mine: Float32Array, better: Float32Array, fromM: number, toM: number): Float32Array {
    const out = Float32Array.from(mine)
    for (let s = Math.max(0, Math.floor(fromM)); s <= Math.min(corner.lengthM, toM); s++) {
        out[s] = better[s] ?? 0
    }
    return out
}

function meters(value: number): string {
    return `${Math.max(1, Math.round(Math.abs(value)))} m`
}

/** The kilometers per hour between two speeds in m/s. */
function kmh(value: number): string {
    return `${Math.max(1, Math.round(Math.abs(value) * 3.6))} km/h`
}

type Said = readonly [text: string, atM: number]

function sayBrake(mine: Phases, better: Phases, locked: number): Said {
    if (mine.brakeAt < 0) {
        return ['You never really brake here', better.brakeAt]
    }
    if (better.brakeAt < 0) {
        return ['You brake. A lift is enough here', mine.brakeAt]
    }
    const late = mine.brakeAt - better.brakeAt
    if (late < -3) {
        return [`You brake ${meters(late)} too early`, better.brakeAt]
    }
    if (late > 3) {
        return [`You brake ${meters(late)} too late`, better.brakeAt]
    }
    return mine.deepest > better.deepest + 0.08
        ? ['You brake too gently', better.brakeAt]
        : [
              locked > 1.3 ? 'You press so hard that the wheels lock' : 'You slow down more than you need to',
              better.brakeAt,
          ]
}

function sayRelease(mine: Phases, better: Phases, atMine: number, atBetter: number): Said {
    const takesMine = mine.releaseTo - mine.releaseFrom
    const takesBetter = better.releaseTo - better.releaseFrom
    if (mine.brakeAt >= 0 && takesMine < takesBetter * 0.45 && mine.releaseTo < better.releaseTo + 4) {
        return ['You let the brake go all at once. Let it fade as you turn', better.releaseFrom]
    }
    if (mine.releaseTo < better.releaseTo - 4) {
        return [`You are off the brake ${meters(better.releaseTo - mine.releaseTo)} too soon`, better.releaseFrom]
    }
    if (atMine < atBetter - 0.6) {
        return [`You are ${kmh(atBetter - atMine)} too slow in the middle`, better.slowestAt]
    }
    if (atMine > atBetter + 0.6) {
        return [`You are ${kmh(atMine - atBetter)} too fast in the middle`, better.releaseFrom]
    }
    return [`You hold the brake ${meters(mine.releaseTo - better.releaseTo)} too long`, better.releaseTo]
}

function sayGas(mine: Phases, better: Phases, spinning: boolean): Said {
    const late = mine.gasAt - better.gasAt
    if (late < -3) {
        return ['You are on the gas before the car points out', better.gasAt]
    }
    if (spinning) {
        return ['Too much gas at once: the rear tires slide', better.gasAt]
    }
    return late > 3
        ? [`You wait ${meters(late)} too long with the gas`, better.gasAt]
        : ['You could give more gas on the way out', better.gasAt]
}

function sayLine(mine: Drive, better: Drive, corner: Corner): Said {
    const { turnInM, turnOutM } = corner.spec
    let at = turnInM
    let most = 0
    for (let s = turnInM - 25; s < turnOutM + 30; s++) {
        const apart = Math.abs((mine.n[s] ?? 0) - (better.n[s] ?? 0))
        if (apart > most) {
            most = apart
            at = s
        }
    }
    const inside = Math.sign(corner.bend[Math.min(turnOutM - 2, Math.max(turnInM + 6, at))] ?? 1)
    const tooFarIn = ((mine.n[at] ?? 0) - (better.n[at] ?? 0)) * inside > 0
    if (at < turnInM + (turnOutM - turnInM) * 0.33) {
        return tooFarIn
            ? [`You turn in too early: stay ${meters(most)} further out`, at]
            : [`You turn in too late: be ${meters(most)} further in`, at]
    }
    if (at > turnOutM - (turnOutM - turnInM) * 0.2) {
        return tooFarIn
            ? [`You leave ${meters(most)} of road unused on the way out`, at]
            : [`You run ${meters(most)} too wide on the way out`, at]
    }
    return tooFarIn
        ? [`You are on the inside ${meters(most)} too soon`, at]
        : [`You miss the inside by ${meters(most)}`, at]
}

/** Off the road, a tenth means nothing: say what took the car there. Undefined where the usual sentence says it. */
function sayOff(kind: HintKind, mine: Drive, better: Drive, a: Phases, b: Phases, corner: Corner): Said | undefined {
    const left = Math.max(12, Math.round(leftAt(mine)))
    if (kind === 'gas') {
        let slidM = 0
        for (let m = Math.max(0, left - 45); m < left; m++) {
            slidM += (mine.push[m] ?? 0) > 1.35 && (mine.pedal[m] ?? 0) > 0.3 ? 1 : 0
        }
        return slidM > 12
            ? ['Too much gas too soon: the tail came round', b.gasAt]
            : ['Full gas while you still turn: the car runs wide. Give half', b.gasAt]
    }
    const [toCorner, toEdge] = [corner.spec.turnInM, left - 12]
    const entered = (mine.speed[toCorner] ?? 0) - (better.speed[toCorner] ?? 0)
    const over = (mine.speed[toEdge] ?? 0) - (better.speed[toEdge] ?? 0)
    if (kind === 'brake' || (kind !== 'line' && entered > 1.5)) {
        return entered > 1.5
            ? [`You came in ${kmh(entered)} too fast. Brake ${a.brakeAt > b.brakeAt ? 'earlier' : 'harder'}`, b.brakeAt]
            : ['Slow down more before you turn in', b.brakeAt]
    }
    if (kind === 'none') {
        return over > 1
            ? [`You were ${kmh(over)} too fast to stay on the road`, Math.max(0, b.brakeAt)]
            : ['Here the road ended before your turn did. Turn in sooner', toCorner]
    }
    return undefined
}

/** A drive that left the road, up to where it did: what came after was not a choice anyone made. */
function untilOff(corner: Corner, made: Drive, better: Drive): Drive {
    const from = Math.round(leftAt(made))
    const n = Float32Array.from(made.n)
    for (let s = from; s <= corner.lengthM; s++) {
        const back = Math.min(1, (s - from) / 40)
        const edge = Math.sign(made.n[from] ?? 0) * (HALF_ROAD_M - 0.8)
        n[s] = edge + ((better.n[s] ?? 0) - edge) * back
    }
    return { ...made, n, pedal: mix(corner, made.pedal, better.pedal, from + 20, corner.lengthM) }
}

/** The better driver's speeds, less where another line bends more sharply: nobody can carry them there. */
function lineSpeed(corner: Corner, line: Float32Array, better: Drive): Float32Array {
    const bendOf = (n: Float32Array, s: number): number => {
        const road = corner.bend[s] ?? 0
        const wander = ((n[s - 6] ?? 0) - 2 * (n[s] ?? 0) + (n[s + 6] ?? 0)) / 36
        return Math.abs(road / Math.max(0.4, 1 - (n[s] ?? 0) * road) + wander)
    }
    const out = Float32Array.from(better.speed)
    for (let s = 6; s < out.length - 6; s++) {
        if ((better.used[s] ?? 0) > 0.85) {
            const [a, b] = [bendOf(better.n, s), bendOf(line, s)]
            out[s] = (out[s] ?? 0) * Math.max(0.6, Math.min(1, Math.sqrt(Math.max(a, 0.002) / Math.max(b, 0.002))))
        }
    }
    for (let s = out.length - 2; s >= 0; s--) {
        out[s] = Math.min(out[s] ?? 0, Math.sqrt((out[s + 1] ?? 0) ** 2 + 21))
    }
    return out
}

function leftAt(drive: Drive): number {
    const at = drive.n.findIndex((n) => Math.abs(n) > HALF_ROAD_M - 0.8)
    return at === -1 ? drive.widestAt : at
}

/**
 * Compare a drive with the better one. A generator, so that a phone can do one "what if" a frame: each step costs a few
 * milliseconds. The last value is the hint.
 */
export function* coach(corner: Corner, made: Drive, better: Better): Generator<undefined, Hint> {
    const wasOff = isOff(made)
    const mine = wasOff ? untilOff(corner, made, better) : made
    const plain: Plan = { n: mine.n, pedal: mine.pedal }
    const a = phasesOf(mine, corner)
    const b = phasesOf(better, corner)
    // Braking ends where the better driver starts to let go; from there to the slowest point is the letting go.
    const turn = b.brakeAt < 0 ? corner.spec.turnInM : b.releaseFrom
    const middle = Math.max(turn + 6, b.slowestAt + 4)
    const end = corner.lengthM
    const nothing = new Float32Array(end + 1)
    const held = (fromM: number, toM: number): Float32Array => mix(corner, nothing, better.speed, fromM, toM)
    const slowed = (fromM: number, toM: number): Float32Array => mix(corner, better.speed, mine.speed, fromM, toM)
    const best = better.plan
    const swaps: readonly (readonly [HintKind, Plan])[] = [
        ['brake', { n: mine.n, pedal: mix(corner, mine.pedal, best.pedal, 0, turn), speed: held(0, turn) }],
        ['release', { n: mine.n, pedal: mix(corner, mine.pedal, best.pedal, turn, middle), speed: held(turn, middle) }],
        ['gas', { n: mine.n, pedal: mix(corner, mine.pedal, best.pedal, middle, end) }],
        ['line', { n: best.n, pedal: mine.pedal }],
    ]
    // The same question from the other side: what would this habit cost the better driver?
    const habits: readonly (readonly [HintKind, Plan])[] = [
        ['brake', { n: best.n, pedal: mix(corner, best.pedal, mine.pedal, 0, turn), speed: held(turn, end) }],
        ['release', { n: best.n, pedal: best.pedal, speed: slowed(turn, middle) }],
        ['gas', { n: best.n, pedal: mix(corner, best.pedal, mine.pedal, middle, end) }],
        ['line', { n: mine.n, pedal: best.pedal, speed: lineSpeed(corner, mine.n, better) }],
    ]
    // A car that left the road gets two more questions: half the gas, and brakes sooner.
    const meant = mix(corner, mine.n, better.n, Math.min(middle, Math.round(leftAt(mine)) - 30), end)
    const rescues: readonly (readonly [HintKind, Plan])[] = [
        [
            'gas',
            {
                n: meant,
                pedal: mine.pedal.map((p, s) => (s >= a.slowestAt && s < mine.widestAt ? Math.min(p, 0.4) : p)),
            },
        ],
        ['brake', { n: mine.n, pedal: mine.pedal.map((p, s) => (s < a.slowestAt ? (mine.pedal[s + 14] ?? p) : p)) }],
    ]
    let again = drivePlan(corner, plain)
    yield
    // The question is only fair if the drive as it was can be driven again. Near the limit it needs its speeds held too.
    const strays = (drive: Drive | null): boolean => drive === null || Math.abs(drive.timeS - mine.timeS) > 0.25
    if (!wasOff && strays(again)) {
        again = drivePlan(corner, { ...plain, speed: mine.speed })
        yield
    }
    const fair = wasOff || !strays(again)
    // The follower never asks for more slip than the tires can use, so what it wins on the same line is the thumb's.
    let pushedM = 0
    for (let s = turn; s < corner.spec.turnOutM; s++) {
        pushedM += (mine.push[s] ?? 0) > 1.3 && (mine.pedal[s] ?? 0) < 0.3 && (mine.pedal[s] ?? 0) > -0.5 ? 1 : 0
    }
    const thumb = !fair || again === null || isOff(again) || pushedM < 12 ? 0 : mine.timeS - again.timeS
    const base = again?.timeS ?? mine.timeS
    let kind: HintKind = 'none'
    let worthS = WORTH_SAYING_S
    let leastWide = again?.widestM ?? 30
    for (const [name, plan] of wasOff ? [...swaps, ...rescues] : swaps) {
        const drive = fair ? drivePlan(corner, plan) : null
        yield
        if (drive === null) {
            continue
        }
        if (wasOff) {
            // First stay on the road: the change that keeps the car furthest from the edge.
            if (drive.widestM < leastWide - 0.05) {
                leastWide = drive.widestM
                kind = name
            }
        } else if (!isOff(drive) && base - drive.timeS > worthS) {
            worthS = base - drive.timeS
            kind = name
        }
    }
    const gapS = mine.timeS - better.timeS
    if (!wasOff && gapS > 0.1 && worthS < gapS * 0.3) {
        // No single piece mends this drive, because its faults lean on each other. Name the dearest habit instead.
        for (const [name, plan] of habits) {
            const drive = drivePlan(corner, plan)
            yield
            const costS = drive === null || isOff(drive) ? gapS * 0.6 : Math.min(gapS, drive.timeS - better.timeS)
            if (costS > worthS) {
                worthS = costS
                kind = name
            }
        }
    }
    if (!wasOff && thumb > worthS) {
        worthS = thumb
        kind = 'thumb'
    }
    const say = (): Said => {
        switch (kind) {
            case 'brake': {
                let locked = 0
                for (let m = Math.max(0, a.brakeAt); m < turn; m++) {
                    locked = Math.max(locked, mine.push[m] ?? 0)
                }
                return sayBrake(a, b, locked)
            }
            case 'release': {
                return sayRelease(a, b, mine.speed[b.slowestAt] ?? 0, better.speed[b.slowestAt] ?? 0)
            }
            case 'gas': {
                let spinning = false
                for (let m = a.slowestAt; m < end; m++) {
                    spinning ||= (mine.push[m] ?? 0) > 1.35 && (mine.pedal[m] ?? 0) > 0.3
                }
                return sayGas(a, b, spinning)
            }
            case 'line': {
                return sayLine(mine, better, corner)
            }
            case 'thumb': {
                let at = corner.spec.turnInM
                for (let m = at; m < corner.spec.turnOutM; m++) {
                    at = (mine.push[m] ?? 0) > (mine.push[at] ?? 0) ? m : at
                }
                return ['You ask the front tires for more than they have: less thumb turns tighter', at]
            }
            case 'none': {
                return ['Nothing left to say. That was the corner', b.slowestAt]
            }
        }
    }
    if (wasOff) {
        const [text, atM] = sayOff(kind, mine, better, a, b, corner) ?? say()
        return { kind, text, worthS: 0, atM, swaps: swaps.length + rescues.length }
    }
    const [text, atM] = say()
    return { kind, text, worthS: kind === 'none' ? 0 : Math.min(worthS, gapS), atM, swaps: swaps.length }
}

/** All of it at once, for tests and the bot. */
export function coachNow(corner: Corner, mine: Drive, better: Better): Hint {
    const steps = coach(corner, mine, better)
    for (;;) {
        const step = steps.next()
        if (step.done === true) {
            return step.value
        }
    }
}
