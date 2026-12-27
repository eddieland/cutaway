/**
 * Entry point for the balance harness. `pnpm harness --runs 5000`.
 *
 * Two modes, both on by default:
 *
 * - `single` runs every raising policy over the same seed set and writes
 *   `snapshots/raising-loop.json`. One creature per run.
 * - `chained` runs every disposition over the same seed set, each farm raising
 *   `--generations` creatures in a line under `balanced`, and writes
 *   `snapshots/generations/chained-runs.json`. This is the one that can say
 *   whether the prestige ratchet does anything.
 *
 * Each mode prints one line per design assertion and the process exits
 * non-zero if any assertion in either file failed. Snapshots are written
 * either way: a failing balance point is still a balance point, and the diff
 * is how you read it (ADR 0004).
 */
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { parseArgs } from 'node:util'

import type { Content } from '@content/schema/index.ts'
import { loadContent } from '@content/validate.ts'
import type { DispositionName, PolicyName } from '@policies/index.ts'
import { chain, dispositionNames, dispositions, isPolicyName, policies, policyNames } from '@policies/index.ts'
import { consultShrine, rankIndex, SHRINE_VERSION } from '@sim/index.ts'

import type {
    AssertionResult,
    ChainedSamples,
    GenerationDistributions,
    AccessDelta,
    ClassShare,
    FloorShare,
    UniformitySample,
} from './assertions.ts'
import {
    accessDifferentiationAssertions,
    ceilingSpreadAssertions,
    classLivenessAssertions,
    chainedMoneyBoundAssertions,
    contrarianShareAssertions,
    controlAssertions,
    decelerationAssertions,
    dominanceAssertions,
    moneyBoundAssertions,
    rankProgressionAssertions,
    floorShareAssertions,
    ratchetClimbAssertions,
    tradeOffAssertions,
    uniformityAssertions,
} from './assertions.ts'
import { runBreeds } from './breeds.ts'
import { runCharacter } from './character.ts'
import type { GenerationResult } from './generations.ts'
import { farmStartMonth, runFarm } from './generations.ts'
import { REFERENCE_KEYWORD } from './reference.ts'
import { CLIMBABLE_RANKS, runLifecycle } from './run.ts'
import type { Summary } from './stats.ts'
import { cliffsDelta, summarize } from './stats.ts'
import type { AccessCell, Corner, KeywordRuns, PlayBlock, PolicyRuns } from './sweep.ts'
import {
    bestOrFirst,
    breedCounts,
    CADENCES,
    chiSquareMilli,
    classOfStanceName,
    decidedBest,
    floorShare,
    focusNames,
    hashSample,
    noiseFloor,
    originSummary,
    pairShare,
    playBlock,
    REFERENCE_CADENCE,
    runAccessCells,
    runCorners,
    runKeyword,
    shortSample,
    stanceNames,
    sweepPolicies,
    sweepSample,
} from './sweep.ts'

const SNAPSHOT_VERSION = 4
const SNAPSHOT_FILE = 'raising-loop.json'
const CHAINED_SNAPSHOT_VERSION = 3
const CHAINED_SNAPSHOT_FILE = join('generations', 'chained-runs.json')
const SWEEP_SNAPSHOT_VERSION = 3
const SWEEP_SNAPSHOT_FILE = join('shrine', 'keyword-sweep.json')
const CHARACTER_SNAPSHOT_VERSION = 1
const CHARACTER_SNAPSHOT_FILE = join('character', 'character.json')
const BREEDS_SNAPSHOT_VERSION = 1
const BREEDS_SNAPSHOT_FILE = join('breeds', 'breeds.json')
const DEFAULT_RUNS = 5000
const DEFAULT_CHAIN_RUNS = 2000
const DEFAULT_GENERATIONS = 9
const DEFAULT_KEYWORDS = 100
const DEFAULT_KEYWORD_RUNS = 40
/**
 * How many seeds an access cell gets for each one a keyword gets. The row
 * reads one delta per breed and takes the smallest, so it has no population to
 * average over. At 40 seeds the same content read anywhere from 0.31 to 0.65
 * on the harness seed alone, which is a reading of the seed (ADR 0017).
 */
const ACCESS_SEEDS_PER_RUN = 5
/**
 * How many keywords the character mode takes for each one of the sweep. Its rows are shares of the keywords, and one
 * hundred of them read the harness seed more than the content.
 */
const CHARACTER_KEYWORDS_PER_KEYWORD = 3
/** Seeds per cell of the habit grid. It has six cells for each habit and breed. */
const DEFAULT_HABIT_RUNS = 100
/** Seeds for each way to raise each breed's centre. */
const DEFAULT_BREED_RUNS = 100
const DEFAULT_HASH_SAMPLES = 100000
const DEFAULT_SEED = 1
const MILLI = 1000

/** The raising policy every chained farm is driven by. */
const CHAINED_RAISING_POLICY: PolicyName = 'balanced'

const MODES = ['single', 'chained', 'sweep', 'character', 'breeds', 'all'] as const
type Mode = (typeof MODES)[number]

function isMode(name: string): name is Mode {
    return (MODES as readonly string[]).includes(name)
}

/** The rank the design assertion measures reach to: the top of the ladder. */
const TOP_RANK = CLIMBABLE_RANKS.at(-1) ?? 'A'

interface PolicySample {
    readonly lifetimeMonths: number[]
    readonly peakRank: number[]
    readonly finalMoney: number[]
    readonly finalStatTotal: number[]
    /** How many techniques the creature knew at death, one entry per run. */
    readonly techniquesKnown: number[]
    /** Months at which each rank above `E` was first held, over the runs that got there. */
    readonly promotion: Record<string, number[]>
    /** Runs that knew each technique at death, keyed by id, in content order. */
    readonly learned: Record<string, number>
    /** Worst `finalMoney - lifetimeMonths * boundPerMonth` seen under this policy. */
    readonly worstOverrun: number
}

