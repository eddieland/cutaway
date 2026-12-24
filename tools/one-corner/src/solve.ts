/**
 * Finds the better driver of ONE CORNER: a search over a line and a pedal, driven through the game's own physics.
 *
 *   node tools/one-corner/src/solve.ts [corner id] [generations]
 *
 * It writes apps/lab/src/one-corner/better.json: the line and pedal of the fastest drive found that stays on the road.
 */
import { readFileSync, writeFileSync } from 'node:fs'

import { asBetterFile } from '../../../apps/lab/src/one-corner/better.ts'
import { HALF_ROAD_M, layCorner } from '../../../apps/lab/src/one-corner/corner.ts'
import type { Corner } from '../../../apps/lab/src/one-corner/corner.ts'
import { CORNERS } from '../../../apps/lab/src/one-corner/corners.ts'
import { drivePlan, reach } from '../../../apps/lab/src/one-corner/driver.ts'
import type { Plan } from '../../../apps/lab/src/one-corner/driver.ts'
import { createRng } from '../../../packages/core/src/rng.ts'
import { minimize } from './cma.ts'

const OUT = new URL('../../../apps/lab/src/one-corner/better.json', import.meta.url)
/** The better driver keeps this far inside the line at which a player is off. */
const CARE_M = 0.35

interface Knots {
    readonly line: readonly number[]
    readonly pedal: readonly number[]
}

function knotsOf(corner: Corner): Knots {
    const { turnInM, turnOutM } = corner.spec
    const { lengthM } = corner
    const line: number[] = [0]
    const lineEvery = Math.min(15, Math.max(8, (turnOutM - turnInM) / 9))
    for (let s = turnInM - 40; s < turnOutM + 45; s += lineEvery) {
        line.push(s)
    }
    line.push(Math.min(lengthM, turnOutM + 85), lengthM)
    const pedal: number[] = []
    const pedalEvery = Math.max(6, (turnOutM - turnInM + 100) / 24)
    for (let s = turnInM - 92; s < turnOutM + 25; s += pedalEvery) {
        pedal.push(s)
    }
    return { line, pedal }
}

/** A smooth curve through the knots of the line (Catmull-Rom on uneven knots, by finite differences). */
function curve(knots: readonly number[], values: readonly number[], lengthM: number): Float32Array {
    const slopes = knots.map((s, i) => {
        const a = Math.max(0, i - 1)
        const b = Math.min(knots.length - 1, i + 1)
        return s >= 0 ? ((values[b] ?? 0) - (values[a] ?? 0)) / ((knots[b] ?? 1) - (knots[a] ?? 0)) : 0
    })
    const out = new Float32Array(lengthM + 1)
    let i = 0
    for (let s = 0; s <= lengthM; s++) {
        while (i < knots.length - 2 && s > (knots[i + 1] ?? 0)) {
            i += 1
        }
        const from = knots[i] ?? 0
        const h = (knots[i + 1] ?? 1) - from
        const t = (s - from) / h
        const a = values[i] ?? 0
        const b = values[i + 1] ?? 0
        out[s] =
            a * (1 + 2 * t) * (1 - t) ** 2 +
            b * t * t * (3 - 2 * t) +
            h * ((slopes[i] ?? 0) * t * (1 - t) ** 2 + (slopes[i + 1] ?? 0) * t * t * (t - 1))
    }
    return out
}

function steps(knots: readonly number[], values: readonly number[], lengthM: number): Float32Array {
    const out = new Float32Array(lengthM + 1)
    let i = 0
    for (let s = 0; s <= lengthM; s++) {
        while (i < knots.length - 1 && s > (knots[i + 1] ?? 0)) {
            i += 1
        }
        const from = knots[i] ?? 0
        const to = knots[i + 1] ?? lengthM
        const t = Math.min(1, Math.max(0, (s - from) / (to - from)))
        const next = i + 1 < values.length ? (values[i + 1] ?? 1) : 1
        out[s] = s <= from ? (i === 0 ? 1 : (values[i] ?? 0)) : (values[i] ?? 0) * (1 - t) + next * t
        if (s < (knots[0] ?? 0)) {
            out[s] = 1
        }
    }
    return out
}

function planOf(corner: Corner, knots: Knots, x: Float64Array): Plan {
    const free = knots.line.length - 1
    const line = [corner.spec.startN]
    for (let i = 0; i < free; i++) {
        line.push((x[i] ?? 0) * 5)
    }
    const pedal = knots.pedal.map((_, i) => Math.max(-1, Math.min(1, x[free + i] ?? 0)))
    return { n: curve(knots.line, line, corner.lengthM), pedal: steps(knots.pedal, pedal, corner.lengthM) }
}

