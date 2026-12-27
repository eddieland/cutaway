/**
 * The keyword sweep: how much of a game does a keyword decide?
 *
 * Everything else the harness does asks about one creature. This asks about
 * the population of them, and it is the only mode that can answer the
 * question the shrine exists to raise: do different keywords produce
 * different games, or is the shrine a costume on the same creature?
 *
 * Four statistics, three of them asserted, all of them read off paired seeds
 * so a comparison between two keywords or two policies isolates that and
 * nothing else:
 *
 * - **Uniformity.** Chi-square on breed counts over two samples. Not tunable:
 *   a non-uniform hash is a bug in a frozen file.
 * - **Floor share.** Does every keyword's typical run reach the floor rank?
 *   Read over the sampled keywords and over each breed's floor corner, which
 *   is what covers the four billion keywords nobody sampled.
 * - **Ceiling spread.** Do two keywords climb differently?
 * - **Contrarian share.** Do two keywords want to be *trained* differently?
 *   This is the row that says whether the shrine is decorative: if every
 *   creature has the same best drill, the affinity band decided nothing that
 *   matters.
 *
 * The techniques change adds two more, and they are questions about the
 * techniques rather than about the shrine, asked on the same population:
 *
 * - **Class liveness.** Is every technique class the best stance for
 *   somebody, or does one of them sweep?
 * - **Access differentiation.** Holding a breed's stats still and handing it
 *   another breed's technique list, does anything change? If not, a breed's
 *   list is a costume on its stat block.
 *
 * Nothing here is a word list and nothing here is curated. The samples are
 * derived from the harness seed, and a keyword is never named in code.
 */
import { uniformInt } from 'pure-rand/distribution/uniformInt'
import { xoroshiro128plus } from 'pure-rand/generator/xoroshiro128plus'

import type { Content, TechniqueClass } from '@content/schema/index.ts'
import { TECHNIQUE_CLASSES } from '@content/schema/index.ts'
import type { Policy, PolicyName } from '@policies/index.ts'
import { focus, focusName, policies, stance, stanceName } from '@policies/index.ts'
import type { Origin, State } from '@sim/index.ts'
import { initialState, LANE_MAX, laneCount, newborn, rankIndex, readOrigin, statTotal } from '@sim/index.ts'

import { climbKey, perfectClimbAgeFor } from './generations.ts'
import type { RunResult } from './run.ts'
import { CLIMBABLE_RANKS, roundWinShare, runLifecycle, runLifecycleFrom } from './run.ts'
import type { Summary } from './stats.ts'
import { cliffsDelta, summarize } from './stats.ts'
import { ACCESS_NEIGHBOURS, SHRINE_EFFECT_SIZE, SHRINE_FLOOR_RANK } from './targets.ts'

const MILLI = 1000

/** The three cadence policies, in the order the sweep reports them. */
const CADENCES: readonly PolicyName[] = ['balanced', 'train-heavy', 'rest-heavy']

/**
 * The lane that reads to offset 0 on every axis, for any spread.
 *
 * `laneToRange(lane, -spread, +spread)` is `-spread + floor(lane * span / 2^32)`
 * with `span = 2 * spread + 1`. At the midpoint that product is
 * `spread * 2^32 + 2^31`, which floors to `spread` and so cancels the offset,
 * whatever the band's width. A corner is the pointwise extreme of a breed;
 * this is its centre, and it is the breed itself.
 */
const CENTRE_LANE = (LANE_MAX + 1) / 2

/** The cadence every asserted row is read under. */
const REFERENCE_CADENCE: PolicyName = 'balanced'

/** A text's code points, one entry each. */
function codePoints(text: string): readonly string[] {
    return [...text]
}

/**
 * The sweep sample's alphabet: what players type. Lowercase letters and the
 * space, nothing else, because a keyword drawn from the whole of Unicode is
 * not a keyword anybody would enter at a shrine.
 */
const SWEEP_ALPHABET = codePoints('abcdefghijklmnopqrstuvwxyz ')
const SWEEP_MIN_LENGTH = 1
const SWEEP_MAX_LENGTH = 12

/**
 * The hash sample's alphabet: wider, so the code-point path is exercised. The
 * astral code point at the end is the one that would catch a digest that read
 * UTF-16 code units instead.
 */