interface MetricSummaries {
    readonly lifetimeMonths: Summary
    readonly peakRank: Summary
    readonly finalMoney: Summary
    readonly finalStatTotal: Summary
    readonly techniquesKnown: Summary
    readonly promotion: Record<string, Summary | null>
    /** Share of runs, in thousandths, that knew each technique at death. */
    readonly learned: Record<string, number>
}

interface Snapshot {
    readonly version: number
    readonly seed: number
    readonly runs: number
    /** The keyword every run in this file was seated from. */
    readonly keyword: string
    readonly shrineVersion: number
    readonly tuningVersion: number
    readonly policies: Record<string, MetricSummaries>
    readonly comparisons: Record<string, Record<string, number>>
    readonly assertions: readonly AssertionResult[]
}

function sample(name: PolicyName, seed: number, keyword: string, runs: number, content: Content): PolicySample {
    const lifetimeMonths: number[] = []
    const peakRank: number[] = []
    const finalMoney: number[] = []
    const finalStatTotal: number[] = []
    const techniquesKnown: number[] = []
    const promotion: Record<string, number[]> = {}
    for (const rank of CLIMBABLE_RANKS) {
        promotion[rank] = []
    }
    const learned: Record<string, number> = {}
    for (const technique of content.techniques) {
        learned[technique.id] = 0
    }
    let worstOverrun = Number.NEGATIVE_INFINITY

    for (let i = 0; i < runs; i += 1) {
        const result = runLifecycle(policies[name], seed + i, keyword, content, name)
        lifetimeMonths.push(result.lifetimeMonths)
        peakRank.push(result.peakRank)
        finalMoney.push(result.finalMoney)
        finalStatTotal.push(result.finalStatTotal)
        techniquesKnown.push(result.techniquesKnown.length)
        for (const id of result.techniquesKnown) {
            if (Object.hasOwn(learned, id)) {
                learned[id] = (learned[id] ?? 0) + 1
            }
        }

        for (const rank of CLIMBABLE_RANKS) {
            const month = result.promotionMonth[rank]
            if (month !== null && month !== undefined) {
                promotion[rank]?.push(month)
            }
        }

        const overrun = result.finalMoney - result.lifetimeMonths * content.tuning.money.boundPerMonth
        if (overrun > worstOverrun) {
            worstOverrun = overrun
        }
    }

    return {
        lifetimeMonths,
        peakRank,
        finalMoney,
        finalStatTotal,
        techniquesKnown,
        promotion,
        learned,
        worstOverrun,
    }
}

function positiveInt(raw: string, label: string): number {
    const value = Number(raw)
    if (!Number.isSafeInteger(value) || value <= 0) {
        throw new Error(`harness: --${label} must be a positive integer, got '${raw}'`)
    }
    return value
}

function integer(raw: string, label: string): number {
    const value = Number(raw)
    if (!Number.isSafeInteger(value)) {
        throw new TypeError(`harness: --${label} must be an integer, got '${raw}'`)
    }
    return value
}

/** A rank nobody reached has no distribution to summarize, and says so. */
function promotionSummaries(taken: PolicySample): Record<string, Summary | null> {
    const summaries: Record<string, Summary | null> = {}
    for (const rank of CLIMBABLE_RANKS) {
        const months = taken.promotion[rank] ?? []
        summaries[rank] = months.length === 0 ? null : summarize(months)
    }
    return summaries
}

/**
 * The share of runs that knew each technique at death, in thousandths, in
 * content order. An innate one the reference creature's breed lists reads
 * 1000 and one no breed of its reads 0, which is what makes the block a check
 * on the harness as well as a reading of the player.
 */
function learnedShares(taken: PolicySample, content: Content): Record<string, number> {
    const total = taken.techniquesKnown.length
    const shares: Record<string, number> = {}
    for (const technique of content.techniques) {
        const count = taken.learned[technique.id] ?? 0
        shares[technique.id] = total === 0 ? 0 : Math.trunc((count * MILLI) / total)
    }
    return shares
}

function summarizePolicy(taken: PolicySample, content: Content): MetricSummaries {
    return {
        lifetimeMonths: summarize(taken.lifetimeMonths),
        peakRank: summarize(taken.peakRank),
        finalMoney: summarize(taken.finalMoney),
        finalStatTotal: summarize(taken.finalStatTotal),
        techniquesKnown: summarize(taken.techniquesKnown),
        promotion: promotionSummaries(taken),
        learned: learnedShares(taken, content),
    }
}

/** Share of runs whose peak rank is the top of the ladder, in thousandths. */
function reachedTopRank(taken: PolicySample): number {
    const top = rankIndex(TOP_RANK)
    const reached = taken.peakRank.filter((rank) => rank >= top).length
    return Math.trunc((reached * MILLI) / taken.peakRank.length)
}

