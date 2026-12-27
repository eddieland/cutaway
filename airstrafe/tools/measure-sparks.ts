/**
 * What sparks do to the bot: `node tools/measure-sparks.ts guide|dare|flow [--runs 200] [--preset easy]`.
 * `--course` and `--skill` do one part of the table, so that parts can run side by side.
 */
import { createBot, SKILLS } from '../src/core/bot.ts'
import type { SkillId } from '../src/core/bot.ts'
import type { Course } from '../src/core/course.ts'
import type { Input } from '../src/core/move.ts'
import { makeCourse } from '../src/core/play.ts'
import type { CourseId } from '../src/core/play.ts'
import { createRun, createRunner } from '../src/core/run.ts'
import type { Run } from '../src/core/run.ts'
import { clonePreset, steppingOf } from '../src/core/settings.ts'
import type { PresetId, Settings } from '../src/core/settings.ts'
import { chase, createNovice, throughSparks } from '../src/core/spark-bot.ts'
import { collect, createHaul, laySparks } from '../src/core/sparks.ts'
import type { Haul, Spark, SparkUse } from '../src/core/sparks.ts'
import { createThumbBot, SMALL_PHONE } from '../src/input/thumb-bot.ts'

const argument = (name: string, fallback: string): string => {
    const at = process.argv.indexOf(`--${name}`)
    return at === -1 ? fallback : (process.argv[at + 1] ?? fallback)
}
const RUNS = Number(argument('runs', '200'))
const LIMIT_S = 240
/** Speed handed over with each spark. The game never does this: it is here to see what it would do. */
const gift = Number(argument('gift', '0'))
/** `mouse`, or `two` or `one` for that many thumbs on a small phone, whose misjudgment stays as it is. */
const hand = argument('hand', 'mouse')
const onlySkill = argument('skill', '')
const SKILL_IDS = (['beginner', 'regular', 'expert'] satisfies SkillId[]).filter(
    (one) => onlySkill === '' || one === onlySkill,
)
const COURSES: CourseId[] = ['first-light', 'long-water']

interface Played {
    run: Run
    haul: Haul
    /** Seconds of play from the first step. The run's own clock starts again after a fall on the first ramp. */
    seconds: number
    /** The same, when each section was first reached. */
    reached: number[]
}

const play = (course: Course, settings: Settings, sparks: readonly Spark[], bot: (run: Run) => Input): Played => {
    const run = createRun(course, settings)
    const step = createRunner(course, settings)
    const haul = createHaul(sparks, run)
    const reached = [0]
    const stepS = steppingOf(settings).wallMs / 1000
    const most = (LIMIT_S * 1000) / steppingOf(settings).wallMs
    while (run.phase !== 'finished' && run.tick < most) {
        step(run, bot(run))
        collect(sparks, haul, run)
        if (run.section >= reached.length) {
            reached.push(run.tick * stepS)
        }
        if (gift > 0 && haul.took !== -1) {
            const v = run.mover.velocity
            const more = 1 + gift / Math.hypot(v.x, v.y, v.z)
            v.x *= more
            v.y *= more
            v.z *= more
        }
    }
    if (run.phase === 'finished') {
        reached.push(run.tick * stepS)
    }
    return { run, haul, seconds: run.tick * stepS, reached }
}

const seeds = Array.from({ length: RUNS }, (_, i) => i + 1)
const mean = (of: readonly number[]): number => of.reduce((sum, one) => sum + one, 0) / Math.max(1, of.length)
const middle = (of: readonly number[]): number => of.toSorted((a, b) => a - b)[Math.floor(of.length / 2)] ?? 0
const percent = (share: number): string => `${Math.round(share * 100)}%`
const row = (...cells: (string | number)[]): void => {
    process.stdout.write(`| ${cells.map((one) => (typeof one === 'number' ? one.toFixed(2) : one)).join(' | ')} |\n`)
}
const sums = (played: readonly Played[], sparks: readonly Spark[]): (string | number)[] => {
    const done = played.filter(({ run }) => run.phase === 'finished')
    return [
        percent(done.filter(({ run }) => run.falls === 0).length / played.length),
        percent(done.length / played.length),
        mean(played.map(({ run }) => run.falls)),
        middle(done.map(({ seconds }) => seconds)),
        percent(mean(played.map(({ haul }) => haul.count / Math.max(1, sparks.length)))),
    ]
}

/**
 * A dare's cost shows on its own ramp and the next. Falls are counted as runs that fell there at all: a bot that falls
 * misjudges the ramp the same way again, so one stuck run could make up half of all falls.
 */
const fellNear = ({ run }: Played, section: number): boolean =>
    (run.fallsBySection[section] ?? 0) + (run.fallsBySection[section + 1] ?? 0) > 0
/**
 * Seed by seed, and only where both runs got through: the middle of what the detour cost. A fall that fewer than half
 * the runs have does not show in it, so read it next to the share that falls.
 */