const HASH_ALPHABET = [
    ...codePoints("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 -'"),
    'á',
    'é',
    'ö',
    'ß',
    'ñ',
    'ç',
    'ø',
    'å',
    'ж',
    'δ',
    'ア',
    '中',
    '\u{1F300}',
]
const HASH_MIN_LENGTH = 1
const HASH_MAX_LENGTH = 16

/** The short sample's alphabet, enumerated rather than drawn. */
const SHORT_ALPHABET = codePoints('abcdefghijklmnopqrstuvwxyz')

/** One keyword's runs under one policy: what every statistic is computed from. */
export interface PolicyRuns {
    /** Peak rank as an ordinal, one entry per seed. */
    readonly peakRank: readonly number[]
    /** Peak rank and speed as one integer per seed, higher is better. */
    readonly climbOrder: readonly number[]
    readonly finalStatTotal: readonly number[]
    /** How many techniques it knew at death, one entry per seed. */
    readonly techniquesKnown: readonly number[]
    /**
     * Share of bracket rounds won over the life, in thousandths, one entry per
     * seed. The measure with resolution inside a rank, and the one the two
     * technique rows are read on (ADR 0012).
     */
    readonly roundWins: readonly number[]
    /**
     * Bracket rounds fought over the life, one entry per seed. Reported beside
     * the share because the share alone cannot tell a creature that fought well
     * from one that barely fought: on the committed content the median life
     * fights fourteen rounds in sixty-four months and then goes broke (ADR 0012).
     */
    readonly roundsFought: readonly number[]
    /** 1 per run that knew a technique it was not born with, 0 otherwise. */
    readonly learnedAny: readonly number[]
}

/** Everything the sweep measured about one keyword. */
export interface KeywordRuns {
    readonly keyword: string
    readonly origin: Origin
    /** Runs under each sweep policy, keyed by policy name. */
    readonly byPolicy: Readonly<Record<string, PolicyRuns>>
}

/** A breed's weakest or strongest reading, and how it ran. */
export interface Corner {
    readonly breed: string
    readonly origin: Origin
    readonly runs: PolicyRuns
}

/**
 * One cell of the access experiment: breed `b`'s centre reading run under
 * breed `a`'s technique access, under each stance policy on paired seeds.
 *
 * `b` decides the stats, the affinities, and the lifespan; `a` decides the
 * innate list and what training may teach. The diagonal cell is a breed under
 * its own access and is the control every other cell in its row is read
 * against.
 */
export interface AccessCell {
    readonly stats: string
    readonly access: string
    readonly byPolicy: Readonly<Record<string, PolicyRuns>>
}

// ---------------------------------------------------------------------------
// Sampling. Three samples, all derived from the harness seed, none from a
// word list.
// ---------------------------------------------------------------------------

/** pure-rand's generator, which the harness threads rather than the sim. */
type Generator = ReturnType<typeof xoroshiro128plus>

function drawKeyword(generator: Generator, alphabet: readonly string[], minLength: number, maxLength: number): string {
    const length = uniformInt(generator, minLength, maxLength)
    let keyword = ''
    for (let index = 0; index < length; index += 1) {
        keyword += alphabet[uniformInt(generator, 0, alphabet.length - 1)] ?? ''
    }
    return keyword
}

/**
 * `count` distinct keywords a player might type. Duplicates are redrawn
 * rather than tolerated: two identical rows would double-count a keyword in
 * every pair share.
 */
export function sweepSample(seed: number, count: number): readonly string[] {
    const generator = xoroshiro128plus(seed)
    const seen = new Set<string>()
    const drawn: string[] = []
    // Redraws are rare (26^1..26^12 against a hundred draws) but a broken
    // alphabet would spin here, so the attempt budget is finite.
    const attempts = count * MILLI
    for (let attempt = 0; drawn.length < count && attempt < attempts; attempt += 1) {
        const keyword = drawKeyword(generator, SWEEP_ALPHABET, SWEEP_MIN_LENGTH, SWEEP_MAX_LENGTH)
        if (seen.has(keyword)) {
            continue
        }
        seen.add(keyword)
        drawn.push(keyword)
    }
    return drawn
}