/** Keys are written in a fixed order so the diff reads the same way every time. */
function buildSnapshot(
    seed: number,
    runs: number,
    keyword: string,
    content: Content,
    samples: ReadonlyMap<PolicyName, PolicySample>,
): Snapshot {
    const summaries: Record<string, MetricSummaries> = {}
    for (const name of [...samples.keys()].toSorted()) {
        const taken = samples.get(name)
        if (taken === undefined) {
            continue
        }
        summaries[name] = summarizePolicy(taken, content)
    }

    const trainHeavy = samples.get('train-heavy')
    const restHeavy = samples.get('rest-heavy')
    const balanced = samples.get('balanced')
    if (trainHeavy === undefined || restHeavy === undefined || balanced === undefined) {
        throw new Error('harness: the design assertions need all three policies')
    }

    const deltas = {
        lifetimeDelta: cliffsDelta(trainHeavy.lifetimeMonths, restHeavy.lifetimeMonths),
        peakRankDelta: cliffsDelta(trainHeavy.peakRank, restHeavy.peakRank),
        statTotalDelta: cliffsDelta(trainHeavy.finalStatTotal, restHeavy.finalStatTotal),
    }

    const worstOverrun = Math.max(...[...samples.values()].map((taken) => taken.worstOverrun))

    return {
        version: SNAPSHOT_VERSION,
        seed,
        runs,
        keyword,
        shrineVersion: SHRINE_VERSION,
        tuningVersion: content.tuning.version,
        policies: summaries,
        comparisons: {
            // Cliff's delta of train-heavy against rest-heavy, in thousandths.
            'train-heavy-vs-rest-heavy': {
                lifetimeMonths: deltas.lifetimeDelta,
                peakRank: deltas.peakRankDelta,
                finalStatTotal: deltas.statTotalDelta,
            },
        },
        assertions: [
            ...tradeOffAssertions(deltas),
            ...rankProgressionAssertions(reachedTopRank(balanced)),
            ...moneyBoundAssertions({ worstOverrun, initial: content.tuning.money.initial }),
        ],
    }
}

// ---------------------------------------------------------------------------
// Chained mode: one farm, several creatures, one disposition.
// ---------------------------------------------------------------------------

/** One generation of one disposition, as sampled. Arrays, one entry per farm. */
interface GenerationSample {
    readonly lifetimeMonths: number[]
    readonly peakRank: number[]
    readonly monthsToPeak: number[]
    readonly monthsBeyondFloor: number[]
    readonly climbOrder: number[]
    readonly finalStatTotal: number[]
    readonly finalMoney: number[]
    readonly coachesAtArrival: number[]
    /** How many techniques the creature knew at death, one entry per farm. */
    readonly techniquesKnown: number[]
    /** Ages at which each rank above `E` was first held, over the creatures that got there. */
    readonly promotion: Record<string, number[]>
    offspring: number
    capHit: number
    perfectClimb: number
}

interface DispositionSample {
    readonly generations: GenerationSample[]
    /** Worst `finalMoney - farmMonthAtDeath * boundPerMonth` over every creature. */
    worstOverrun: number
}

interface GenerationSummaries {
    readonly count: number
    readonly lifetimeMonths: Summary
    readonly peakRank: Summary
    readonly monthsToPeak: Summary
    /** Months past the calendar's floor for that peak rank. 0 is a perfect climb. */
    readonly monthsBeyondFloor: Summary
    readonly finalStatTotal: Summary
    readonly finalMoney: Summary
    readonly coachesAtArrival: Summary
    readonly techniquesKnown: Summary
    readonly promotion: Record<string, Summary | null>
    /** Thousandths of this generation that arrived as an offspring. */
    readonly offspring: number
    /** Thousandths with any stat at `stats.cap` at death. */
    readonly capHit: number
    /** Thousandths that held the top rank no later than the calendar's floor age. */
    readonly perfectClimb: number
}

/** One generation against the one before it, under the same disposition. */
interface Increment {
    readonly generation: number
    readonly climbOrder: number
    readonly finalStatTotal: number
    readonly medianStatTotalDiff: number
}

/** One disposition against another, generation by generation. */
interface Comparison {
    readonly generation: number
    readonly climbOrder: number
    readonly finalStatTotal: number
    readonly medianStatTotalDiff: number
}

interface ChainedSnapshot {
    readonly version: number
    readonly seed: number
    readonly chainRuns: number
    readonly generations: number
    readonly raisingPolicy: string
    /** The keyword every farm in this file was seated from. */
    readonly keyword: string
    readonly shrineVersion: number
    readonly tuningVersion: number
    readonly dispositions: Record<
        string,
        { readonly generations: readonly GenerationSummaries[]; readonly increments: readonly Increment[] }
    >
    readonly comparisons: Record<string, readonly Comparison[]>
    readonly assertions: readonly AssertionResult[]
}

function emptyGenerationSample(): GenerationSample {
    const promotion: Record<string, number[]> = {}
    for (const rank of CLIMBABLE_RANKS) {
        promotion[rank] = []
    }
    return {
        lifetimeMonths: [],
        peakRank: [],
        monthsToPeak: [],
        monthsBeyondFloor: [],
        climbOrder: [],
        finalStatTotal: [],
        finalMoney: [],
        coachesAtArrival: [],
        techniquesKnown: [],
        promotion,
        offspring: 0,
        capHit: 0,
        perfectClimb: 0,
    }
}

function record(into: GenerationSample, result: GenerationResult): void {
    into.lifetimeMonths.push(result.lifetimeMonths)
    into.peakRank.push(result.peakRank)
    into.monthsToPeak.push(result.monthsToPeak)
    into.monthsBeyondFloor.push(result.monthsBeyondFloor)
    into.climbOrder.push(result.climbOrder)
    into.finalStatTotal.push(result.finalStatTotal)
    into.finalMoney.push(result.finalMoney)
    into.coachesAtArrival.push(result.coachesAtArrival)
    into.techniquesKnown.push(result.techniquesKnown.length)
    for (const rank of CLIMBABLE_RANKS) {
        const age = result.promotionAge[rank]
        if (age !== null && age !== undefined) {
            into.promotion[rank]?.push(age)
        }
    }
    if (result.offspring) {
        into.offspring += 1
    }
    if (result.capHit) {
        into.capHit += 1
    }
    if (result.perfectClimb) {
        into.perfectClimb += 1
    }
}

/**
 * `chainRuns` farms under one disposition, on seeds `seed + i`. Every
 * disposition gets the same seed set, so a comparison between two of them
 * isolates the disposition and nothing else.
 */
