/** Run the bot over every course, preset and skill, and print how many runs finish. `--runs 200`, `--json`. */
import { writeFileSync } from 'node:fs'

import { createBot, SKILLS, type SkillId } from '../src/core/bot.ts'
import { buildCourse, type CourseSpec } from '../src/core/course.ts'
import { COURSES } from '../src/core/courses.ts'
import { createRun, createRunner, type Run } from '../src/core/run.ts'
import { clonePreset, steppingOf, type PresetId, type Settings } from '../src/core/settings.ts'

const argument = (name: string, fallback: string): string => {
    const at = process.argv.indexOf(`--${name}`)
    return at === -1 ? fallback : (process.argv[at + 1] ?? fallback)
}

const RUNS = Number(argument('runs', '200'))
const LIMIT_S = 240

const attempt = (spec: CourseSpec, settings: Settings, skill: SkillId, seed: number): Run => {
    const course = buildCourse(spec, settings.difficulty)
    const run = createRun(course, settings)
    const step = createRunner(course, settings)
    const bot = createBot(SKILLS[skill], seed)
    const most = (LIMIT_S * 1000) / steppingOf(settings).wallMs
    while (run.phase !== 'finished' && run.tick < most) {
        step(run, bot(run))
    }
    return run
}

export interface Row {
    course: string
    preset: string
    skill: string
    /** Share of runs that got to the end without a fall. */
    clean: number
    /** Share that got to the end at all, from checkpoints. */
    finished: number
    falls: number
    medianS: number
    topSpeed: number
    /** Falls at each ramp, per run. */
    bySection: number[]
}

const measure = (spec: CourseSpec, settings: Settings, label: string, skill: SkillId): Row => {
    const runs = Array.from({ length: RUNS }, (_, seed) => attempt(spec, settings, skill, seed + 1))
    const done = runs.filter((run) => run.phase === 'finished')
    const clean = done.filter((run) => run.falls === 0)
    const times = done.map((run) => run.timeMs).toSorted((a, b) => a - b)
    return {
        course: spec.id,
        preset: label,
        skill,
        clean: clean.length / RUNS,
        finished: done.length / RUNS,
        falls: runs.reduce((sum, run) => sum + run.falls, 0) / RUNS,
        medianS: (times[Math.floor(times.length / 2)] ?? 0) / 1000,
        topSpeed: runs.reduce((sum, run) => sum + run.topSpeed, 0) / RUNS,
        bySection: runs[0]?.fallsBySection.map((_, i) => runs.reduce((n, run) => n + (run.fallsBySection[i] ?? 0), 0) / RUNS) ?? [],
    }
}

const percent = (share: number): string => `${Math.round(share * 100)}%`
const print = (row: Row): void => {
    const cells = [
        row.course,
        row.preset,
        row.skill,
        percent(row.clean),
        percent(row.finished),
        row.falls.toFixed(2),
        row.medianS.toFixed(1),
        row.topSpeed.toFixed(0),
        row.bySection.map((n) => n.toFixed(2)).join(' '),
    ]
    process.stdout.write(`| ${cells.join(' | ')} |\n`)
}

const PRESET_IDS: PresetId[] = ['easy', 'cs16', 'source']
const SKILL_IDS: SkillId[] = ['beginner', 'regular', 'expert']
process.stdout.write('| Course | Preset | Bot | Clean | Finished | Falls | Median s | Top speed | Falls by ramp |\n')
process.stdout.write('| --- | --- | --- | --- | --- | --- | --- | --- | --- |\n')
const rows: Row[] = []
const onlyCourse = argument('course', '')
const onlyPreset = argument('preset', '')
for (const spec of COURSES.filter((one) => onlyCourse === '' || one.id === onlyCourse)) {
    for (const preset of PRESET_IDS.filter((one) => onlyPreset === '' || one === onlyPreset)) {
        for (const skill of SKILL_IDS) {
            const row = measure(spec, clonePreset(preset), preset, skill)
            rows.push(row)
            print(row)
        }
    }
}

if (process.argv.includes('--sliders')) {
    // One slider at a time, from the Source preset: which way is harder, and by how much.
    const spec = COURSES[1]
    const changes: [string, Partial<Settings['difficulty']>][] = [
        ['base', {}],
        ['air 10', { airAccelerate: 10 }],
        ['air 25', { airAccelerate: 25 }],
        ['air 1000', { airAccelerate: 1000 }],
        ['gravity 600', { gravity: 600 }],
        ['gravity 1000', { gravity: 1000 }],
        ['width 0.7', { rampWidth: 0.7 }],
        ['width 1.5', { rampWidth: 1.5 }],
        ['slope -5', { rampSteepnessDeg: -5 }],
        ['slope +5', { rampSteepnessDeg: 5 }],
        ['tick 33', { tickHz: 33 }],
        ['tick 128', { tickHz: 128 }],
        ['assist 0.5', { strafeAssist: 0.5 }],
        ['assist 1', { strafeAssist: 1 }],
    ]
    for (const [label, change] of changes) {
        const settings = clonePreset('source')
        Object.assign(settings.difficulty, change)
        if (spec !== undefined) {
            const row = measure(spec, settings, label, 'regular')
            rows.push(row)
            print(row)
        }
    }
}
const out = argument('out', '')
if (out !== '') {
    writeFileSync(out, `${JSON.stringify(rows, null, 2)}\n`)
}
