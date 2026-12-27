/**
 * Lets Alien think: npm run alien -- [--course id] [--preset id] [--minutes n]. It tries the planner with one set of
 * weights after another, half of them close to the best so far, and keeps what beats the plans in src/ladder/plans.
 * Without --minutes it only reports what is there. Unseeded on purpose: the runs it finds are kept and checked, not
 * the way to them.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'

import { makeCourse, playBot } from '../src/core/play.ts'
import type { CourseId } from '../src/core/play.ts'
import { createRun, createRunner, replay } from '../src/core/run.ts'
import { clonePreset } from '../src/core/settings.ts'
import type { PresetId } from '../src/core/settings.ts'
import { packSteps, unpackSteps } from '../src/ladder/plans.ts'
import type { Plan, PlanFile } from '../src/ladder/plans.ts'
import { boundMs } from './bound.ts'
import { plan } from './planner.ts'
import type { Weights } from './planner.ts'

const ALL: [CourseId, PresetId][] = [
    ['first-light', 'easy'],
    ['first-light', 'source'],
    ['first-light', 'cs16'],
    ['long-water', 'easy'],
    ['long-water', 'source'],
    ['long-water', 'cs16'],
    ['open-hills', 'ski'],
]
const { values } = parseArgs({
    options: { course: { type: 'string' }, preset: { type: 'string' }, minutes: { type: 'string', default: '0' } },
})
const chosen = ALL.filter(
    ([course, preset]) =>
        (values.course === undefined || values.course === course) &&
        (values.preset === undefined || values.preset === preset),
)

const fileOf = (course: CourseId, preset: PresetId): string =>
    new URL(`../src/ladder/plans/${course}-${preset}.json`, import.meta.url).pathname
const load = (course: CourseId, preset: PresetId): PlanFile => {
    const file = fileOf(course, preset)
    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as PlanFile) : { course, preset, plans: [] }
}

const between = (low: number, high: number): number => low + Math.random() * (high - low)
const anyWeights = (): Weights => ({
    width: Math.round(between(600, 1800)),
    tau: between(1, 5),
    span: between(0.055, 0.13),
    spare: between(0.1, 0.5),
    sink: between(0.1, 1),
    high: between(0.5, 1.2),
    mosthigh: [250, 600, 1500, 8000][Math.floor(between(0, 4))] ?? 600,
    warm: between(4, 8),
    fuel: between(0, 20),
})
const near = (weights: Weights): Weights => {
    const nudged = (value: number): number => value * between(0.8, 1.25)
    return {
        ...weights,
        width: Math.round(between(600, 1800)),
        tau: nudged(weights.tau),
        span: nudged(weights.span),
        spare: Math.min(0.6, nudged(weights.spare)),
        sink: nudged(weights.sink),
        high: nudged(weights.high),
        warm: nudged(weights.warm),
        fuel: nudged(weights.fuel),
    }
}

const until = performance.now() + Number(values.minutes) * 60_000
const good = new Map<string, Weights>()
while (performance.now() < until) {
    for (const [course, preset] of chosen) {
        const key = `${course} ${preset}`
        const known = good.get(key)
        const weights = known !== undefined && Math.random() < 0.6 ? near(known) : anyWeights()
        const found = plan(course, clonePreset(preset), weights)
        const file = load(course, preset)
        const best = file.plans.at(-1)
        if (found !== null && (best === undefined || found.timeMs < best.timeMs)) {
            const next: Plan = { timeMs: found.timeMs, splitsMs: found.splitsMs, steps: packSteps(found.inputs) }
            good.set(key, weights)
            // The first ideas stay as they are: they are what Alien improves on in the game.
            file.plans = file.plans.length < 3 ? [...file.plans, next] : [...file.plans.slice(0, -1), next]
            writeFileSync(fileOf(course, preset), `${JSON.stringify(file, null, 4)}\n`)
            process.stdout.write(`${key}: ${(found.timeMs / 1000).toFixed(3)} s\n`)
        }
    }
}

process.stdout.write(
    '| Course | Preset | Expert, median | Alien | Ahead by | Not under, from its start | Speed over the line | In the air ' +
        '| Ramps never touched |\n',
)
process.stdout.write('| --- | --- | --- | --- | --- | --- | --- | --- | --- |\n')
for (const [courseId, preset] of chosen) {
    const best = load(courseId, preset).plans.at(-1)
    if (best === undefined) {
        continue
    }
    const settings = clonePreset(preset)
    const course = makeCourse(courseId, settings)
    const run = createRun(course, settings)
    const next = replay(unpackSteps(best.steps), createRunner(course, settings), run)
    let entry: { x: number; y: number; z: number; speed: number; rise: number } | null = null
    let steps = 0
    let flying = 0
    const touched = new Set<string>()
    while (next()) {
        const { velocity: v, position: p, onRamp, onGround, rampPiece } = run.mover
        if (run.phase !== 'ready') {
            entry ??= { speed: Math.hypot(v.x, v.z), rise: v.y, ...p }
            steps += 1
            flying += onRamp || onGround ? 0 : 1
            if (onRamp && rampPiece !== null) {
                touched.add(rampPiece.name)
            }
        }
    }
    if (run.phase !== 'finished' || run.falls > 0 || entry === null) {
        throw new Error(`${courseId} ${preset}: the plan does not finish`)
    }
    const times = Array.from({ length: 100 }, (_, i) => playBot(courseId, settings, 'expert', i + 1))
        .filter(({ phase, falls }) => phase === 'finished' && falls === 0)
        .map(({ timeMs }) => timeMs)
        .toSorted((a, b) => a - b)
    const expert = times[Math.floor(times.length / 2)] ?? 0
    const bound = boundMs(course, settings, entry)
    const isSurf = settings.ski === null
    const cells = [
        courseId,
        preset,
        `${(expert / 1000).toFixed(2)} s`,
        `${(run.timeMs / 1000).toFixed(2)} s`,
        `${((1 - run.timeMs / expert) * 100).toFixed(0)}%`,
        bound === null ? '' : `${(Math.floor(bound / 100) / 10).toFixed(1)} s`,
        entry.speed.toFixed(0),
        `${((flying / steps) * 100).toFixed(0)}%`,
        isSurf
            ? course.sections
                  .map(({ name }) => name)
                  .filter((name) => !touched.has(name))
                  .join(', ') || 'none'
            : '',
    ]
    process.stdout.write(`| ${cells.join(' | ')} |\n`)
}