function sampleChained(
    name: DispositionName,
    seed: number,
    keyword: string,
    chainRuns: number,
    generations: number,
    content: Content,
): DispositionSample {
    const policy = chain(policies[CHAINED_RAISING_POLICY], dispositions[name])
    const perGeneration = Array.from({ length: generations }, emptyGenerationSample)
    let worstOverrun = Number.NEGATIVE_INFINITY

    for (let run = 0; run < chainRuns; run += 1) {
        // Each farm opens in the month its seed puts it in. A creature outlives
        // the year by a few months, so a chain started in a fixed month puts
        // every generation N at the same calendar phase in every farm, and the
        // phase then reads as a ratchet effect. Spreading the sample decorrelates
        // the two (ADR 0012).
        const line = runFarm(
            policy,
            seed + run,
            keyword,
            content,
            generations,
            name,
            farmStartMonth(seed + run, content),
        )
        for (const result of line) {
            const into = perGeneration[result.generation]
            if (into === undefined) {
                continue
            }
            record(into, result)

            const overrun = result.finalMoney - result.farmMonthAtDeath * content.tuning.money.boundPerMonth
            if (overrun > worstOverrun) {
                worstOverrun = overrun
            }
        }
    }

    return { generations: perGeneration, worstOverrun }
}

function share(count: number, total: number): number {
    return total === 0 ? 0 : Math.trunc((count * MILLI) / total)
}

function summarizeGeneration(taken: GenerationSample): GenerationSummaries {
    const count = taken.finalStatTotal.length
    const promotion: Record<string, Summary | null> = {}
    for (const rank of CLIMBABLE_RANKS) {
        const ages = taken.promotion[rank] ?? []
        promotion[rank] = ages.length === 0 ? null : summarize(ages)
    }

    return {
        count,
        lifetimeMonths: summarize(taken.lifetimeMonths),
        peakRank: summarize(taken.peakRank),
        monthsToPeak: summarize(taken.monthsToPeak),
        monthsBeyondFloor: summarize(taken.monthsBeyondFloor),
        finalStatTotal: summarize(taken.finalStatTotal),
        finalMoney: summarize(taken.finalMoney),
        coachesAtArrival: summarize(taken.coachesAtArrival),
        techniquesKnown: summarize(taken.techniquesKnown),
        promotion,
        offspring: share(taken.offspring, count),
        capHit: share(taken.capHit, count),
        perfectClimb: share(taken.perfectClimb, count),
    }
}

/** What the assertions see: distributions and shares, nothing else. */
function distributions(taken: DispositionSample): readonly GenerationDistributions[] {
    return taken.generations.map((generation) => ({
        climbOrder: generation.climbOrder,
        finalStatTotal: generation.finalStatTotal,
        perfectClimb: share(generation.perfectClimb, generation.finalStatTotal.length),
        capHit: share(generation.capHit, generation.finalStatTotal.length),
    }))
}

function increments(taken: DispositionSample): readonly Increment[] {
    const rows: Increment[] = []
    for (let generation = 1; generation < taken.generations.length; generation += 1) {
        const now = taken.generations[generation]
        const before = taken.generations[generation - 1]
        if (now === undefined || before === undefined) {
            continue
        }
        rows.push({
            generation,
            climbOrder: cliffsDelta(now.climbOrder, before.climbOrder),
            finalStatTotal: cliffsDelta(now.finalStatTotal, before.finalStatTotal),
            medianStatTotalDiff: summarize(now.finalStatTotal).p50 - summarize(before.finalStatTotal).p50,
        })
    }
    return rows
}

/** The pairs the snapshot reports. The assertions read a subset of them. */
const COMPARISON_PAIRS: readonly (readonly [DispositionName, DispositionName])[] = [
    ['always-coach', 'always-combine'],
    ['coach-then-combine', 'always-coach'],
    ['coach-then-combine', 'always-combine'],
    ['always-coach', 'no-ratchet'],
    ['always-combine', 'no-ratchet'],
    ['coach-then-combine', 'no-ratchet'],
]

function compare(a: DispositionSample, b: DispositionSample): readonly Comparison[] {
    const rows: Comparison[] = []
    const span = Math.min(a.generations.length, b.generations.length)
    for (let generation = 0; generation < span; generation += 1) {
        const left = a.generations[generation]
        const right = b.generations[generation]
        if (left === undefined || right === undefined) {
            continue
        }
        rows.push({
            generation,
            climbOrder: cliffsDelta(left.climbOrder, right.climbOrder),
            finalStatTotal: cliffsDelta(left.finalStatTotal, right.finalStatTotal),
            medianStatTotalDiff: summarize(left.finalStatTotal).p50 - summarize(right.finalStatTotal).p50,
        })
    }
    return rows
}

/** Keys are written in a fixed order so the diff reads the same way every time. */
function buildChainedSnapshot(
    seed: number,
    chainRuns: number,
    generations: number,
    keyword: string,
    content: Content,
    samples: ReadonlyMap<DispositionName, DispositionSample>,
): ChainedSnapshot {
    const perDisposition: Record<
        string,
        { generations: readonly GenerationSummaries[]; increments: readonly Increment[] }
    > = {}
    const forAssertions: Record<string, readonly GenerationDistributions[]> = {}

    for (const name of dispositionNames) {
        const taken = samples.get(name)
        if (taken === undefined) {
            throw new Error(`harness: the chained assertions need '${name}'`)
        }
        perDisposition[name] = {
            generations: taken.generations.map(summarizeGeneration),
            increments: increments(taken),
        }
        forAssertions[name] = distributions(taken)
    }

    const comparisons: Record<string, readonly Comparison[]> = {}
    for (const [left, right] of COMPARISON_PAIRS) {
        const a = samples.get(left)
        const b = samples.get(right)
        if (a === undefined || b === undefined) {
            continue
        }
        comparisons[`${left}-vs-${right}`] = compare(a, b)
    }

    const chained: ChainedSamples = forAssertions
    const worstOverrun = Math.max(...[...samples.values()].map((taken) => taken.worstOverrun))

    return {
        version: CHAINED_SNAPSHOT_VERSION,
        seed,
        chainRuns,
        generations,
        raisingPolicy: CHAINED_RAISING_POLICY,
        keyword,
        shrineVersion: SHRINE_VERSION,
        tuningVersion: content.tuning.version,
        dispositions: perDisposition,
        comparisons,
        assertions: [
            ...ratchetClimbAssertions(chained),
            ...decelerationAssertions(chained),
            ...dominanceAssertions(chained),
            ...controlAssertions(chained),
            ...chainedMoneyBoundAssertions({ worstOverrun, initial: content.tuning.money.initial }),
        ],
    }
}

