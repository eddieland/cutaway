/** Send the bot down every course, preset and skill, and print how many runs finish. */
import { writeFileSync } from 'node:fs'

import type { SkillId } from '../src/core/bot.ts'
import { playBot } from '../src/core/play.ts'
import type { CourseId } from '../src/core/play.ts'
import { clonePreset } from '../src/core/settings.ts'
import type { Faults, PresetId, Settings } from '../src/core/settings.ts'
import type { Run } from '../src/core/run.ts'
import { playThumb, SMALL_PHONE } from '../src/input/thumb-bot.ts'

const argument = (name: string, fallback: string): string => {
    const at = process.argv.indexOf(`--${name}`)
    return at === -1 ? fallback : (process.argv[at + 1] ?? fallback)
}

const RUNS = Number(argument('runs', '200'))
const LIMIT_S = 240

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

/** What holds the bot's input: a mouse and keys, or thumbs on a small phone held sideways. */
type Hand = 'mouse' | 'two thumbs' | 'one thumb'
const playWith = (hand: Hand, id: CourseId, settings: Settings, skill: SkillId, seed: number): Run =>
    hand === 'mouse'
        ? playBot(id, settings, skill, seed, { limitS: LIMIT_S })
        : playThumb(id, settings, skill, seed, { screen: SMALL_PHONE, oneThumb: hand === 'one thumb' }, LIMIT_S)

const measure = (id: CourseId, settings: Settings, label: string, skill: SkillId, hand: Hand = 'mouse'): Row => {
    const runs = Array.from({ length: RUNS }, (_, seed) => playWith(hand, id, settings, skill, seed + 1))
    const done = runs.filter((run) => run.phase === 'finished')
    const clean = done.filter((run) => run.falls === 0)
    const times = done.map((run) => run.timeMs).toSorted((a, b) => a - b)
    return {
        course: id,
        preset: label,
        skill,
        clean: clean.length / RUNS,
        finished: done.length / RUNS,
        falls: runs.reduce((sum, run) => sum + run.falls, 0) / RUNS,
        medianS: (times[Math.floor(times.length / 2)] ?? 0) / 1000,
        topSpeed: runs.reduce((sum, run) => sum + run.topSpeed, 0) / RUNS,
        bySection:
            runs[0]?.fallsBySection.map(
                (_, i) => runs.reduce((n, run) => n + (run.fallsBySection[i] ?? 0), 0) / RUNS,
            ) ?? [],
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

const SURF_PRESETS: PresetId[] = ['easy', 'cs16', 'source']
const COURSE_IDS: CourseId[] = ['first-light', 'long-water', 'open-hills']
const SKILL_IDS: SkillId[] = ['beginner', 'regular', 'expert']
process.stdout.write('| Course | Preset | Bot | Clean | Finished | Falls | Median s | Top speed | Falls by ramp |\n')
process.stdout.write('| --- | --- | --- | --- | --- | --- | --- | --- | --- |\n')
const rows: Row[] = []
/** `--touch` sends the same players again with thumbs. */
const HANDS: Hand[] = process.argv.includes('--touch') ? ['mouse', 'two thumbs', 'one thumb'] : ['mouse']
const onlyCourse = argument('course', '')
const onlyPreset = argument('preset', '')
for (const id of COURSE_IDS.filter((one) => onlyCourse === '' || one === onlyCourse)) {
    const presets: PresetId[] = id === 'open-hills' ? ['ski'] : SURF_PRESETS
    for (const preset of presets.filter((one) => onlyPreset === '' || one === onlyPreset)) {
        for (const skill of SKILL_IDS) {
            for (const hand of HANDS) {
                const label = hand === 'mouse' ? preset : `${preset}, ${hand}`
                const row = measure(id, clonePreset(preset), label, skill, hand)
                rows.push(row)
                print(row)
            }
        }
    }
}

/** Change one thing about a preset and send the regular bot down the real course. */
const whatIf = (preset: PresetId, changes: [string, (settings: Settings) => void][]): void => {
    // `--share 0/2` and `--share 1/2` do half the rows each, side by side.
    const [mine = 0, of = 1] = argument('share', '0/1').split('/').map(Number)
    for (const [label, change] of changes.filter((_, i) => i % of === mine)) {
        const settings = clonePreset(preset)
        change(settings)
        const row = measure('long-water', settings, `${preset}, ${label}`, 'regular')
        rows.push(row)
        print(row)
    }
}
const slide = (label: string, change: Partial<Settings['difficulty']>): [string, (settings: Settings) => void] => [
    label,
    (settings) => {
        Object.assign(settings.difficulty, change)
    },
]
const fault = (label: string, change: Partial<Faults>): [string, (settings: Settings) => void] => [
    label,
    (settings) => {
        Object.assign(settings.faults, change)
    },
]

if (process.argv.includes('--sliders')) {
    whatIf('source', [
        slide('as is', {}),
        slide('air 10', { airAccelerate: 10 }),
        slide('air 25', { airAccelerate: 25 }),
        slide('air 50', { airAccelerate: 50 }),
        slide('air 1000', { airAccelerate: 1000 }),
        slide('gravity 600', { gravity: 600 }),
        slide('gravity 1000', { gravity: 1000 }),
        slide('ramps 0.7 wide', { rampWidth: 0.7 }),
        slide('ramps 1.5 wide', { rampWidth: 1.5 }),
        slide('5 degrees flatter', { rampSteepnessDeg: -5 }),
        slide('5 degrees steeper', { rampSteepnessDeg: 5 }),
        slide('33 ticks', { tickHz: 33 }),
        slide('128 ticks', { tickHz: 128 }),
        slide('assist 0.5', { strafeAssist: 0.5 }),
        slide('assist 1', { strafeAssist: 1 }),
    ])
}
if (process.argv.includes('--faults')) {
    whatIf('source', [
        fault('no ramp bug', { rampBug: false }),
        fault('no landing luck', { landingLuck: false }),
        fault('no edge bug', { edgeBug: false }),
        fault('no quarter push', { quarterPush: false }),
        fault('no faults', { rampBug: false, landingLuck: false, edgeBug: false, quarterPush: false }),
        slide('air 12, 64 ticks', { airAccelerate: 12, tickHz: 64 }),
        [
            'air 12, 64 ticks, no quarter push',
            (settings) => {
                Object.assign(settings.difficulty, { airAccelerate: 12, tickHz: 64 })
                settings.faults.quarterPush = false
            },
        ],
    ])
    whatIf('cs16', [
        slide('air 10', { airAccelerate: 10 }),
        ...[60, 72, 101, 144, 250].map((fps): [string, (settings: Settings) => void] => [
            `${fps} frames a second`,
            (settings) => {
                settings.clientFps = fps
            },
        ]),
    ])
}
const out = argument('out', '')
if (out !== '') {
    writeFileSync(out, `${JSON.stringify(rows, null, 2)}\n`)
}