/** `count` distinct keywords for the uniformity test alone. Hashed, never simulated. */
export function hashSample(seed: number, count: number): readonly string[] {
    // A stream of its own, so changing `--keywords` does not move the hash
    // sample and changing `--hash-samples` does not move the sweep sample.
    const generator = xoroshiro128plus(seed + 1)
    // Each word once. There are few words of one letter, so a plain draw holds each of them hundreds of times. The
    // test then measures those few words and not the hash.
    const drawn = new Set<string>()
    const attempts = count * MILLI
    for (let attempt = 0; drawn.size < count && attempt < attempts; attempt += 1) {
        drawn.add(drawKeyword(generator, HASH_ALPHABET, HASH_MIN_LENGTH, HASH_MAX_LENGTH))
    }
    return [...drawn]
}

/**
 * Every string of one or two lowercase letters: 702 of them, enumerated. Short,
 * similar keywords are where a weak hash shows first.
 */
export function shortSample(): readonly string[] {
    const keywords: string[] = []
    for (const first of SHORT_ALPHABET) {
        keywords.push(first)
    }
    for (const first of SHORT_ALPHABET) {
        for (const second of SHORT_ALPHABET) {
            keywords.push(first + second)
        }
    }
    return keywords
}

// ---------------------------------------------------------------------------
// Running. Every keyword, every policy, the same seeds.
// ---------------------------------------------------------------------------

/**
 * The ten policies the sweep runs: three cadences, one focus per drill, and
 * one stance per technique class. The focus policies ask which drill a
 * creature wants; the stance policies ask which class it wants to fight in.
 */
export function sweepPolicies(content: Content): ReadonlyMap<string, Policy> {
    const built = new Map<string, Policy>()
    for (const name of CADENCES) {
        built.set(name, policies[name])
    }
    for (const [index, drill] of content.drills.entries()) {
        built.set(focusName(drill.id), focus(index))
    }
    for (const className of TECHNIQUE_CLASSES) {
        built.set(stanceName(className), stance(className))
    }
    return built
}

/** The names of those policies, in report order. */
export function sweepPolicyNames(content: Content): readonly string[] {
    return [...sweepPolicies(content).keys()]
}

/** The focus policy names alone, in content order. */
export function focusNames(content: Content): readonly string[] {
    return content.drills.map((drill) => focusName(drill.id))
}

/** The stance policy names alone, in canonical class order. */
export function stanceNames(): readonly string[] {
    return TECHNIQUE_CLASSES.map((className) => stanceName(className))
}

/** The class a stance policy name belongs to. */
export function classOfStanceName(name: string): TechniqueClass | null {
    return TECHNIQUE_CLASSES.find((className) => stanceName(className) === name) ?? null
}

/**
 * The climb order of one lifecycle. The sweep's creatures all arrive at farm
 * month 0, so the calendar's floor is computed once for that arrival and the
 * comparison is the chained snapshot's, on a population of keywords instead of
 * a line of generations.
 */
function climbOrderOf(peakRank: number, monthsToPeak: number, content: Content): number {
    const rank = CLIMBABLE_RANKS[peakRank - 1]
    const floor = rank === undefined ? 0 : perfectClimbAgeFor(rank, 0, content)
    return climbKey(peakRank, Math.max(0, monthsToPeak - floor), content)
}

/** One keyword (or corner, or access cell) under one policy, over `runs` paired seeds. */
export function runPolicy(
    start: (seed: number) => RunResult,
    seed: number,
    runs: number,
    content: Content,
): PolicyRuns {
    const peakRank: number[] = []
    const climbOrder: number[] = []
    const finalStatTotal: number[] = []
    const techniquesKnown: number[] = []
    const learnedAny: number[] = []
    const roundWins: number[] = []
    const roundsFought: number[] = []
    const taught = new Set(content.techniques.filter((technique) => !technique.innate).map((technique) => technique.id))

    for (let index = 0; index < runs; index += 1) {
        const result = start(seed + index)
        const rank = CLIMBABLE_RANKS[result.peakRank - 1]
        const monthsToPeak = rank === undefined ? 0 : (result.promotionMonth[rank] ?? 0)
        peakRank.push(result.peakRank)
        climbOrder.push(climbOrderOf(result.peakRank, monthsToPeak, content))
        finalStatTotal.push(result.finalStatTotal)
        techniquesKnown.push(result.techniquesKnown.length)
        learnedAny.push(result.techniquesKnown.some((id) => taught.has(id)) ? 1 : 0)
        roundWins.push(roundWinShare(result, MILLI))
        roundsFought.push(result.roundsFought)
    }

    return { peakRank, climbOrder, finalStatTotal, techniquesKnown, learnedAny, roundWins, roundsFought }
}