function writeSnapshot(path: string, snapshot: Snapshot): void {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8')
}

function writeChainedSnapshot(path: string, snapshot: ChainedSnapshot): void {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8')
}

/** Prints an assertion block the same way for both modes. */
function report(label: string, assertions: readonly AssertionResult[]): boolean {
    for (const assertion of assertions) {
        console.log(
            `  ${assertion.id}: passed: ${String(assertion.passed)} (observed ${String(assertion.observed)}, threshold ${String(assertion.threshold)})`,
        )
    }
    const passed = assertions.every((assertion) => assertion.passed)
    if (!passed) {
        console.log(`  ${label}: at least one assertion failed`)
    }
    return passed
}

function runSingle(seed: number, runs: number, keyword: string, out: string, content: Content): boolean {
    const samples = new Map<PolicyName, PolicySample>()
    for (const name of policyNames) {
        samples.set(name, sample(name, seed, keyword, runs, content))
    }

    const snapshot = buildSnapshot(seed, runs, keyword, content, samples)
    const path = join(out, SNAPSHOT_FILE)
    writeSnapshot(path, snapshot)

    console.log(`harness: ${String(runs)} runs per policy, seed ${String(seed)} -> ${path}`)
    return report('single', snapshot.assertions)
}

function runChained(
    seed: number,
    chainRuns: number,
    generations: number,
    keyword: string,
    out: string,
    content: Content,
): boolean {
    const samples = new Map<DispositionName, DispositionSample>()
    for (const name of dispositionNames) {
        samples.set(name, sampleChained(name, seed, keyword, chainRuns, generations, content))
    }

    const snapshot = buildChainedSnapshot(seed, chainRuns, generations, keyword, content, samples)
    const path = join(out, CHAINED_SNAPSHOT_FILE)
    writeChainedSnapshot(path, snapshot)

    console.log(
        `harness: ${String(chainRuns)} farms x ${String(generations)} generations per disposition, seed ${String(seed)} -> ${path}`,
    )
    return report('chained', snapshot.assertions)
}

// ---------------------------------------------------------------------------
// Sweep mode: a hundred keywords, ten policies, and the access experiment.
// Does the shrine decide a game or a costume, does any technique class sweep,
// and is a breed's technique list a costume on its stat block?
// ---------------------------------------------------------------------------

/** One sampled keyword's row in the snapshot. Eleven integers and four strings. */
interface KeywordRow {
    readonly keyword: string
    readonly breed: string
    readonly lifespanMonths: number
    readonly baseTotal: number
    readonly affinityTotal: number
    /** Share of its `balanced` runs reaching the floor rank, in thousandths. */
    readonly floorShare: number
    readonly p50ClimbOrder: number
    /** Median share of bracket rounds won under `balanced`, in thousandths. */
    readonly p50RoundWins: number
    /** Median bracket rounds fought under `balanced`, over the whole life. */
    readonly p50RoundsFought: number
    readonly p50PeakRank: number
    /** Median techniques known at death under `balanced`. */
    readonly p50TechniquesKnown: number
    readonly bestCadence: string | null
    readonly bestDrill: string | null
    readonly bestStance: string | null
}

/**
 * One cell of the access experiment: breed `b`'s centre reading under breed
 * `a`'s technique access, scored under the stance the cell decided (or the
 * first in the tie-broken order when it decided none).
 */
interface AccessRow {
    readonly stats: string
    readonly access: string
    readonly bestStance: string | null
    readonly p50ClimbOrder: number
    /** Median share of bracket rounds won, in thousandths. What the row is read on. */
    readonly p50RoundWins: number
    /** Median bracket rounds fought. The number that shows the purse ran out. */
    readonly p50RoundsFought: number
    /** Share of its runs that knew a non-innate technique at death, in thousandths. */
    readonly learnedShare: number
}

/** One breed's row: how far any other list moved its own reading. */
interface AccessBreedRow {
    readonly breed: string
    /** The access breed whose list moved it furthest. */
    readonly furthest: string | null
    /** `max over a != b of |delta(C_b,b, C_b,a)|` on rounds won, in thousandths. */
    readonly delta: number
}

interface CornerRow {
    readonly breed: string
    readonly baseTotal: number
    readonly affinityTotal: number
    readonly lifespanMonths: number
    readonly floorShare: number
    readonly p50ClimbOrder: number
}

interface SweepSnapshot {
    readonly version: number
    readonly seed: number
    readonly keywords: number
    readonly keywordRuns: number
    readonly hashSamples: number
    readonly shrineVersion: number
    readonly tuningVersion: number
    readonly uniformity: Record<string, { size: number; counts: Record<string, number>; chiSquareMilli: number }>
    readonly origins: {
        readonly baseTotal: Summary
        readonly affinityTotal: Summary
        readonly lifespanMonths: Summary
        readonly breeds: Record<string, number>
    }
    readonly keywordRows: readonly KeywordRow[]
    readonly corners: Record<string, { floor: CornerRow; ceiling: CornerRow }>
    readonly spread: {
        readonly pairShare: number
        readonly noiseFloor: number
        readonly p50ClimbOrder: Summary
    }
    readonly play: {
        readonly drill: PlayBlock
        readonly cadence: PlayBlock
        readonly stance: PlayBlock
    }
    readonly access: {
        readonly cells: readonly AccessRow[]
        readonly byBreed: readonly AccessBreedRow[]
    }
    readonly assertions: readonly AssertionResult[]
}

