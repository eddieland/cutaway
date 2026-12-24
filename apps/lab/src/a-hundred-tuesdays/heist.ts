/** One plan, run by a hundred crews who each get the timing wrong in their own way. No screen here. */
import { createRng } from '@cutaway/core'

import { canSee, crosses, isInside, wayBetween } from './floor.ts'
import type { Spot } from './floor.ts'
import { ALARM_S, DOOR, GUARDS, LOCK_S, SAFES, SIGHT_HALF_RAD, SIGHT_M, TOUCH_M, VAN, WALK_MPS } from './level.ts'
import type { Guard } from './level.ts'

export const CREWS = 100
export const TICK_S = 0.1
/** Points along a route are this far apart. */
export const POINT_M = 0.25
const REACH_M = 1.05
const SEED = 2
/** Past this the last crews are home or caught. */
const END_S = 90

export interface RoutePoint {
    x: number
    y: number
    waitS: number
}

export interface CrewKind {
    readonly id: 'clumsy' | 'steady' | 'pro'
    readonly name: string
    /** The share of the take the crew keeps. */
    readonly cut: number
    /** Standard deviations: of a crew's pace, of its pace from one stretch to the next, and of the length of a stop. */
    readonly paceSd: number
    readonly stretchSd: number
    readonly stopSd: number
}

export const CREW_KINDS: readonly CrewKind[] = [
    { id: 'clumsy', name: 'Clumsy', cut: 0, paceSd: 0.14, stretchSd: 0.25, stopSd: 0.5 },
    { id: 'steady', name: 'Steady', cut: 0.2, paceSd: 0.055, stretchSd: 0.12, stopSd: 0.2 },
    { id: 'pro', name: 'Pro', cut: 0.4, paceSd: 0.03, stretchSd: 0.07, stopSd: 0.1 },
]

export type StopKind = 'wait' | 'lock' | 'near' | 'far'

export interface Stop {
    readonly at: number
    readonly kind: StopKind
    readonly seconds: number
}

export interface Plan {
    readonly points: readonly RoutePoint[]
    /** Seconds of walking from the point before, for a crew that keeps to the plan. */
    readonly stepS: Float32Array
    readonly stops: readonly Stop[]
    /** Dollars one crew brings home. */
    readonly take: number
    /** Index of the point where the first safe is opened, or -1. */
    readonly lootAt: number
}

/** Even points along a way, starting after its first corner. */
export function pointsAlong(way: readonly Spot[]): RoutePoint[] {
    const points: RoutePoint[] = []
    for (let i = 1; i < way.length; i++) {
        const a = way[i - 1]
        const b = way[i]
        if (a === undefined || b === undefined) {
            continue
        }
        const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / POINT_M))
        for (let k = 1; k <= n; k++) {
            points.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n, waitS: 0 })
        }
    }
    return points
}

/** The index before the route's first step through the locked door, or -1. */
export function doorAt(points: readonly RoutePoint[]): number {
    for (let i = 1; i < points.length; i++) {
        const a = points[i - 1]
        const b = points[i]
        if (a !== undefined && b !== undefined && crosses(a.x, a.y, b.x, b.y, DOOR)) {
            return i - 1
        }
    }
    return -1
}

/** Where a route comes closest to a safe on its first visit, or -1 when it never does. */
function safeAt(points: readonly RoutePoint[], x: number, y: number): number {
    let best = -1
    let bestM = REACH_M
    for (const [i, p] of points.entries()) {
        const d = Math.hypot(p.x - x, p.y - y)
        if (d <= bestM && canSee(p.x, p.y, x, y)) {
            best = i
            bestM = d
        } else if (best >= 0 && d > REACH_M) {
            break
        }
    }
    return best
}