/** One keyword under all ten policies, on the same seed set for each. */
export function runKeyword(
    keyword: string,
    seed: number,
    runs: number,
    content: Content,
    built: ReadonlyMap<string, Policy>,
    origin: Origin,
): KeywordRuns {
    const byPolicy: Record<string, PolicyRuns> = {}
    for (const [name, policy] of built) {
        byPolicy[name] = runPolicy(
            (runSeed) => runLifecycle(policy, runSeed, keyword, content, name),
            seed,
            runs,
            content,
        )
    }
    return { keyword, origin, byPolicy }
}

/**
 * A breed's corner: the pointwise weakest (`floor`) or strongest (`ceiling`)
 * creature the bands allow for it, read by handing `readOrigin` lanes no
 * keyword may ever produce.
 *
 * Sampling a hundred keywords does not cover the other four billion. The floor
 * corners are what does: rank is not strictly monotone in stats, so a corner is
 * a strong check rather than a proof, but a band that kills the weakest
 * reading of a breed kills keywords nobody drew.
 */
export function cornerOrigin(breedIndex: number, breed: string, ceiling: boolean, content: Content): Origin {
    const count = laneCount(content)
    const drawn: number[] = []
    for (let index = 0; index < count; index += 1) {
        drawn.push(ceiling ? LANE_MAX : 0)
    }
    // Lane 0 chooses the breed, so it is the one lane that is not a corner.
    drawn[0] = breedLane(breedIndex, content)
    return readOrigin(`corner:${ceiling ? 'ceiling' : 'floor'}:${breed}`, drawn, content)
}

/**
 * The lowest lane that selects `breedIndex` under `laneToRange(lane, 0, k - 1)`,
 * so the choice is exact rather than approximate.
 */
function breedLane(breedIndex: number, content: Content): number {
    const breeds = content.breeds.length
    return Math.ceil((breedIndex * (LANE_MAX + 1)) / breeds)
}

/**
 * A breed's centre reading: `readOrigin` with every offset lane at the
 * midpoint, which cancels the offset on every axis for any spread, and the
 * breed lane set to that breed.
 *
 * No keyword reads to it under positive bands, which is the point: a test or
 * an experiment that wants to reason about a *breed* rather than about a
 * reading says so here, and gets the breed's own base, affinity, and lifespan
 * back whatever the bands are.
 */
export function centreOrigin(breedIndex: number, breed: string, content: Content): Origin {
    const count = laneCount(content)
    const drawn: number[] = []
    for (let index = 0; index < count; index += 1) {
        drawn.push(CENTRE_LANE)
    }
    // Lane 0 chooses the breed, so it is the one lane that is not a centre.
    drawn[0] = breedLane(breedIndex, content)
    return readOrigin(`centre:${breed}`, drawn, content)
}

/**
 * A farm seated with a corner. No keyword reads to a corner, and the sim
 * offers no entry point that seats one -- the shrine is the only door, which
 * is exactly the rule this is not allowed to break. So the harness assembles
 * the state itself, from plain data: a normal farm with its creature replaced
 * by the corner's newborn. Nothing about the sim's surface moves for it.
 */
function cornerState(origin: Origin, seed: number, content: Content): State {
    const start = initialState(seed, origin.keyword, content)
    return { ...start, creature: newborn(origin, content) }
}

/**
 * One cell of the access experiment: breed `b`'s centre reading with its
 * `breed` field replaced by `a`.
 *
 * `newborn` reads the stats, the affinity, and the lifespan off the origin
 * and the weight and the innate techniques off the breed, so this hands the
 * creature `b`'s numbers and `a`'s technique access. Weight comes from `a`
 * too and has no gameplay effect. Everything else about the two states is
 * identical, which is what "the stats are held still" means: any difference
 * in how the cell climbs is the technique list and nothing else.
 */