/** Breed counts keyed by breed id, in content order, for the snapshot. */
function countsByBreed(counts: readonly number[], content: Content): Record<string, number> {
    const keyed: Record<string, number> = {}
    for (const [index, breed] of content.breeds.entries()) {
        keyed[breed.id] = counts[index] ?? 0
    }
    return keyed
}

function uniformityOf(name: string, keywords: readonly string[], content: Content): UniformitySample {
    const counts = breedCounts(
        keywords.map((keyword) => consultShrine(keyword, content).breed),
        content,
    )
    return { name, size: keywords.length, counts, chiSquareMilli: chiSquareMilli(counts, keywords.length) }
}

function cornerRow(corner: Corner): CornerRow {
    const summary = originSummary(corner.origin)
    return {
        breed: corner.breed,
        baseTotal: summary.baseTotal,
        affinityTotal: summary.affinityTotal,
        lifespanMonths: summary.lifespanMonths,
        floorShare: floorShare(corner.runs),
        p50ClimbOrder: summarize(corner.runs.climbOrder).p50,
    }
}

function keywordRow(runs: KeywordRuns, content: Content): KeywordRow {
    const summary = originSummary(runs.origin)
    const reference = runs.byPolicy[REFERENCE_CADENCE]
    if (reference === undefined) {
        throw new Error('harness: the sweep needs the reference cadence')
    }

    return {
        keyword: runs.keyword,
        breed: runs.origin.breed,
        lifespanMonths: summary.lifespanMonths,
        baseTotal: summary.baseTotal,
        affinityTotal: summary.affinityTotal,
        floorShare: floorShare(reference),
        p50ClimbOrder: summarize(reference.climbOrder).p50,
        p50PeakRank: summarize(reference.peakRank).p50,
        p50TechniquesKnown: summarize(reference.techniquesKnown).p50,
        p50RoundWins: summarize(reference.roundWins).p50,
        p50RoundsFought: summarize(reference.roundsFought).p50,
        // All three races are read on the climb. ADR 0012 read the stance race on
        // rounds won because a pinned rank could not tell two stances apart; ADR
        // 0013 puts it back, because a ladder that is the difficulty unpins the
        // rank and rounds won is the measure that goes flat instead -- a creature
        // that outgrows its bracket is promoted into a harder one and wins the
        // same share of what it meets.
        bestCadence: decidedBest(runs.byPolicy, CADENCES, 'climbOrder'),
        bestDrill: decidedBest(runs.byPolicy, focusNames(content), 'climbOrder'),
        bestStance: decidedBest(runs.byPolicy, stanceNames(), 'climbOrder'),
    }
}

/** Share of a run set that knew a non-innate technique at death, in thousandths. */
function learnedShareOf(runs: PolicyRuns): number {
    const total = runs.learnedAny.length
    if (total === 0) {
        return 0
    }
    const learned = runs.learnedAny.reduce((sum, value) => sum + value, 0)
    return Math.trunc((learned * MILLI) / total)
}

/**
 * The access experiment, read.
 *
 * Every cell is scored under its own best stance, so a list that changes what
 * a breed *wants* to do is measured on what it then does. Each breed's row is
 * the largest absolute delta any other access produced against its own, which
 * is the number the assertion minimises over: one comparison is enough to
 * show a list matters, and two breeds may legitimately share most of theirs.
 *
 * Read on the climb. ADR 0012 read it on rounds won because all nine cells
 * used to read the same p50 climb order: the ladder pinned the rank, and a
 * technique cannot move a pinned rank. ADR 0013 unpins it, and with the rank
 * moving again it is rounds won that goes flat -- every cell of this
 * experiment sits within five hundredths of every other on that measure,
 * because the ladder promotes a creature until it stops winning.
 */
function accessBlock(
    cells: readonly AccessCell[],
    content: Content,
): { readonly cells: readonly AccessRow[]; readonly byBreed: readonly AccessBreedRow[] } {
    const stances = stanceNames()
    const scored = new Map<string, PolicyRuns>()
    const rows: AccessRow[] = []

    for (const cell of cells) {
        const best = bestOrFirst(cell.byPolicy, stances, 'climbOrder')
        const runs = best.name === null ? undefined : cell.byPolicy[best.name]
        if (runs === undefined) {
            continue
        }
        scored.set(`${cell.stats}|${cell.access}`, runs)
        rows.push({
            stats: cell.stats,
            access: cell.access,
            bestStance: best.decided ? best.name : null,
            p50ClimbOrder: summarize(runs.climbOrder).p50,
            p50RoundWins: summarize(runs.roundWins).p50,
            p50RoundsFought: summarize(runs.roundsFought).p50,
            learnedShare: learnedShareOf(runs),
        })
    }

    const byBreed: AccessBreedRow[] = []
    for (const breed of content.breeds) {
        const own = scored.get(`${breed.id}|${breed.id}`)
        let furthest: string | null = null
        let largest = 0
        if (own !== undefined) {
            for (const other of content.breeds) {
                if (other.id === breed.id) {
                    continue
                }
                const swapped = scored.get(`${breed.id}|${other.id}`)
                if (swapped === undefined) {
                    continue
                }
                const moved = Math.abs(cliffsDelta(own.climbOrder, swapped.climbOrder))
                if (moved > largest || furthest === null) {
                    largest = moved
                    furthest = other.id
                }
            }
        }
        byBreed.push({ breed: breed.id, furthest, delta: largest })
    }

    return { cells: rows, byBreed }
}

