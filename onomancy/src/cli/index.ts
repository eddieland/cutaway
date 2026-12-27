/**
 * Headless entry point. `pnpm sim --seed 42 --policy balanced --until-death`.
 *
 * Dispatches actions and prints state, month by month. No game logic lives
 * here: every number on the page came out of `reduce`.
 *
 * `--keyword` names the creature. It defaults to the harness's reference
 * keyword, so a run with no `--keyword` is the one the committed snapshots
 * were measured on and its numbers can be read against them directly.
 *
 * With `--play` it reads commands from stdin instead, dispatching each
 * through the portal and printing the portal's text render after every one.
 * That mode is a client like the web client is; this one is the sim's own
 * door, which is why `--keyword` is taken exactly as given here and a keyword
 * typed at the play prompt is canonicalised (ADR 0015).
 *
 * With `--generations` it drives a whole farm rather than one creature: each
 * creature runs to death, a disposition policy retires it, and the next one
 * arrives in the same month. Months stay on the farm's clock, so a succession
 * line is the only marker between one creature and the next; the per-creature
 * summaries date their ages from each arrival.
 */
import { parseArgs } from 'node:util'

import type { Content, RankId, StatId } from '@content/schema/index.ts'
import { STAT_IDS } from '@content/schema/index.ts'
import { loadContent } from '@content/validate.ts'
import { REFERENCE_KEYWORD } from '@harness/reference.ts'
import {
    chain,
    dispositionNames,
    dispositions,
    isDispositionName,
    isPolicyName,
    policies,
    policyNames,
} from '@policies/index.ts'
import type { DispositionName, Policy } from '@policies/index.ts'
import type { BattleLog, Origin, Regimen, State, TournamentResult } from '@sim/index.ts'
import { initialState, innateTechniques, narrateTournament, RANK_IDS, reduce, statTotal } from '@sim/index.ts'

import { nodeIo, play, startPlay } from './play.ts'

/** Every rank a creature can be promoted to: the ladder minus its bottom rung. */
const CLIMBABLE_RANKS: readonly RankId[] = RANK_IDS.slice(1)

interface MonthRecord {
    readonly month: number
    readonly regimen: Regimen
    readonly tournament: TournamentResult | null
    readonly food: string | null
    readonly stats: Record<StatId, number>
    readonly fatigue: number
    readonly stress: number
    readonly fullness: number
    readonly weight: number
    readonly lifespan: number
    readonly rank: RankId
    readonly money: number
    /** Technique ids this month taught, in the order they were learned. */
    readonly learned: readonly string[]
    /**
     * The narrated logs of a competing month's battles, one per battle fought.
     *
     * Derived on demand from the state the meet was entered from, never stored
     * (ADR 0011), and carried in `--json` alone: the text output prints no beat,
     * because the CLI is not a renderer.
     */
    readonly battles: readonly BattleLog[]
}

interface Summary {
    readonly lifetimeMonths: number
    readonly peakRank: RankId
    /** Age each rank above `E` was first held, or null for one never reached. */
    readonly promotionMonth: Readonly<Record<string, number | null>>
    readonly finalMoney: number
    readonly finalStatTotal: number
    /** The technique ids it knew at death, in the order it came to know them. */
    readonly techniques: readonly string[]
}

/** What one succession did. Printed between two creatures' month lines. */
interface Succession {
    readonly generation: number
    readonly legacy: string
    readonly keyword: string
    readonly breed: string
    readonly offspring: boolean
    readonly startingStatTotal: number
    readonly coaches: number
}

/** One creature's run within a farm. Ages are from its own arrival. */
interface Generation {
    readonly generation: number
    readonly arrivedAtMonth: number
    readonly origin: Origin
    readonly months: readonly MonthRecord[]
    readonly summary: Summary
}

interface Lifecycle {
    readonly seed: number
    readonly policy: string
    readonly keyword: string
    readonly origin: Origin
    readonly months: readonly MonthRecord[]
    readonly summary: Summary
    readonly disposition?: string
    readonly successions?: readonly Succession[]
    readonly generations?: readonly Generation[]
}

/**
 * One finished month: what was done with it, taken from the ledger before it
 * turned over, and the creature it left behind, taken from after. Reporting
 * the creature post-aging is what makes the last line of a run read
 * `lifespan 0`.
 */
function snapshotMonth(
    before: State,
    after: State,
    food: string | null,
    learned: readonly string[],
    battles: readonly BattleLog[],
): MonthRecord {
    return {
        month: before.month,
        regimen: before.ledger.regimen,
        tournament: before.ledger.tournament,
        food,
        stats: { ...after.creature.stats },
        fatigue: after.creature.fatigue,
        stress: after.creature.stress,
        fullness: after.creature.fullness,
        weight: after.creature.weight,
        lifespan: after.creature.lifespan,
        rank: after.creature.rank,
        money: after.money,
        learned,
        battles,
    }
}

