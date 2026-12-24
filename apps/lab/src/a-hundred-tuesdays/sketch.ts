/** The line as it is drawn: a finger's path made walkable, waits, a piece drawn again. No screen here. */
import { canWalk, nearestFree, wayBetween } from './floor.ts'
import type { Spot } from './floor.ts'
import { doorAt, homeFrom, pointsAlong } from './heist.ts'
import type { RoutePoint } from './heist.ts'
import { VAN } from './level.ts'

export interface Route {
    readonly points: readonly RoutePoint[]
    /** How many of the points the player drew. The rest is the way home, filled in. */
    readonly drawn: number
}

/** Points closer together than this along the line count as one place. */
const SAME_PLACE = 5
const JOIN_M = 0.6
const MAX_WAIT_S = 20

export function fromVan(): RoutePoint[] {
    return [{ x: VAN.x, y: VAN.y, waitS: 0 }]
}

/**
 * Walks the line's end toward the finger: straight when nothing is in the way, else round the corner when that is not
 * much farther. A finger on the wrong side of a wall is ignored until it comes back.
 */
export function extend(points: RoutePoint[], x: number, y: number): boolean {
    const tip = points.at(-1)
    const to = nearestFree(x, y)
    if (tip === undefined || to === null) {
        return false
    }
    const straightM = Math.hypot(to.x - tip.x, to.y - tip.y)
    if (straightM < 0.2) {
        return false
    }
    const way = canWalk(tip.x, tip.y, to.x, to.y, true)
        ? [tip, to]
        : wayBetween(tip, to, doorAt(points) >= 0 ? 0 : Infinity)
    if (way === null || lengthOf(way) > straightM * 1.6 + 1.2) {
        return false
    }
    for (const p of pointsAlong(way)) {
        points.push(p)
    }
    return true
}

function lengthOf(way: readonly Spot[]): number {
    let lengthM = 0
    for (let i = 1; i < way.length; i++) {
        const a = way[i - 1]
        const b = way[i]
        lengthM += a === undefined || b === undefined ? 0 : Math.hypot(b.x - a.x, b.y - a.y)
    }
    return lengthM
}

/** Takes a finger's shake out of a freshly drawn piece, keeping every bend wider than a hand. */
export function smooth(points: readonly RoutePoint[], from: number): RoutePoint[] {
    const kept: Spot[] = []
    const keep = (a: number, b: number): void => {
        const p = points[a]
        const q = points[b]
        if (p === undefined || q === undefined) {
            return
        }
        const lengthM = Math.max(1e-6, Math.hypot(q.x - p.x, q.y - p.y))
        let worst = 0
        let at = -1
        for (let i = a + 1; i < b; i++) {
            const r = points[i] ?? p
            const along = Math.max(
                0,
                Math.min(1, ((r.x - p.x) * (q.x - p.x) + (r.y - p.y) * (q.y - p.y)) / lengthM ** 2),
            )
            const off = Math.hypot(r.x - p.x - (q.x - p.x) * along, r.y - p.y - (q.y - p.y) * along)
            if (off > worst) {
                worst = off
                at = i
            }
        }
        if (at >= 0 && (worst > 0.22 || !canWalk(p.x, p.y, q.x, q.y, true))) {
            keep(a, at)
            keep(at, b)
        } else {
            kept.push(q)
        }
    }
    const first = points[from]
    if (first === undefined) {
        return [...points]
    }
    keep(from, points.length - 1)
    return [...points.slice(0, from + 1), ...pointsAlong([first, ...kept])]
}

/** Where on the old line a redrawn piece may join it again, or -1. */
export function joinAt(tip: Spot, old: Route | null, branchAt: number): number {
    if (old === null) {
        return -1
    }
    let best = -1
    let bestM = JOIN_M
    for (let i = branchAt + 6; i < old.points.length; i++) {
        const p = old.points[i]
        const d = p === undefined ? Infinity : Math.hypot(p.x - tip.x, p.y - tip.y)
        if (p !== undefined && d < bestM && canWalk(tip.x, tip.y, p.x, p.y, false)) {
            best = i
            bestM = d
        } else if (best >= 0 && d > JOIN_M) {
            break
        }
    }
    return best
}

/** A drawn piece, closed: joined to the old line where it ends beside it, else sent home the short way. */
export function finish(points: readonly RoutePoint[], old: Route | null, branchAt: number): Route {
    const fresh = smooth(points, branchAt)
    const tip = fresh.at(-1)
    const join = tip === undefined || fresh.length - branchAt < 4 ? -1 : joinAt(tip, old, branchAt)
    const rejoined = old?.points[join]
    if (old !== null && tip !== undefined && rejoined !== undefined) {
        const link = pointsAlong([tip, rejoined])
        const drawn = fresh.length + link.length
        return {
            points: [...fresh, ...link, ...old.points.slice(join + 1)],
            drawn: drawn + Math.max(0, old.drawn - join - 1),
        }
    }
    return { points: [...fresh, ...homeFrom(fresh)], drawn: fresh.length }
}

/** One more second at a place, added to a wait that is already beside it. */
export function addWait(route: Route, at: number): Route {
    let into = at
    for (let i = Math.max(1, at - 3); i <= at + 3; i++) {
        if ((route.points[i]?.waitS ?? 0) > 0) {
            into = i
        }
    }
    const points = route.points.map((p, i) => (i === into ? { ...p, waitS: Math.min(MAX_WAIT_S, p.waitS + 1) } : p))
    return { points, drawn: Math.max(route.drawn, into + 1) }
}

export interface Pass {
    readonly at: number
    readonly d: number
}

/** Every time the line comes past a place: the closest point of each pass, in order. */
export function passesNear(line: readonly Spot[], x: number, y: number, withinM: number): Pass[] {
    const passes: Pass[] = []
    let open: Pass | null = null
    for (const [at, p] of line.entries()) {
        const d = Math.hypot(p.x - x, p.y - y)
        if (d > withinM) {
            open = null
            continue
        }
        const last = passes.at(-1)
        if (open === null && (last === undefined || at - last.at > SAME_PLACE)) {
            open = { at, d }
            passes.push(open)
        } else if (last !== undefined && d < last.d) {
            open = { at, d }
            passes[passes.length - 1] = open
        }
    }
    return passes
}