/** Keys are written in a fixed order so the diff reads the same way every time. */
function buildSweepSnapshot(
    seed: number,
    keywordRuns: number,
    hashSamples: number,
    content: Content,
    sampled: readonly KeywordRuns[],
    floors: readonly Corner[],
    ceilings: readonly Corner[],
    cells: readonly AccessCell[],
    hashKeywords: readonly string[],
): SweepSnapshot {
    const rows = sampled.map((runs) => keywordRow(runs, content))
    const uniformity = [uniformityOf('hash', hashKeywords, content), uniformityOf('short', shortSample(), content)]

    const balanced = sampled.map((runs) => runs.byPolicy[REFERENCE_CADENCE]?.climbOrder ?? [])
    const drill = playBlock(
        rows.map((row) => row.bestDrill),
        focusNames(content),
    )
    const cadence = playBlock(
        rows.map((row) => row.bestCadence),
        CADENCES,
    )
    const stanceBlock = playBlock(
        rows.map((row) => row.bestStance),
        stanceNames(),
    )
    const access = accessBlock(cells, content)

    const corners: Record<string, { floor: CornerRow; ceiling: CornerRow }> = {}
    for (const [index, breed] of content.breeds.entries()) {
        const floor = floors[index]
        const ceiling = ceilings[index]
        if (floor === undefined || ceiling === undefined) {
            continue
        }
        corners[breed.id] = { floor: cornerRow(floor), ceiling: cornerRow(ceiling) }
    }

    return {
        version: SWEEP_SNAPSHOT_VERSION,
        seed,
        keywords: sampled.length,
        keywordRuns,
        hashSamples,
        shrineVersion: SHRINE_VERSION,
        tuningVersion: content.tuning.version,
        uniformity: Object.fromEntries(
            uniformity.map((drawn) => [
                drawn.name,
                {
                    size: drawn.size,
                    counts: countsByBreed(drawn.counts, content),
                    chiSquareMilli: drawn.chiSquareMilli,
                },
            ]),
        ),
        origins: {
            baseTotal: summarize(rows.map((row) => row.baseTotal)),
            affinityTotal: summarize(rows.map((row) => row.affinityTotal)),
            lifespanMonths: summarize(rows.map((row) => row.lifespanMonths)),
            breeds: countsByBreed(
                breedCounts(
                    sampled.map((runs) => runs.origin.breed),
                    content,
                ),
                content,
            ),
        },
        keywordRows: rows,
        corners,
        spread: {
            pairShare: pairShare(balanced),
            noiseFloor: noiseFloor(balanced),
            p50ClimbOrder: summarize(rows.map((row) => row.p50ClimbOrder)),
        },
        play: { drill, cadence, stance: stanceBlock },
        access,
        assertions: [
            ...uniformityAssertions(uniformity),
            ...floorShareAssertions(
                rows.map((row): FloorShare => ({ label: row.keyword, share: row.floorShare })),
                Object.entries(corners).map(([breed, both]): FloorShare => ({
                    label: breed,
                    share: both.floor.floorShare,
                })),
            ),
            ...ceilingSpreadAssertions(pairShare(balanced)),
            ...contrarianShareAssertions(drill.contrarianShare),
            ...classLivenessAssertions(
                stanceNames().map((name): ClassShare => {
                    const total = rows.length
                    const count = rows.filter((row) => row.bestStance === name).length
                    return {
                        className: classOfStanceName(name) ?? name,
                        share: total === 0 ? 0 : Math.trunc((count * MILLI) / total),
                    }
                }),
            ),
            ...accessDifferentiationAssertions(
                access.byBreed.map((row): AccessDelta => ({ breed: row.breed, delta: row.delta })),
            ),
        ],
    }
}

function runSweep(
    seed: number,
    keywords: number,
    keywordRuns: number,
    hashSamples: number,
    out: string,
    content: Content,
): boolean {
    const built = sweepPolicies(content)
    const sampled = sweepSample(seed, keywords).map((keyword) =>
        runKeyword(keyword, seed, keywordRuns, content, built, consultShrine(keyword, content)),
    )
    const floors = runCorners(seed, keywordRuns, content, false)
    const ceilings = runCorners(seed, keywordRuns, content, true)
    const cells = runAccessCells(seed, keywordRuns * ACCESS_SEEDS_PER_RUN, content)

    const snapshot = buildSweepSnapshot(
        seed,
        keywordRuns,
        hashSamples,
        content,
        sampled,
        floors,
        ceilings,
        cells,
        hashSample(seed, hashSamples),
    )
    const path = join(out, SWEEP_SNAPSHOT_FILE)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8')

    console.log(
        `harness: ${String(keywords)} keywords x ${String(built.size)} policies x ${String(keywordRuns)} seeds, plus ${String(cells.length)} access cells, seed ${String(seed)} -> ${path}`,
    )
    return report('sweep', snapshot.assertions)
}

function runCharacterMode(
    seed: number,
    keywords: number,
    keywordRuns: number,
    habitRuns: number,
    out: string,
    content: Content,
): boolean {
    const result = runCharacter(sweepSample(seed, keywords), seed, keywordRuns, habitRuns, content)
    const snapshot = {
        version: CHARACTER_SNAPSHOT_VERSION,
        seed,
        keywords,
        keywordRuns,
        habitRuns,
        shrineVersion: SHRINE_VERSION,
        tuningVersion: content.tuning.version,
        ...result,
    }
    const path = join(out, CHARACTER_SNAPSHOT_FILE)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8')

    console.log(
        `harness: ${String(keywords)} keywords x ${String(keywordRuns)} seeds and ${String(content.habits.length)} habits x ${String(habitRuns)} seeds, seed ${String(seed)} -> ${path}`,
    )
    return report('character', snapshot.assertions)
}