const costNear = (tried: readonly Played[], safe: readonly Played[], section: number): number => {
    const through = ({ reached }: Played): number =>
        (reached[Math.min(section + 2, reached.length - 1)] ?? NaN) - (reached[section] ?? NaN)
    const done = ({ run, reached }: Played): boolean => run.phase === 'finished' || reached.length > section + 2
    return middle(
        tried.flatMap((one, i) => {
            const other = safe[i]
            return other !== undefined && done(one) && done(other) ? through(one) - through(other) : []
        }),
    )
}
const share = (played: readonly Played[], test: (one: Played) => boolean): number =>
    played.filter(test).length / played.length

const preset = argument('preset', 'easy') as PresetId
const settings = clonePreset(preset)
const use = (process.argv[2] ?? 'guide') as SparkUse
const only = argument('course', '')

for (const id of COURSES.filter((one) => only === '' || one === only)) {
    const course = makeCourse(id, settings)
    const sparks = laySparks(course, use)
    process.stdout.write(`\n${id}, ${preset}, ${use}: ${sparks.length} sparks, ${RUNS} runs a row\n\n`)
    const hold = (skill: SkillId, misjudge: number, seed: number, through: readonly Spark[]): ((run: Run) => Input) => {
        if (hand !== 'mouse') {
            // As in the game: only in Dare does the help for thumbs know of the sparks, whether the player goes or not.
            return createThumbBot(settings, skill, seed, {
                screen: SMALL_PHONE,
                oneThumb: hand === 'one',
                mindful: throughSparks(through),
                helped: throughSparks(use === 'dare' ? sparks : []),
            })
        }
        const { misjudgeUnits, ...rest } = SKILLS[skill]
        const bot = createBot({ ...rest, misjudgeUnits: misjudgeUnits * misjudge }, seed)
        return through.length === 0 ? bot : chase(bot, through)
    }
    const send = (skill: SkillId, misjudge: number, through: readonly Spark[]): Played[] =>
        seeds.map((seed) => play(course, settings, sparks, hold(skill, misjudge, seed, through)))
    if (use === 'guide') {
        row('Player', 'Steers by', 'Clean', 'Finished', 'Falls', 'Median s', 'Taken')
        row(...Array.from({ length: 7 }, () => '---'))
        for (const skill of SKILL_IDS) {
            row(skill, 'the ramp', ...sums(send(skill, 1, []), sparks))
            row(skill, 'sparks, misjudged as much', ...sums(send(skill, 1, sparks), sparks))
            if (hand === 'mouse') {
                row(skill, 'sparks, half the misjudgment', ...sums(send(skill, 0.5, sparks), sparks))
                row(skill, 'sparks, a quarter', ...sums(send(skill, 0.25, sparks), sparks))
            }
        }
        for (const [label, goals] of onlySkill === '' || onlySkill === 'novice'
            ? ([
                  ['rings', []],
                  ['sparks', sparks],
              ] as const)
            : []) {
            const played = seeds.map((seed) => play(course, settings, sparks, createNovice(goals, seed)))
            row('knows nothing', label, ...sums(played, sparks))
        }
    }
    if (use === 'dare') {
        row(
            'Bot',
            'Goes for',
            'Gets it',
            'Gets it on the safe line',
            'Runs that fall there',
            'Safe line',
            'Seconds more',
        )
        row(...Array.from({ length: 7 }, () => '---'))
        for (const skill of SKILL_IDS) {
            const safe = send(skill, 1, [])
            for (const [i, spark] of sparks.entries()) {
                const tried = send(skill, 1, [spark])
                row(
                    skill,
                    `${course.sections[spark.section]?.name ?? ''} (${spark.dare ?? ''})`,
                    percent(share(tried, ({ haul }) => haul.taken[i] === true)),
                    percent(share(safe, ({ haul }) => haul.taken[i] === true)),
                    percent(share(tried, (one) => fellNear(one, spark.section))),
                    percent(share(safe, (one) => fellNear(one, spark.section))),
                    costNear(tried, safe, spark.section),
                )
            }
            const all = send(skill, 1, sparks)
            const taken = (played: Played[]): string =>
                percent(mean(played.map(({ haul }) => haul.count / sparks.length)))
            const fell = ({ run }: Played): boolean => run.falls > 0
            const pairs = all.flatMap((one, i) => {
                const other = safe[i]
                const both = one.run.phase === 'finished' && other?.run.phase === 'finished'
                return both ? one.seconds - other.seconds : []
            })
            row(
                skill,
                'all',
                taken(all),
                taken(safe),
                percent(share(all, fell)),
                percent(share(safe, fell)),
                middle(pairs),
            )
        }
    }
    if (use === 'flow') {
        row(
            'Bot',
            'Steers by',
            'Clean',
            'Finished',
            'Falls',
            'Median s',
            'Taken',
            'Longest chain, median',
            'Best',
            'Whole course',
        )
        row(...Array.from({ length: 10 }, () => '---'))
        for (const skill of SKILL_IDS) {
            for (const [label, goals] of [
                ['the ramp', []],
                ['sparks', sparks],
            ] as const) {
                const played = send(skill, 1, goals)
                const longest = played.map(({ haul }) => haul.longest)
                row(
                    skill,
                    label,
                    ...sums(played, sparks),
                    String(middle(longest)),
                    String(Math.max(...longest)),
                    percent(longest.filter((one) => one === sparks.length).length / RUNS),
                )
            }
        }
    }
}