export function accessState(
    statsBreed: number,
    statsBreedId: string,
    accessBreedId: string,
    seed: number,
    content: Content,
): State {
    const centre = centreOrigin(statsBreed, statsBreedId, content)
    const origin: Origin = { ...centre, breed: accessBreedId }
    const start = initialState(seed, origin.keyword, content)
    return { ...start, creature: newborn(origin, content) }
}

/** Both corners of every breed, under the reference cadence, on the same seeds. */
export function runCorners(seed: number, runs: number, content: Content, ceiling: boolean): readonly Corner[] {
    const policy = policies[REFERENCE_CADENCE]
    return content.breeds.map((breed, index) => {
        const origin = cornerOrigin(index, breed.id, ceiling, content)
        const runsOf = runPolicy(
            (runSeed) => runLifecycleFrom(policy, cornerState(origin, runSeed, content), content, REFERENCE_CADENCE),
            seed,
            runs,
            content,
        )
        return { breed: breed.id, origin, runs: runsOf }
    })
}

/** A breed and the ones after it, around the end of the list. In content order, so that a diff reads the same way. */
export function neighbours(index: number, content: Content): Content['breeds'] {
    const { breeds } = content
    return breeds.filter((_, at) => (at - index + breeds.length) % breeds.length <= ACCESS_NEIGHBOURS)
}

/**
 * Each breed under its own access and under that of its neighbours in content
 * order, every cell run under the three stance policies on the same seed set
 * as everything else in the sweep. The breed under its own access is the
 * control.
 */
export function runAccessCells(seed: number, runs: number, content: Content): readonly AccessCell[] {
    const cells: AccessCell[] = []
    const stances = TECHNIQUE_CLASSES.map((className) => [stanceName(className), stance(className)] as const)

    for (const [index, statsBreed] of content.breeds.entries()) {
        for (const accessBreed of neighbours(index, content)) {
            const byPolicy: Record<string, PolicyRuns> = {}
            for (const [name, policy] of stances) {
                byPolicy[name] = runPolicy(
                    (runSeed) =>
                        runLifecycleFrom(
                            policy,
                            accessState(index, statsBreed.id, accessBreed.id, runSeed, content),
                            content,
                            name,
                        ),
                    seed,
                    runs,
                    content,
                )
            }
            cells.push({ stats: statsBreed.id, access: accessBreed.id, byPolicy })
        }
    }

    return cells
}

// ---------------------------------------------------------------------------
// Statistics. Every one of these takes arrays and returns integers, so a test
// can feed it synthetic input and the snapshot can carry the result.
// ---------------------------------------------------------------------------

/** Breed counts over a sample of keywords, in content order. */
export function breedCounts(origins: readonly string[], content: Content): readonly number[] {
    const counts = content.breeds.map(() => 0)
    const index = new Map(content.breeds.map((breed, at) => [breed.id, at]))
    for (const breed of origins) {
        const at = index.get(breed)
        if (at === undefined) {
            continue
        }
        counts[at] = (counts[at] ?? 0) + 1
    }
    return counts
}

/**
 * `X = sum (k * O_i - N)^2 / (k * N)`, the chi-square statistic with
 * `E = N / k` written so the numerator is an integer, reported in thousandths.
 */
export function chiSquareMilli(counts: readonly number[], size: number): number {
    if (size === 0 || counts.length === 0) {
        return 0
    }
    const breeds = counts.length
    let total = 0
    for (const observed of counts) {
        const deviation = breeds * observed - size
        total += (deviation * deviation) / (breeds * size)
    }
    return Math.floor(MILLI * total)
}

/** Share of runs whose peak rank is at or above the floor rank, in thousandths. */
export function floorShare(runs: PolicyRuns): number {
    if (runs.peakRank.length === 0) {
        return 0
    }
    const floor = rankIndex(SHRINE_FLOOR_RANK)
    const reached = runs.peakRank.filter((rank) => rank >= floor).length
    return Math.trunc((reached * MILLI) / runs.peakRank.length)
}

/**
 * Share of unordered pairs of keywords whose climb orders differ at the effect
 * size, in thousandths.
 *
 * A pair share rather than the extremes: the best and worst keyword are noisier
 * at the same cost, and this reads as "how often two players comparing keywords
 * have a real difference to talk about".
 */