function runBreedsMode(seed: number, runs: number, out: string, content: Content): boolean {
    const snapshot = {
        version: BREEDS_SNAPSHOT_VERSION,
        seed,
        runs,
        tuningVersion: content.tuning.version,
        ...runBreeds(seed, runs, content),
    }
    const path = join(out, BREEDS_SNAPSHOT_FILE)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8')

    console.log(
        `harness: ${String(content.breeds.length)} breeds x ${String(snapshot.measures.length)} measures x ${String(runs)} seeds, seed ${String(seed)} -> ${path}`,
    )
    return report('breeds', snapshot.assertions)
}

/** Every mode in a process of its own, all at the same time. Each one prints when it is done. */
async function runAll(): Promise<number> {
    const [command = process.execPath, script = '', ...given] = process.argv
    const codes = await Promise.all(
        MODES.filter((mode) => mode !== 'all').map(
            (mode) =>
                new Promise<number>((resolve) => {
                    const child = spawn(command, [...process.execArgv, script, ...given, '--mode', mode], {
                        stdio: ['ignore', 'pipe', 'inherit'],
                    })
                    let said = ''
                    child.stdout.on('data', (text: Buffer) => {
                        said += text.toString()
                    })
                    child.on('error', () => {
                        resolve(1)
                    })
                    child.on('close', (code) => {
                        process.stdout.write(said)
                        resolve(code ?? 1)
                    })
                }),
        ),
    )
    return Math.max(...codes)
}

function main(): number | Promise<number> {
    const { values } = parseArgs({
        options: {
            policy: { type: 'string', default: 'all' },
            mode: { type: 'string', default: 'all' },
            runs: { type: 'string', default: String(DEFAULT_RUNS) },
            'chain-runs': { type: 'string', default: String(DEFAULT_CHAIN_RUNS) },
            generations: { type: 'string', default: String(DEFAULT_GENERATIONS) },
            keywords: { type: 'string', default: String(DEFAULT_KEYWORDS) },
            'keyword-runs': { type: 'string', default: String(DEFAULT_KEYWORD_RUNS) },
            'habit-runs': { type: 'string', default: String(DEFAULT_HABIT_RUNS) },
            'breed-runs': { type: 'string', default: String(DEFAULT_BREED_RUNS) },
            'hash-samples': { type: 'string', default: String(DEFAULT_HASH_SAMPLES) },
            keyword: { type: 'string' },
            seed: { type: 'string', default: String(DEFAULT_SEED) },
            out: { type: 'string', default: 'snapshots' },
        },
    })

    const runs = positiveInt(values.runs, 'runs')
    const chainRuns = positiveInt(values['chain-runs'], 'chain-runs')
    const generations = positiveInt(values.generations, 'generations')
    const keywords = positiveInt(values.keywords, 'keywords')
    const keywordRuns = positiveInt(values['keyword-runs'], 'keyword-runs')
    const habitRuns = positiveInt(values['habit-runs'], 'habit-runs')
    const breedRuns = positiveInt(values['breed-runs'], 'breed-runs')
    const hashSamples = positiveInt(values['hash-samples'], 'hash-samples')
    const seed = integer(values.seed, 'seed')

    if (!isMode(values.mode)) {
        console.error(`harness: unknown mode '${values.mode}'. Available: ${MODES.join(', ')}`)
        return 1
    }
    if (values.policy !== 'all' && !isPolicyName(values.policy)) {
        console.error(`harness: unknown policy '${values.policy}'. Available: ${policyNames.join(', ')}`)
        return 1
    }

    const content = loadContent()

    // A subset run is for eyeballing one policy; it cannot answer the design
    // assertions, so it prints and leaves the committed snapshots alone.
    if (values.policy !== 'all') {
        const taken = sample(values.policy, seed, values.keyword ?? REFERENCE_KEYWORD, runs, content)
        console.log(JSON.stringify({ policy: values.policy, ...summarizePolicy(taken, content) }, null, 2))
        return 0
    }

    // So is a run on another keyword. A committed snapshot is always the
    // reference creature's, so naming a keyword prints and writes nothing --
    // the same rule `--policy` has, for the same reason (design D8).
    if (values.keyword !== undefined) {
        return reportKeyword(seed, runs, values.keyword, content)
    }

    const passed = {
        single: () => runSingle(seed, runs, REFERENCE_KEYWORD, values.out, content),
        chained: () => runChained(seed, chainRuns, generations, REFERENCE_KEYWORD, values.out, content),
        sweep: () => runSweep(seed, keywords, keywordRuns, hashSamples, values.out, content),
        character: () =>
            runCharacterMode(
                seed,
                keywords * CHARACTER_KEYWORDS_PER_KEYWORD,
                keywordRuns,
                habitRuns,
                values.out,
                content,
            ),
        breeds: () => runBreedsMode(seed, breedRuns, values.out, content),
    }
    if (values.mode === 'all') {
        return runAll()
    }
    return passed[values.mode]() ? 0 : 1
}

/**
 * One keyword's creature under every raising policy, printed and not written.
 * What `--keyword` is for: reading a sweep row by hand without touching a
 * committed file.
 */
function reportKeyword(seed: number, runs: number, keyword: string, content: Content): number {
    const summaries: Record<string, MetricSummaries> = {}
    for (const name of policyNames) {
        summaries[name] = summarizePolicy(sample(name, seed, keyword, runs, content), content)
    }
    console.log(JSON.stringify({ keyword, origin: consultShrine(keyword, content), policies: summaries }, null, 2))
    return 0
}

try {
    process.exitCode = await main()
} catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
}
