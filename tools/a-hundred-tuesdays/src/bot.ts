/**
 * A search over routes: what is the best score, and is the best plan just the shortest route with waits added?
 * Run: node tools/a-hundred-tuesdays/src/bot.ts [searches per goal]
 */
import { execFile } from 'node:child_process'

import { createRng } from '@cutaway/core'
import type { Rng } from '@cutaway/core'

import { nearestFree, wayBetween } from '../../../apps/lab/src/a-hundred-tuesdays/floor.ts'
import type { Spot } from '../../../apps/lab/src/a-hundred-tuesdays/floor.ts'
import {
    CREW_KINDS,
    doorAt,
    hire,
    makePlan,
    pointsAlong,
    rehearse,
    runNight,
} from '../../../apps/lab/src/a-hundred-tuesdays/heist.ts'
import type { CrewKind, Plan, RoutePoint } from '../../../apps/lab/src/a-hundred-tuesdays/heist.ts'
import { LOCK_S, SAFES, VAN, WALK_MPS } from '../../../apps/lab/src/a-hundred-tuesdays/level.ts'

type SafeId = 'near' | 'far'

interface Via extends Spot {
    /** A safe has to stay; a place to pass may be moved or dropped. */
    readonly safe: SafeId | null
}

interface Wait {
    /** How far along the route, from 0 to 1. */
    at: number
    seconds: number
}

export interface Idea {
    vias: Via[]
    waits: Wait[]
    crew: number
}

export interface Found {
    readonly idea: Idea
    readonly plan: Plan
    readonly kind: CrewKind
    readonly money: number
    readonly home: number
    /** The money, and a little for how far the caught crews got: a slope to climb where nobody gets home. */
    readonly fit: number
    /** Which way it goes past the middle of the building, each time: W, the archive (A), E, or the east rooms (e). */
    readonly ways: string
}

const GOALS: readonly (readonly SafeId[])[] = [['near'], ['far'], ['near', 'far'], ['far', 'near']]
const DOOR_M = LOCK_S * WALK_MPS

function routeOf(idea: Idea): RoutePoint[] | null {
    const points: RoutePoint[] = [{ x: VAN.x, y: VAN.y, waitS: 0 }]
    for (const via of [...idea.vias, { x: VAN.x, y: VAN.y }]) {
        const last = points.at(-1)
        const way = last === undefined ? null : wayBetween(last, via, doorAt(points) >= 0 ? 0 : DOOR_M)
        if (way === null) {
            return null
        }
        for (const p of pointsAlong(way)) {
            points.push(p)
        }
    }
    for (const wait of idea.waits) {
        const p = points[Math.round(wait.at * (points.length - 1))]
        if (p !== undefined) {
            p.waitS += wait.seconds
        }
    }
    return points
}

/** The way past the line y = 7, once for each crossing. */
export function waysOf(points: readonly RoutePoint[]): string {
    let ways = ''
    for (let i = 1; i < points.length; i++) {
        const a = points[i - 1]
        const b = points[i]
        if (a !== undefined && b !== undefined && a.y > 6 !== b.y > 6) {
            ways += a.x < 5 ? 'W' : a.x < 8 ? 'A' : a.x < 10 ? 'E' : 'e'
        }
    }
    return ways || '-'
}

export function judge(idea: Idea, goal: readonly SafeId[]): Found | null {
    const points = routeOf(idea)
    const kind = CREW_KINDS[idea.crew]
    if (points === null || kind === undefined) {
        return null
    }
    const plan = makePlan(points)
    const takes = SAFES.filter((safe) => goal.includes(safe.id)).reduce((sum, safe) => sum + safe.take, 0)
    if (plan.take !== takes) {
        return null
    }
    const { fates, money, home } = runNight(plan, kind)
    const got = fates.reduce((sum, fate) => sum + fate.endS / Math.max(1, fate.clock.arriveS.at(-1) ?? 1), 0)
    const fit = money + (got - home) * plan.take * (1 - kind.cut) * 0.15
    return { idea, plan, kind, money, home, fit, ways: waysOf(points) }
}

function mutate(idea: Idea, rng: Rng, mayDetour: boolean): Idea {
    const next: Idea = { vias: [...idea.vias], waits: idea.waits.map((wait) => ({ ...wait })), crew: idea.crew }
    const roll = rng.next()
    if (mayDetour && roll < 0.45) {
        const k = rng.int(next.vias.length + 1)
        const via = next.vias[k]
        if (via?.safe === null && rng.chance(0.35)) {
            next.vias.splice(k, 1)
        } else if (via?.safe === null) {
            const to = nearestFree(via.x + rng.range(-1.5, 1.5), via.y + rng.range(-1.5, 1.5))
            if (to !== null) {
                next.vias[k] = { ...to, safe: null }
            }
        } else if (next.vias.length < 8) {
            const to = nearestFree(rng.range(0.4, 12.6), rng.range(0.4, 13.6))
            if (to !== null) {
                next.vias.splice(k, 0, { ...to, safe: null })
            }
        }
    } else if (roll < 0.92) {
        const k = rng.int(next.waits.length + 1)
        const wait = next.waits[k]
        if (wait === undefined) {
            next.waits.push({ at: rng.next(), seconds: 1 + rng.int(4) })
        } else if (rng.chance(0.3)) {
            next.waits.splice(k, 1)
        } else if (rng.chance(0.5)) {
            wait.at = Math.max(0, Math.min(1, wait.at + rng.range(-0.08, 0.08)))
        } else {
            wait.seconds = Math.max(1, wait.seconds + (rng.chance(0.5) ? 1 : -1))
        }
    } else {
        next.crew = rng.int(CREW_KINDS.length)
    }
    return next
}