/**
 * Runs one creature month by month, recording the state at each month's end --
 * after the regimen and the meal, before the calendar turns over -- so the
 * printed line describes the month it is labelled with.
 *
 * Month labels are the farm's clock; the summary's ages are this creature's
 * own. For the farm's first creature the two coincide, which is why a
 * single-creature run reads exactly as it did before farms existed.
 */
function driveCreature(
    start: State,
    policy: Policy,
    maxMonths: number,
    content: Content,
): { readonly generation: Generation; readonly state: State } {
    const arrivedAtMonth = start.month
    let state = start
    const months: MonthRecord[] = []
    let food: string | null = null
    let learned: string[] = []
    let battles: readonly BattleLog[] = []

    // Rank is watched between reductions: the state says which rank a creature
    // holds, never the month it earned it.
    const promotionMonth: Record<string, number | null> = {}
    for (const rank of CLIMBABLE_RANKS) {
        promotionMonth[rank] = null
    }

    while (state.creature.lifespan > 0 && state.month - arrivedAtMonth < maxMonths) {
        const action = policy(state, content)
        if (action.type === 'feed') {
            food = action.food
        }
        // Narrated from the state the meet is entered from, and before it is:
        // the log is a function of that state and this action (ADR 0011).
        if (action.type === 'enter_tournament') {
            battles = narrateTournament(state, action, content)
        }

        const next = reduce(state, action, content)
        if (next === state) {
            throw new Error(`sim: policy stalled at month ${String(state.month)}`)
        }
        if (next.creature.rank !== state.creature.rank) {
            promotionMonth[next.creature.rank] = next.month - arrivedAtMonth
        }
        // What the month taught is the difference between the two lists, which
        // the CLI observes the same way it observes a promotion.
        if (next.creature.techniques.length > state.creature.techniques.length) {
            learned.push(...next.creature.techniques.slice(state.creature.techniques.length))
        }

        if (action.type === 'advance_month') {
            months.push(snapshotMonth(state, next, food, learned, battles))
            food = null
            learned = []
            battles = []
        }
        state = next
    }

    return {
        generation: {
            generation: start.generation,
            arrivedAtMonth,
            origin: start.creature.origin,
            months,
            summary: {
                lifetimeMonths: state.month - arrivedAtMonth,
                peakRank: state.creature.rank,
                promotionMonth,
                finalMoney: state.money,
                finalStatTotal: statTotal(state.creature.stats),
                techniques: state.creature.techniques,
            },
        },
        state,
    }
}

/** One creature, from the shrine to its death or to `maxMonths`. */
function drive(
    policy: Policy,
    policyName: string,
    seed: number,
    keyword: string,
    maxMonths: number,
    content: Content,
): Lifecycle {
    const start = initialState(seed, keyword, content)
    const { generation } = driveCreature(start, policy, maxMonths, content)

    return {
        seed,
        policy: policyName,
        keyword,
        origin: start.creature.origin,
        months: generation.months,
        summary: generation.summary,
    }
}

/**
 * A whole farm: `count` creatures in a line, each run to death, each but the
 * last succeeded by the disposition. `--years` and `--until-death` do not
 * apply -- a chain is defined by its creatures, not by its calendar.
 */
function driveFarm(
    raisingName: string,
    dispositionName: DispositionName,
    seed: number,
    keyword: string,
    count: number,
    content: Content,
): Lifecycle {
    const raising = policies[raisingName as keyof typeof policies]
    const policy = chain(raising, dispositions[dispositionName])

    let state = initialState(seed, keyword, content)
    const origin = state.creature.origin
    const generations: Generation[] = []
    const successions: Succession[] = []
    const months: MonthRecord[] = []

    for (let index = 0; index < count; index += 1) {
        const run = driveCreature(state, policy, Number.POSITIVE_INFINITY, content)
        generations.push(run.generation)
        months.push(...run.generation.months)
        state = run.state
        if (index === count - 1) {
            break
        }

        const action = policy(state, content)
        const next = reduce(state, action, content)
        if (next === state || action.type !== 'succeed') {
            throw new Error(`sim: disposition stalled at month ${String(state.month)}`)
        }
        state = next
        successions.push({
            generation: state.generation,
            legacy: action.legacy,
            keyword: state.creature.origin.keyword,
            breed: state.creature.origin.breed,
            offspring: action.legacy === 'offspring',
            startingStatTotal: statTotal(state.creature.stats),
            coaches: state.coaches.length,
        })
    }

    const last = generations.at(-1)
    if (last === undefined) {
        throw new Error('sim: --generations must be at least 1')
    }

    return {
        seed,
        policy: raisingName,
        keyword,
        origin,
        disposition: dispositionName,
        months,
        summary: last.summary,
        successions,
        generations,
    }
}