function costOf(corner: Corner, knots: Knots, x: Float64Array): number {
    let out = 0
    for (const value of x) {
        out += Math.max(0, Math.abs(value) - 1.05) ** 2
    }
    const plan = planOf(corner, knots, x)
    const drive = drivePlan(corner, plan, 9)
    if (drive === null) {
        return 200 - (reach.lastM / corner.lengthM) * 100 + out
    }
    let wide = 0
    let shaky = 0
    let slide = 0
    for (let s = 1; s < drive.n.length; s++) {
        wide += Math.max(0, Math.abs(drive.n[s] ?? 0) - (HALF_ROAD_M - CARE_M)) ** 2
        shaky += Math.abs((drive.pedal[s] ?? 0) - (drive.pedal[s - 1] ?? 0))
        shaky += Math.abs((drive.steer[s] ?? 0) - (drive.steer[s - 1] ?? 0)) * 0.6
        slide += Math.max(0, (drive.push[s] ?? 0) - 1.2)
    }
    // A person can copy a calm pedal, so a nervous one has to earn its keep.
    return drive.timeS + wide * 0.25 + shaky * 0.012 + slide * 0.012 + out * 5
}

function solve(corner: Corner, generations: number): { plan: Plan; timeS: number; cost: number } {
    const knots = knotsOf(corner)
    const free = knots.line.length - 1
    let best: { best: Float64Array; cost: number } | null = null
    // Starts at several speeds: how much brake to begin with decides which valley the search falls into.
    for (const [seed, brakesForM] of [15, 40, 70, 95].entries()) {
        const start = new Float64Array(free + knots.pedal.length)
        const first = knots.pedal.findIndex((s) => s > corner.spec.turnInM + 4)
        for (let i = 0; i < knots.pedal.length; i++) {
            const s = knots.pedal[i] ?? 0
            start[free + i] =
                s < corner.spec.turnInM + 5 - brakesForM ? 1 : i < first ? -0.75 : i < first + 4 ? 0.05 : 0.5
        }
        const found = minimize(
            (x) => costOf(corner, knots, x),
            start,
            0.25,
            Math.round(generations / 3),
            createRng(11 + seed),
        )
        if (best === null || found.cost < best.cost) {
            best = found
        }
    }
    if (best === null) {
        throw new Error('no start')
    }
    for (const [seed, spread] of [0.1, 0.05, 0.02].entries()) {
        const found = minimize((x) => costOf(corner, knots, x), best.best, spread, generations, createRng(90 + seed))
        if (found.cost < best.cost) {
            best = found
        }
    }
    const plan = planOf(corner, knots, best.best)
    return { plan, timeS: drivePlan(corner, plan)?.timeS ?? Number.NaN, cost: best.cost }
}

const only = process.argv[2] ?? 'all'
const generations = Number(process.argv[3] ?? 300)
for (const spec of CORNERS) {
    if (only !== 'all' && only !== spec.id) {
        continue
    }
    const corner = layCorner(spec)
    const { plan, timeS, cost } = solve(corner, generations)
    const text = readFileSync(OUT, { encoding: 'utf8', flag: 'a+' })
    const file: Record<string, unknown> = {
        ...asBetterFile(JSON.parse(text || '{}')),
        [spec.id]: {
            timeS: Number(timeS.toFixed(3)),
            n: Array.from(plan.n, (value) => Number(value.toFixed(3))),
            pedal: Array.from(plan.pedal, (value) => Number(value.toFixed(3))),
        },
    }
    writeFileSync(OUT, `${JSON.stringify(file)}\n`)
    const drive = drivePlan(corner, plan)
    const slowest = Math.min(...(drive?.speed ?? [0]))
    const brakes = plan.pedal.findIndex((value) => value < 0)
    console.log(
        `${spec.id}: ${timeS.toFixed(3)} s (cost ${cost.toFixed(3)}), slowest ${(slowest * 3.6).toFixed(0)} km/h, ` +
            `brakes at ${brakes} m, turns in at ${spec.turnInM} m, widest ${drive?.widestM.toFixed(2)} m, ` +
            `top slide ${Math.max(...(drive?.push ?? [0])).toFixed(2)}`,
    )
}