export function makePlan(points: readonly RoutePoint[]): Plan {
    const stops: Stop[] = []
    for (const [at, p] of points.entries()) {
        if (p.waitS > 0) {
            stops.push({ at, kind: 'wait', seconds: p.waitS })
        }
    }
    const door = doorAt(points)
    if (door >= 0) {
        stops.push({ at: door, kind: 'lock', seconds: LOCK_S })
    }
    let take = 0
    let lootAt = -1
    for (const safe of SAFES) {
        const at = safeAt(points, safe.x, safe.y)
        if (at >= 0) {
            stops.push({ at, kind: safe.id, seconds: safe.crackS })
            take += safe.take
            lootAt = lootAt < 0 ? at : Math.min(lootAt, at)
        }
    }
    stops.sort((a, b) => a.at - b.at)
    const stepS = Float32Array.from(points, (p, i) => {
        const before = points[i - 1] ?? p
        return Math.hypot(p.x - before.x, p.y - before.y) / WALK_MPS
    })
    return { points, stepS, stops, take, lootAt }
}

/** The way home from the last point, through the locked door only when the route has opened it already. */
export function homeFrom(points: readonly RoutePoint[]): RoutePoint[] {
    const last = points.at(-1)
    if (last === undefined || Math.hypot(last.x - VAN.x, last.y - VAN.y) < 0.05) {
        return []
    }
    const way = wayBetween(last, VAN, doorAt(points) >= 0 ? 0 : Infinity)
    return way === null ? [] : pointsAlong(way)
}

// ---------------------------------------------------------------- the guards

interface Leg {
    readonly startS: number
    readonly x: number
    readonly y: number
    readonly dx: number
    readonly dy: number
    readonly walkS: number
    readonly face: number
    readonly turnBy: number
    readonly turnS: number
}

const TURN_RAD_PER_S = 3.2

function legsOf(guard: Guard): { legs: Leg[]; periodS: number } {
    const n = guard.loop.length
    const corner = (i: number): readonly [number, number] => guard.loop[i % n] ?? [0, 0]
    const faceOf = (i: number): number => Math.atan2(corner(i + 1)[1] - corner(i)[1], corner(i + 1)[0] - corner(i)[0])
    const legs: Leg[] = []
    let startS = 0
    for (let i = 0; i < n; i++) {
        const [x, y] = corner(i)
        const [ex, ey] = corner(i + 1)
        const face = faceOf(i)
        const turn = faceOf((i + 1) % n) - face
        const turnBy = Math.atan2(Math.sin(turn), Math.cos(turn))
        const walkS = Math.hypot(ex - x, ey - y) / guard.speedMps
        const turnS = Math.abs(turnBy) / TURN_RAD_PER_S
        legs.push({ startS, x, y, dx: ex - x, dy: ey - y, walkS, face, turnBy, turnS })
        startS += walkS + turnS
    }
    return { legs, periodS: startS }
}

const WALKS = GUARDS.map((guard) => ({ ...legsOf(guard), offsetS: guard.startS }))

export interface GuardPose {
    x: number
    y: number
    face: number
}

export function guardAt(index: number, timeS: number, out: GuardPose): void {
    const walk = WALKS[index]
    if (walk === undefined) {
        return
    }
    const t = (((timeS + walk.offsetS) % walk.periodS) + walk.periodS) % walk.periodS
    for (const leg of walk.legs) {
        const into = t - leg.startS
        if (into <= leg.walkS + leg.turnS) {
            const along = Math.min(1, into / leg.walkS)
            out.x = leg.x + leg.dx * along
            out.y = leg.y + leg.dy * along
            out.face = leg.face + leg.turnBy * Math.max(0, Math.min(1, (into - leg.walkS) / leg.turnS))
            return
        }
    }
}

export const GUARD_PERIODS_S: readonly number[] = WALKS.map((walk) => walk.periodS)