/** `won 2` / `lost 1` / `-`: the result and how far the bracket got. */
function formatResult(result: TournamentResult | null): string {
    if (result === null) {
        return '-'
    }
    return `${result.won ? 'won' : 'lost'} ${String(result.roundsWon)}`
}

/**
 * `compete:ward` on a month spent in the ring, and the bare regimen on any
 * other. The stance is what the creature fought in; nothing else about the
 * battle reaches the text output.
 */
function formatRegimen(record: MonthRecord): string {
    const stance = record.tournament?.stance
    return stance === undefined ? record.regimen : `${record.regimen}:${stance}`
}

function formatMonth(record: MonthRecord): string {
    const stats = STAT_IDS.map((stat) => `${stat} ${String(record.stats[stat]).padStart(3)}`).join('  ')
    return [
        `month ${String(record.month).padStart(3)}`,
        formatRegimen(record).padEnd(14),
        formatResult(record.tournament).padEnd(6),
        (record.food ?? '-').padEnd(12),
        stats,
        `fat ${String(record.fatigue).padStart(3)}`,
        `str ${String(record.stress).padStart(3)}`,
        `ful ${String(record.fullness).padStart(3)}`,
        `wgt ${String(record.weight).padStart(3)}`,
        `life ${String(record.lifespan).padStart(3)}`,
        `rank ${record.rank}`,
        `money ${String(record.money).padStart(5)}`,
        `learned ${record.learned.length === 0 ? '-' : record.learned.join(',')}`,
    ].join('  ')
}

function formatSummary(summary: Summary): string {
    const promotions = CLIMBABLE_RANKS.map(
        (rank) => `${rank} ${summary.promotionMonth[rank] === null ? '-' : String(summary.promotionMonth[rank])}`,
    ).join(' ')
    return [
        `summary: lifetimeMonths ${String(summary.lifetimeMonths)}`,
        `peakRank ${summary.peakRank}`,
        `promoted ${promotions}`,
        `finalMoney ${String(summary.finalMoney)}`,
        `finalStatTotal ${String(summary.finalStatTotal)}`,
        `techniques ${summary.techniques.length === 0 ? '-' : summary.techniques.join(',')}`,
    ].join('  ')
}

/**
 * The line between two creatures: what the farm kept, what arrived, and what
 * it arrived with. The only marker in the month lines that a creature changed.
 */
function formatSuccession(succession: Succession): string {
    return [
        `succession: generation ${String(succession.generation)}`,
        `legacy ${succession.legacy}`,
        `keyword ${JSON.stringify(succession.keyword)}`,
        `breed ${succession.breed}`,
        `offspring ${String(succession.offspring)}`,
        `startingStatTotal ${String(succession.startingStatTotal)}`,
        `coaches ${String(succession.coaches)}`,
    ].join('  ')
}

/** One row per creature: how high it got, how fast, and how strong it ended. */
function formatGenerationRow(generation: Generation): string {
    const summary = generation.summary
    const ageAtPeak = summary.promotionMonth[summary.peakRank]
    return [
        `generation ${String(generation.generation)}`,
        `arrived ${String(generation.arrivedAtMonth)}`,
        `peakRank ${summary.peakRank}`,
        `ageAtPeak ${ageAtPeak === null || ageAtPeak === undefined ? '0' : String(ageAtPeak)}`,
        `finalStatTotal ${String(summary.finalStatTotal)}`,
    ].join('  ')
}

function integer(raw: string, label: string): number {
    const value = Number(raw)
    if (!Number.isSafeInteger(value)) {
        throw new TypeError(`sim: --${label} must be an integer, got '${raw}'`)
    }
    return value
}

/**
 * What the shrine read: the keyword, the version that read it, and every
 * number the reading decided. Printed before the first month, because every
 * line after it follows from this one.
 *
 * The keyword is JSON-quoted so a trailing space, an empty keyword, and a
 * keyword of only whitespace all read as themselves. They are all admissible,
 * and they are all different creatures.
 */