function startOf(goal: readonly SafeId[], crew: number): Idea {
    const vias = goal.flatMap((id) => {
        const safe = SAFES.find((s) => s.id === id)
        const at = safe === undefined ? null : nearestFree(safe.x, safe.y)
        return at === null ? [] : [{ ...at, safe: id }]
    })
    return { vias, waits: [], crew }
}

/** One climb: keeps a change that is not worse, and early on now and then one that is. */
export function climb(goal: readonly SafeId[], seed: number, mayDetour: boolean, steps: number): Found | null {
    const rng = createRng(seed)
    let now = judge(startOf(goal, rng.int(CREW_KINDS.length)), goal)
    if (mayDetour && now !== null) {
        // Start somewhere else than the shortest route, so that the searches do not all end in one place.
        for (let i = 0; i < 6; i++) {
            now = judge(mutate(now.idea, rng, true), goal) ?? now
        }
    }
    let best = now
    for (let i = 0; i < steps && now !== null; i++) {
        const next = judge(mutate(now.idea, rng, mayDetour), goal)
        if (next === null) {
            continue
        }
        const heat = 9000 * (1 - i / steps) ** 2
        if (next.fit >= now.fit || rng.next() < Math.exp((next.fit - now.fit) / Math.max(1, heat))) {
            now = next
        }
        if (now.money > (best?.money ?? 0)) {
            best = now
        }
    }
    return best
}

export function describe(found: Found): string {
    const strangers = runNight(found.plan, found.kind, hire(99, 1000))
    const waits = found.plan.stops.filter((stop) => stop.kind === 'wait').reduce((sum, stop) => sum + stop.seconds, 0)
    const lengthM = found.plan.points.length * 0.25
    return [
        `$${String(found.money).padStart(6)}`,
        `${String(found.home).padStart(3)} home`,
        `(${(strangers.home / 10).toFixed(0)}% of 1000 others)`,
        found.kind.name.padEnd(6),
        `ways ${found.ways.padEnd(5)}`,
        `${lengthM.toFixed(0)} m`,
        `${waits} s of waits`,
        `plan ${(rehearse(found.plan).clock.arriveS.at(-1) ?? 0).toFixed(0)} s`,
        doorAt(found.plan.points) >= 0 ? 'picks the lock' : '',
    ].join('  ')
}

interface Line {
    readonly goal: string
    readonly ways: string
    readonly money: number
    readonly text: string
    readonly idea: Idea
}

interface Report {
    readonly goal: string
    /** Crews home on the shortest route without waits, for each kind of crew. */
    readonly bare: readonly number[]
    readonly short: Line | null
    readonly shapes: readonly Line[]
}

function searchGoal(goal: readonly SafeId[], searches: number, steps: number): Report {
    const name = goal.join('+')
    const lineOf = (found: Found): Line => ({
        goal: name,
        ways: found.ways,
        money: found.money,
        text: describe(found),
        idea: found.idea,
    })
    const shorts: Found[] = []
    const shapes = new Map<string, Found>()
    for (let i = 0; i < searches; i++) {
        const plain = climb(goal, 100 + i, false, steps)
        if (plain !== null) {
            shorts.push(plain)
        }
        for (const found of [plain, climb(goal, 500 + i, true, steps)]) {
            if (found !== null && found.money > (shapes.get(found.ways)?.money ?? -1)) {
                shapes.set(found.ways, found)
            }
        }
    }
    const short = shorts.toSorted((a, b) => b.money - a.money)[0]
    return {
        goal: name,
        bare: CREW_KINDS.map((_, crew) => judge(startOf(goal, crew), goal)?.home ?? 0),
        short: short === undefined ? null : lineOf(short),
        shapes: [...shapes.values()].map((found) => lineOf(found)).toSorted((a, b) => b.money - a.money),
    }
}

/** Each goal is searched in a process of its own. */
async function main(searches: number, steps: number): Promise<void> {
    const reports = await Promise.all(
        GOALS.map(async (_, i) => {
            const args = [import.meta.filename, String(searches), String(steps), String(i)]
            const text = await new Promise<string>((resolve, reject) => {
                execFile(process.execPath, args, (error, stdout) => {
                    if (error === null) {
                        resolve(stdout)
                    } else {
                        reject(new Error(error.message))
                    }
                })
            })
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- this file wrote it, a line below
            return JSON.parse(text) as Report
        }),
    )
    for (const { goal, bare, short, shapes } of reports) {
        console.log(`\n${goal}: shortest route, no waits: ${bare.join(' / ')} home (Clumsy / Steady / Pro)`)
        console.log(`  shortest + waits  ${short?.text ?? 'none'}`)
        for (const line of shapes.slice(0, 5)) {
            console.log(`  any route         ${line.text}`)
        }
    }
    const top = reports.flatMap((report) => report.shapes).toSorted((a, b) => b.money - a.money)
    const best = top[0]
    if (best !== undefined) {
        const good = top.filter((line) => line.money >= best.money * 0.9)
        console.log(`\nBest: ${best.goal} ${best.text}`)
        console.log(
            `Best shortest route with waits: $${Math.max(...reports.map((report) => report.short?.money ?? 0))}`,
        )
        console.log(`Within 10% of the best: ${good.map((l) => `${l.goal} ${l.ways} $${l.money}`).join('; ')}`)
    }
}

if (process.argv[1]?.endsWith('bot.ts') === true) {
    const searches = Number(process.argv[2] ?? 10)
    const steps = Number(process.argv[3] ?? 1200)
    const goal = GOALS[Number(process.argv[4] ?? -1)]
    if (goal === undefined) {
        await main(searches, steps)
    } else {
        console.log(JSON.stringify(searchGoal(goal, searches, steps)))
    }
}