const TICKS = Math.round(END_S / TICK_S)
/** Each guard's x, y, cosine and sine of the facing, tick by tick: the same every night. */
const WATCH = GUARDS.map((_, index) => {
    const table = new Float32Array((TICKS + 1) * 4)
    const pose: GuardPose = { x: 0, y: 0, face: 0 }
    for (let k = 0; k <= TICKS; k++) {
        guardAt(index, k * TICK_S, pose)
        table.set([pose.x, pose.y, Math.cos(pose.face), Math.sin(pose.face)], k * 4)
    }
    return table
})

const COS_HALF = Math.cos(SIGHT_HALF_RAD)

/** The guard who sees this place at this tick, or -1. */
export function seenBy(x: number, y: number, tick: number): number {
    for (let g = 0; g < WATCH.length; g++) {
        const table = WATCH[g]
        const k = Math.min(TICKS, tick) * 4
        if (table === undefined) {
            continue
        }
        const gx = table[k] ?? 0
        const gy = table[k + 1] ?? 0
        const dx = x - gx
        const dy = y - gy
        const d = Math.hypot(dx, dy)
        if (d > SIGHT_M) {
            continue
        }
        const inCone = dx * (table[k + 2] ?? 0) + dy * (table[k + 3] ?? 0) >= d * COS_HALF
        if ((inCone || d < TOUCH_M) && canSee(gx, gy, x, y)) {
            return g
        }
    }
    return -1
}

// ---------------------------------------------------------------- the crews

const STRETCHES = 80
const STOPS = 24
const STRETCH_POINTS = 8

interface Temper {
    readonly pace: number
    /** Where this crew walks beside the line. */
    readonly sideX: number
    readonly sideY: number
    readonly stretch: Float32Array
    readonly stop: Float32Array
}

/**
 * The same hundred crews every time, as numbers around zero. One plan always gives one result, and a small change to
 * it changes the result a little, so that a better number means a better plan.
 */
export function hire(seed: number, count: number): Temper[] {
    return Array.from({ length: count }, (_, i) => {
        const rng = createRng(seed).fork(`crew-${i}`)
        const normal = (): number => {
            const r = Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next())
            return Math.max(-2.4, Math.min(2.4, r))
        }
        const side = rng.range(0, 2 * Math.PI)
        const out = Math.sqrt(rng.next()) * 0.24
        return {
            pace: normal(),
            sideX: Math.cos(side) * out,
            sideY: Math.sin(side) * out,
            stretch: Float32Array.from({ length: STRETCHES }, normal),
            stop: Float32Array.from({ length: STOPS }, normal),
        }
    })
}

const REGULARS = hire(SEED, CREWS)

/** When a crew arrives at and leaves each point of its route. */
export interface Clock {
    readonly arriveS: Float32Array
    readonly leaveS: Float32Array
}

/** How much longer than planned each stretch and each stop takes one crew, as factors. */
interface Slips {
    readonly stretch: Float32Array
    readonly stop: Float32Array
}

const slipsOf = new Map<string, WeakMap<Temper, Slips>>()

function slips(kind: CrewKind, temper: Temper): Slips {
    let ofKind = slipsOf.get(kind.id)
    if (ofKind === undefined) {
        ofKind = new WeakMap()
        slipsOf.set(kind.id, ofKind)
    }
    let found = ofKind.get(temper)
    if (found === undefined) {
        found = {
            stretch: temper.stretch.map((e) => Math.exp(temper.pace * kind.paceSd + e * kind.stretchSd)),
            stop: temper.stop.map((e) => Math.exp(e * kind.stopSd)),
        }
        ofKind.set(temper, found)
    }
    return found
}

/** When a crew is where. Without a crew: what the plan says. */
export function clockOf(plan: Plan, kind: CrewKind | null, temper: Temper | null): Clock {
    const n = plan.points.length
    const arriveS = new Float32Array(n)
    const leaveS = new Float32Array(n)
    const late = kind === null || temper === null ? null : slips(kind, temper)
    let t = 0
    let s = 0
    for (let i = 0; i < n; i++) {
        t += (plan.stepS[i] ?? 0) * (late?.stretch[Math.floor(i / STRETCH_POINTS) % STRETCHES] ?? 1)
        arriveS[i] = t
        let stop = plan.stops[s]
        while (stop?.at === i) {
            t += stop.seconds * (late?.stop[s % STOPS] ?? 1)
            s++
            stop = plan.stops[s]
        }
        leaveS[i] = t
    }
    return { arriveS, leaveS }
}