function formatOrigin(origin: Origin, content: Content): string {
    const innate = innateTechniques(origin.breed, content)
    const base = STAT_IDS.map((stat) => `${stat} ${String(origin.base[stat])}`).join(' ')
    const affinity = STAT_IDS.map((stat) => `${stat} ${String(origin.affinity[stat])}`).join(' ')
    return [
        `origin: keyword ${JSON.stringify(origin.keyword)}`,
        `shrine ${String(origin.version)}`,
        `breed ${origin.breed}`,
        `base [${base}]`,
        `affinity [${affinity}]`,
        `lifespan ${String(origin.lifespanMonths)}`,
        `techniques ${innate.length === 0 ? '-' : innate.join(',')}`,
    ].join('  ')
}

/** The month lines, the summary, and nothing else: a single-creature run. */
function printLifecycle(lifecycle: Lifecycle, content: Content): void {
    console.log(`seed ${String(lifecycle.seed)}  policy ${lifecycle.policy}`)
    console.log(formatOrigin(lifecycle.origin, content))
    for (const record of lifecycle.months) {
        console.log(formatMonth(record))
    }
    console.log(formatSummary(lifecycle.summary))
}

/**
 * The same, generation by generation: each creature's months, then its own
 * summary, with a succession line where one creature gave way to the next,
 * and a table of the whole line at the end.
 */
function printFarm(lifecycle: Lifecycle, content: Content): void {
    const generations = lifecycle.generations ?? []
    const successions = lifecycle.successions ?? []

    console.log(
        `seed ${String(lifecycle.seed)}  policy ${lifecycle.policy}  disposition ${lifecycle.disposition ?? '-'}`,
    )
    console.log(formatOrigin(lifecycle.origin, content))

    for (const [index, generation] of generations.entries()) {
        for (const record of generation.months) {
            console.log(formatMonth(record))
        }
        console.log(formatSummary(generation.summary))
        const succession = successions[index]
        if (succession !== undefined) {
            console.log(formatSuccession(succession))
        }
    }

    for (const generation of generations) {
        console.log(formatGenerationRow(generation))
    }
}

async function main(): Promise<number> {
    const { values } = parseArgs({
        options: {
            seed: { type: 'string', default: '1' },
            policy: { type: 'string', default: 'balanced' },
            years: { type: 'string', default: '6' },
            'until-death': { type: 'boolean', default: false },
            generations: { type: 'string' },
            disposition: { type: 'string', default: 'coach-then-combine' },
            keyword: { type: 'string', default: REFERENCE_KEYWORD },
            json: { type: 'boolean', default: false },
            play: { type: 'boolean', default: false },
            load: { type: 'string' },
        },
    })

    // Play mode is a client of the portal; headless mode is the sim's door.
    // They share the flags, the content load, and the exit codes, and nothing
    // else: the contract of a headless run does not change because this exists.
    if (values.play) {
        const content = loadContent()
        const seed = integer(values.seed, 'seed')
        await play(
            startPlay(
                values.load === undefined
                    ? { seed, keyword: values.keyword }
                    : { seed, keyword: values.keyword, load: values.load },
                content,
                nodeIo,
            ),
            nodeIo,
        )
        return 0
    }

    if (!isPolicyName(values.policy)) {
        console.error(`sim: unknown policy '${values.policy}'. Available: ${policyNames.join(', ')}`)
        return 1
    }
    if (!isDispositionName(values.disposition)) {
        console.error(`sim: unknown disposition '${values.disposition}'. Available: ${dispositionNames.join(', ')}`)
        return 1
    }

    const seed = integer(values.seed, 'seed')
    const content = loadContent()
    // Any string is a keyword, the empty one included: there is nothing to
    // validate here, and a rule about what a keyword may look like would be a
    // client's canonicalisation, which the sim deliberately does not have.

    // A chain is defined by its creatures, so --years and --until-death have
    // nothing to say about it and are ignored rather than reinterpreted.
    if (values.generations !== undefined) {
        const count = integer(values.generations, 'generations')
        if (count < 1) {
            throw new Error(`sim: --generations must be at least 1, got '${values.generations}'`)
        }

        const farm = driveFarm(values.policy, values.disposition, seed, values.keyword, count, content)
        if (values.json) {
            console.log(JSON.stringify(farm, null, 2))
            return 0
        }
        printFarm(farm, content)
        return 0
    }

    const years = integer(values.years, 'years')
    if (years <= 0) {
        throw new Error(`sim: --years must be positive, got '${values.years}'`)
    }

    // --until-death wins if both are given.
    const maxMonths = values['until-death'] ? Number.POSITIVE_INFINITY : years * content.tuning.calendar.monthsPerYear

    const lifecycle = drive(policies[values.policy], values.policy, seed, values.keyword, maxMonths, content)

    if (values.json) {
        console.log(JSON.stringify(lifecycle, null, 2))
        return 0
    }

    printLifecycle(lifecycle, content)
    return 0
}

try {
    process.exitCode = await main()
} catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
}