export function pairShare(distributions: readonly (readonly number[])[]): number {
    let pairs = 0
    let differing = 0
    for (let left = 0; left < distributions.length; left += 1) {
        for (let right = left + 1; right < distributions.length; right += 1) {
            const a = distributions[left]
            const b = distributions[right]
            if (a === undefined || b === undefined || a.length === 0 || b.length === 0) {
                continue
            }
            pairs += 1
            if (Math.abs(cliffsDelta(a, b)) >= SHRINE_EFFECT_SIZE) {
                differing += 1
            }
        }
    }
    return pairs === 0 ? 0 : Math.trunc((differing * MILLI) / pairs)
}

/**
 * The noise floor: the share of keywords whose own even-seed and odd-seed
 * halves differ at the effect size. Reported beside the pair share so a reader
 * can tell a real spread from a sample too small to see one.
 */
export function noiseFloor(distributions: readonly (readonly number[])[]): number {
    let counted = 0
    let differing = 0
    for (const outcomes of distributions) {
        const even = outcomes.filter((_value, index) => index % 2 === 0)
        const odd = outcomes.filter((_value, index) => index % 2 === 1)
        if (even.length === 0 || odd.length === 0) {
            continue
        }
        counted += 1
        if (Math.abs(cliffsDelta(even, odd)) >= SHRINE_EFFECT_SIZE) {
            differing += 1
        }
    }
    return counted === 0 ? 0 : Math.trunc((differing * MILLI) / counted)
}

/**
 * What a race between two policies is decided on.
 *
 * `climbOrder` is peak rank with a speed tiebreak, and it is the right
 * question for a drill or a cadence: those decide what a creature *becomes*,
 * and how far it climbs is what becoming something is for.
 *
 * `roundWins` is the share of bracket rounds it took, and it is the right
 * question for a stance: a stance decides how a creature fights the bracket
 * it is already in, with the stats it already has. Reading a stance on the
 * climb order asks a question the measure cannot answer -- three quarters of
 * keywords pin their rank at the calendar's floor, and a pinned step function
 * reads 0 for every stance forever (ADR 0012).
 */
export type SweepMeasure = 'climbOrder' | 'roundWins'

/** The measures a race reads, most significant first. */
function measureOrder(primary: SweepMeasure): readonly SweepMeasure[] {
    return primary === 'climbOrder' ? ['climbOrder', 'roundWins'] : ['roundWins', 'climbOrder']
}

function distribution(runs: PolicyRuns, measure: SweepMeasure): readonly number[] {
    return measure === 'climbOrder' ? runs.climbOrder : runs.roundWins
}

/**
 * The policies among `names` in descending order on `measure`.
 *
 * Ordered on a total order so the answer does not depend on the sort's
 * internals: Cliff's delta is not transitive, and a comparator built out of it
 * can hand back a different "best" for a different initial arrangement.
 * Medians first, then means, on the primary measure and then on the other one;
 * ties break on final stat total the same way, and then on the order the names
 * were given, which is content order for a drill and canonical class order for
 * a stance.
 */
export function orderedByMeasure(
    runs: Readonly<Record<string, PolicyRuns>>,
    names: readonly string[],
    measure: SweepMeasure,
): readonly string[] {
    const present = names.filter((name) => (runs[name]?.[measure].length ?? 0) > 0)

    return [...present].toSorted((left, right) => {
        const a = runs[left]
        const b = runs[right]
        if (a === undefined || b === undefined) {
            return 0
        }
        for (const key of measureOrder(measure)) {
            const byMedian = summarize(distribution(b, key)).p50 - summarize(distribution(a, key)).p50
            if (byMedian !== 0) {
                return byMedian
            }
            const byMean = summarize(distribution(b, key)).meanMilli - summarize(distribution(a, key)).meanMilli
            if (byMean !== 0) {
                return byMean
            }
        }
        const byStrength = summarize(b.finalStatTotal).p50 - summarize(a.finalStatTotal).p50
        if (byStrength !== 0) {
            return byStrength
        }
        const byStrengthMean = summarize(b.finalStatTotal).meanMilli - summarize(a.finalStatTotal).meanMilli
        if (byStrengthMean !== 0) {
            return byStrengthMean
        }
        return names.indexOf(left) - names.indexOf(right)
    })
}