/** Puts a crew's place at a time into `out`, and returns the index of the last point it reached. */
export function placeAt(plan: Plan, clock: Clock, timeS: number, from: number, out: Spot): number {
    const last = plan.points.length - 1
    let i = from
    while (i < last && (clock.arriveS[i + 1] ?? 0) <= timeS) {
        i++
    }
    const a = plan.points[i]
    const b = plan.points[Math.min(last, i + 1)]
    if (a === undefined || b === undefined) {
        return i
    }
    const leaveS = clock.leaveS[i] ?? 0
    const nextS = clock.arriveS[Math.min(last, i + 1)] ?? 0
    const k = i === last || timeS <= leaveS ? 0 : (timeS - leaveS) / Math.max(1e-6, nextS - leaveS)
    out.x = a.x + (b.x - a.x) * k
    out.y = a.y + (b.y - a.y) * k
    return i
}

export interface Fate {
    readonly clock: Clock
    readonly sideX: number
    readonly sideY: number
    readonly home: boolean
    /** When this crew got home or was caught. */
    readonly endS: number
    readonly x: number
    readonly y: number
    /** The guard who saw them, or -1: home, or still inside when the alarm went. */
    readonly by: number
}

export interface Night {
    readonly fates: readonly Fate[]
    readonly home: number
    /** Dollars brought home by all crews together, after their cut. */
    readonly money: number
    readonly endS: number
}

function fateOf(plan: Plan, clock: Clock, sideX: number, sideY: number): Fate {
    const doneS = clock.arriveS.at(-1) ?? 0
    const at: Spot = { x: 0, y: 0 }
    let i = 0
    for (let tick = 0; tick * TICK_S < doneS; tick++) {
        const t = tick * TICK_S
        i = placeAt(plan, clock, t, i, at)
        const x = at.x + sideX
        const y = at.y + sideY
        if (!isInside(y)) {
            continue
        }
        const by = seenBy(x, y, tick)
        if (by >= 0 || t >= ALARM_S) {
            return { clock, sideX, sideY, home: false, endS: t, x, y, by }
        }
    }
    return { clock, sideX, sideY, home: true, endS: doneS, x: VAN.x, y: VAN.y, by: -1 }
}

export function runNight(plan: Plan, kind: CrewKind, crews: readonly Temper[] = REGULARS): Night {
    const fates = crews.map((temper) => fateOf(plan, clockOf(plan, kind, temper), temper.sideX, temper.sideY))
    const home = fates.filter((fate) => fate.home).length
    return {
        fates,
        home,
        money: Math.round(home * plan.take * (1 - kind.cut)),
        endS: fates.reduce((latest, fate) => Math.max(latest, fate.endS), 0),
    }
}

/** What happens to a crew that does exactly what the plan says. */
export function rehearse(plan: Plan): Fate {
    return fateOf(plan, clockOf(plan, null, null), 0, 0)
}

/** Where most crews were caught: the middle of the thickest cluster, and how many are in it. */
export function worstSpot(night: Night): { x: number; y: number; count: number } | null {
    const caught = night.fates.filter((fate) => !fate.home)
    let best: { x: number; y: number; count: number } | null = null
    for (const a of caught) {
        const near = caught.filter((b) => Math.hypot(a.x - b.x, a.y - b.y) < 1.2)
        if (near.length > (best?.count ?? 0)) {
            best = {
                x: near.reduce((sum, b) => sum + b.x, 0) / near.length,
                y: near.reduce((sum, b) => sum + b.y, 0) / near.length,
                count: near.length,
            }
        }
    }
    return best
}