/**
 * The keyword's best policy among `names`, or `null` when nothing is decided.
 *
 * Decided means the best beats the runner-up at the effect size on `measure`.
 *
 * Undecided returns `null` and counts against diversity, never for it: a noisy
 * comparison cannot inflate the contrarian share, and a sample in which
 * nothing is decided fails the assertion outright, which is the right reading
 * of "every creature plays the same".
 */
export function decidedBest(
    runs: Readonly<Record<string, PolicyRuns>>,
    names: readonly string[],
    measure: SweepMeasure,
): string | null {
    const ordered = orderedByMeasure(runs, names, measure)
    const best = ordered[0]
    const runnerUp = ordered[1]
    if (best === undefined || runnerUp === undefined) {
        return null
    }

    const bestRuns = runs[best]
    const runnerUpRuns = runs[runnerUp]
    if (bestRuns === undefined || runnerUpRuns === undefined) {
        return null
    }

    const margin = cliffsDelta(distribution(bestRuns, measure), distribution(runnerUpRuns, measure))
    return margin >= SHRINE_EFFECT_SIZE ? best : null
}

/**
 * The policy an access cell is scored under: its decided best stance when it
 * has one, and otherwise the first in the tie-broken order.
 *
 * A cell has to be scored under *something* -- the claim is about how well the
 * cell fights, not about whether its own stance race happened to be decided --
 * and the tie-broken order is the same total order `decidedBest` reads, so the
 * fallback is the same answer with the margin requirement dropped.
 */
export function bestOrFirst(
    runs: Readonly<Record<string, PolicyRuns>>,
    names: readonly string[],
    measure: SweepMeasure,
): { readonly name: string | null; readonly decided: boolean } {
    const decided = decidedBest(runs, names, measure)
    if (decided !== null) {
        return { name: decided, decided: true }
    }
    return { name: orderedByMeasure(runs, names, measure)[0] ?? null, decided: false }
}

/** The distribution a race on `measure` reads off one run set. */
export function measuredBy(runs: PolicyRuns, measure: SweepMeasure): readonly number[] {
    return distribution(runs, measure)
}

/** How one axis of play is distributed over the sample. */
export interface PlayBlock {
    /** Share of keywords whose best is decided at the effect size, in thousandths. */
    readonly decidedShare: number
    /** Count per policy of the decided bests, in the order the names were given. */
    readonly histogram: Readonly<Record<string, number>>
    /** The most common decided best, first in the given order on a tie. */
    readonly modal: string | null
    /** Share of *all* keywords whose decided best is not the modal one. */
    readonly contrarianShare: number
}

/**
 * The play block for one axis: which policy each keyword prefers, how often
 * that preference is decided, and how many keywords disagree with the crowd.
 *
 * The contrarian share is over all sampled keywords and not over the decided
 * ones. An undecided keyword is not evidence that keywords play differently,
 * so it belongs in the denominator.
 */
export function playBlock(bests: readonly (string | null)[], names: readonly string[]): PlayBlock {
    const histogram: Record<string, number> = {}
    for (const name of names) {
        histogram[name] = 0
    }

    let decided = 0
    for (const best of bests) {
        if (best === null) {
            continue
        }
        decided += 1
        histogram[best] = (histogram[best] ?? 0) + 1
    }

    let modal: string | null = null
    let highest = 0
    for (const name of names) {
        const count = histogram[name] ?? 0
        if (count > highest) {
            highest = count
            modal = name
        }
    }

    const contrarian = bests.filter((best) => best !== null && best !== modal).length
    const total = bests.length

    return {
        decidedShare: total === 0 ? 0 : Math.trunc((decided * MILLI) / total),
        histogram,
        modal,
        contrarianShare: total === 0 ? 0 : Math.trunc((contrarian * MILLI) / total),
    }
}

/** Base total, affinity total, and lifespan of an origin: the snapshot's shorthand. */
export function originSummary(origin: Origin): {
    readonly baseTotal: number
    readonly affinityTotal: number
    readonly lifespanMonths: number
} {
    return {
        baseTotal: statTotal(origin.base),
        affinityTotal: statTotal(origin.affinity),
        lifespanMonths: origin.lifespanMonths,
    }
}

/** Summaries of a set of values, or `null` when there is nothing to summarize. */
export function summaryOrNull(values: readonly number[]): Summary | null {
    return values.length === 0 ? null : summarize(values)
}

export { CADENCES, REFERENCE_CADENCE }
