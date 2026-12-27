/**
 * The design assertions. These are the questions the harness exists to
 * answer, and a failure here is a balance bug, not a test bug.
 */
import { cliffsDelta, summarize } from './stats.ts'
import {
    ANSWER_LIVENESS,
    BREED_LEADS_MIN,
    BREED_LEADS_SHARE_MAX,
    CHARACTER_EFFECT_SIZE,
    HABIT_PLAN_COST_MAX,
    HABIT_PLAN_SHARE,
    PASTIME_SHARE,
    chiSquareCriticalMilli,
    RANK_A_REACH_MAX,
    RANK_A_REACH_MIN,
    RATCHET_CAP_HIT_MAX,
    RATCHET_CEILING_SHARE,
    RATCHET_DECAY_HALF,
    RATCHET_EFFECT_SIZE,
    RATCHET_GENERATIONS,
    RATCHET_MIN_LEAD,
    RATCHET_SLACK,
    SHRINE_CONTRARIAN_SHARE,
    SHRINE_FLOOR_SHARE,
    SHRINE_SPREAD_SHARE,
    TECHNIQUE_ACCESS_EFFECT_SIZE,
    TECHNIQUE_CLASS_LIVENESS,
    TRADE_OFF_EFFECT_SIZE,
} from './targets.ts'

/** Thousandths, the unit every share and effect size in the snapshot is in. */
const MILLI = 1000

export interface AssertionResult {
    readonly id: string
    readonly passed: boolean
    /** The measured value, in the same units as `threshold`. */
    readonly observed: number
    readonly threshold: number
}

export interface TradeOffInput {
    /** Cliff's delta of train-heavy lifetimes against rest-heavy lifetimes. */
    readonly lifetimeDelta: number
    /** Cliff's delta of train-heavy peak ranks against rest-heavy. Primary. */
    readonly peakRankDelta: number
    /** Cliff's delta of train-heavy final stat totals against rest-heavy. */
    readonly statTotalDelta: number
}

export interface MoneyBoundInput {
    /** The largest `finalMoney - lifetimeMonths * boundPerMonth` over every run. */
    readonly worstOverrun: number
    /** `money.initial`, the whole allowance a run starts with. */
    readonly initial: number
}

/**
 * Training and resting must be a real trade-off: train-heavy buys rank with
 * months. Asserting the sign of each delta, not just its size, is what rules
 * out one policy dominating the other -- if rest-heavy wins on both, or
 * train-heavy does, one of these fails.
 *
 * Peak rank is the primary measure. A five-value ordinal ties a lot and ties
 * count for neither side, which makes the rank assertion stricter than the
 * stat-total one, not looser (design D8).
 */
export function tradeOffAssertions(deltas: TradeOffInput): readonly AssertionResult[] {
    return [
        {
            id: 'train-heavy-lives-shorter',
            passed: deltas.lifetimeDelta <= -TRADE_OFF_EFFECT_SIZE,
            observed: deltas.lifetimeDelta,
            threshold: -TRADE_OFF_EFFECT_SIZE,
        },
        {
            id: 'train-heavy-climbs-higher',
            passed: deltas.peakRankDelta >= TRADE_OFF_EFFECT_SIZE,
            observed: deltas.peakRankDelta,
            threshold: TRADE_OFF_EFFECT_SIZE,
        },
        {
            id: 'train-heavy-ends-stronger',
            passed: deltas.statTotalDelta >= TRADE_OFF_EFFECT_SIZE,
            observed: deltas.statTotalDelta,
            threshold: TRADE_OFF_EFFECT_SIZE,
        },
    ]
}

/**
 * The ladder has to be climbable and it has to be a climb. `reach` is the
 * share of `balanced` runs whose peak rank is `A`, in thousandths; both ends
 * of the range are a failure, reported against the bound they missed.
 */
export function rankProgressionAssertions(reach: number): readonly AssertionResult[] {
    return [
        {
            id: 'balanced-reaches-rank-a',
            passed: reach >= RANK_A_REACH_MIN && reach <= RANK_A_REACH_MAX,
            observed: reach,
            threshold: reach > RANK_A_REACH_MAX ? RANK_A_REACH_MAX : RANK_A_REACH_MIN,
        },
    ]
}

/**
 * AGENTS.md invariant 4 as a harness assertion: no run's purse outruns
 * `money.initial + lifetimeMonths * money.boundPerMonth`. Reported as the
 * worst overrun against the whole starting allowance.
 */
export function moneyBoundAssertions(money: MoneyBoundInput): readonly AssertionResult[] {
    return [
        {
            id: 'money-stays-bounded',
            passed: money.worstOverrun <= money.initial,
            observed: money.worstOverrun,
            threshold: money.initial,
        },
    ]
}

// ---------------------------------------------------------------------------
// The chained design assertions: does the generational ratchet do what the
// design claims? Everything below takes per-generation distributions and
// nothing else, so a test can feed it synthetic ones.
// ---------------------------------------------------------------------------

/** One generation of one disposition, as the assertions need to see it. */
export interface GenerationDistributions {
    /** Peak rank and speed as one integer per creature, higher is better. */
    readonly climbOrder: readonly number[]
    readonly finalStatTotal: readonly number[]
    /** Share holding the top rank at the calendar's floor age, in thousandths. */
    readonly perfectClimb: number
    /** Share with any stat at `stats.cap` at death, in thousandths. */
    readonly capHit: number
}

/** Per-generation distributions, keyed by disposition name. */
export type ChainedSamples = Readonly<Record<string, readonly GenerationDistributions[]>>

export interface ChainedMoneyBoundInput {
    /** Worst `finalMoney - farmMonthAtDeath * boundPerMonth` over every creature. */
    readonly worstOverrun: number
    readonly initial: number
}

/** The three dispositions that are supposed to ratchet. `no-ratchet` is the control. */
export const RATCHETING = ['always-coach', 'always-combine', 'coach-then-combine'] as const

const CONTROL = 'no-ratchet'
const MIXED = 'coach-then-combine'
const COACH = 'always-coach'
const COMBINE = 'always-combine'

/**
 * A comparison that has to clear two thresholds at once: an effect size and a
 * median lead. `margin` is how much room the binding one has, so the caller
 * can pick the worst (or the best) generation on a single number and then
 * report the threshold that number is actually against.
 */
interface Gate {
    readonly observed: number
    readonly threshold: number
    readonly margin: number
}

function gate(delta: number, lead: number): Gate {
    const deltaMargin = delta - RATCHET_EFFECT_SIZE
    const leadMargin = lead - RATCHET_MIN_LEAD
    return deltaMargin <= leadMargin
        ? { observed: delta, threshold: RATCHET_EFFECT_SIZE, margin: deltaMargin }
        : { observed: lead, threshold: RATCHET_MIN_LEAD, margin: leadMargin }
}

/** The tightest gate in a list, and the one an assertion reports. */
function worst(gates: readonly Gate[]): Gate {
    let tightest: Gate = { observed: 0, threshold: 0, margin: Number.POSITIVE_INFINITY }
    for (const candidate of gates) {
        if (candidate.margin < tightest.margin) {
            tightest = candidate
        }
    }
    return tightest
}

/** The loosest gate in a list: what "there exists a generation where" reports. */
function best(gates: readonly Gate[]): Gate {
    let loosest: Gate = { observed: 0, threshold: 0, margin: Number.NEGATIVE_INFINITY }
    for (const candidate of gates) {
        if (candidate.margin > loosest.margin) {
            loosest = candidate
        }
    }
    return loosest
}

function generationsOf(samples: ChainedSamples, name: string): readonly GenerationDistributions[] {
    const found = samples[name]
    if (found === undefined || found.length === 0) {
        throw new Error(`harness: the chained assertions need distributions for '${name}'`)
    }
    return found
}

function medianStatTotal(generation: GenerationDistributions): number {
    return summarize(generation.finalStatTotal).p50
}

/**
 * Design assertion 1: run N+1 out-climbs run N.
 *
 * Primary is the climb order -- peak rank first, then how fast -- which is the
 * request's "higher rank in fewer months" as one total order. It carries a
 * ceiling clause: once a generation reaches the calendar's floor age at the
 * top rank, the climb cannot improve and holding is the strongest statement
 * available, so the threshold drops to zero for the generation after it.
 *
 * The secondary is the final stat total, which has headroom the climb order
 * runs out of, and it is gated on a median lead as well as an effect size so
 * the assertion cannot pass on a rounding difference.
 */
export function ratchetClimbAssertions(samples: ChainedSamples): readonly AssertionResult[] {
    const line = generationsOf(samples, MIXED)
    const last = Math.min(RATCHET_GENERATIONS, line.length)

    const climbs: Gate[] = []
    const strengths: Gate[] = []

    for (let generation = 1; generation < last; generation += 1) {
        const now = line[generation]
        const before = line[generation - 1]
        if (now === undefined || before === undefined) {
            continue
        }

        const climbDelta = cliffsDelta(now.climbOrder, before.climbOrder)
        const atCeiling = before.perfectClimb >= RATCHET_CEILING_SHARE
        const threshold = atCeiling ? 0 : RATCHET_EFFECT_SIZE
        climbs.push({ observed: climbDelta, threshold, margin: climbDelta - threshold })

        strengths.push(
            gate(
                cliffsDelta(now.finalStatTotal, before.finalStatTotal),
                medianStatTotal(now) - medianStatTotal(before),
            ),
        )
    }

    const climb = worst(climbs)
    const strength = worst(strengths)

    return [
        {
            id: 'ratchet-climbs',
            passed: climb.margin >= 0,
            observed: climb.observed,
            threshold: climb.threshold,
        },
        {
            id: 'ratchet-strengthens',
            passed: strength.margin >= 0,
            observed: strength.observed,
            threshold: strength.threshold,
        },
    ]
}

/**
 * Design assertion 2: the ratchet decelerates rather than compounding.
 *
 * Split into halves rather than checked per increment, because the shipped
 * model front-loads: one coach, then the first inheritance of a coached
 * creature, and only then a halving sequence. Halves absorb that ramp and
 * still fail anything that compounds above about 1.19 per generation.
 *
 * The cap-hit bound is what makes the rest meaningful. A curve flattened by
 * `stats.cap` has been clamped, not decelerated, and the two look identical
 * from the medians alone.
 */
export function decelerationAssertions(samples: ChainedSamples): readonly AssertionResult[] {
    let worstRegression = Number.POSITIVE_INFINITY
    let worstLate = Number.NEGATIVE_INFINITY
    let worstLateCeiling = 0
    let worstCapHit = 0

    for (const name of RATCHETING) {
        const line = generationsOf(samples, name)
        const medians = line.map((entry) => medianStatTotal(entry))
        const half = Math.floor((line.length - 1) / 2)

        for (let generation = 1; generation < medians.length; generation += 1) {
            const step = (medians[generation] ?? 0) - (medians[generation - 1] ?? 0)
            if (step < worstRegression) {
                worstRegression = step
            }
        }

        const early = (medians[half] ?? 0) - (medians[0] ?? 0)
        const late = (medians[2 * half] ?? 0) - (medians[half] ?? 0)
        const ceiling = Math.trunc((early * RATCHET_DECAY_HALF) / MILLI) + RATCHET_SLACK
        // Compare on slack, so the tightest disposition is the one reported.
        if (late - ceiling > worstLate - worstLateCeiling) {
            worstLate = late
            worstLateCeiling = ceiling
        }

        for (const generation of line) {
            if (generation.capHit > worstCapHit) {
                worstCapHit = generation.capHit
            }
        }
    }

    return [
        {
            id: 'ratchet-does-not-regress',
            passed: worstRegression >= -RATCHET_SLACK,
            observed: worstRegression,
            threshold: -RATCHET_SLACK,
        },
        {
            id: 'ratchet-decelerates',
            passed: worstLate <= worstLateCeiling,
            observed: worstLate,
            threshold: worstLateCeiling,
        },
        {
            id: 'ratchet-stays-under-the-cap',
            passed: worstCapHit <= RATCHET_CAP_HIT_MAX,
            observed: worstCapHit,
            threshold: RATCHET_CAP_HIT_MAX,
        },
    ]
}

/**
 * Design assertion 3: no disposition dominates.
 *
 * Not "there is no best line" -- `coach-then-combine` is a script and a script
 * is a strategy. The claim is narrower and falsifiable: each pure option leads
 * somewhere, and using both beats using either.
 */
export function dominanceAssertions(samples: ChainedSamples): readonly AssertionResult[] {
    const coach = generationsOf(samples, COACH)
    const combine = generationsOf(samples, COMBINE)
    const mixed = generationsOf(samples, MIXED)
    const span = Math.min(coach.length, combine.length, mixed.length)

    const coachLeads: Gate[] = []
    const combineLeads: Gate[] = []

    for (let generation = 1; generation < span; generation += 1) {
        const a = coach[generation]
        const b = combine[generation]
        if (a === undefined || b === undefined) {
            continue
        }

        const delta = cliffsDelta(a.finalStatTotal, b.finalStatTotal)
        const lead = medianStatTotal(a) - medianStatTotal(b)
        coachLeads.push(gate(delta, lead))
        // Combining leading is the same comparison with the sign turned over.
        combineLeads.push(gate(-delta, -lead))
    }

    const coaching = best(coachLeads)
    const combining = best(combineLeads)

    const lastIndex = span - 1
    const end = mixed[lastIndex]
    const endCoach = coach[lastIndex]
    const endCombine = combine[lastIndex]
    const mixedGates: Gate[] = []
    if (end !== undefined && endCoach !== undefined && endCombine !== undefined) {
        for (const rival of [endCoach, endCombine]) {
            mixedGates.push(
                gate(
                    cliffsDelta(end.finalStatTotal, rival.finalStatTotal),
                    medianStatTotal(end) - medianStatTotal(rival),
                ),
            )
        }
    }
    const mixing = worst(mixedGates)

    return [
        {
            id: 'coaching-leads-somewhere',
            passed: coaching.margin >= 0,
            observed: coaching.observed,
            threshold: coaching.threshold,
        },
        {
            id: 'combining-leads-somewhere',
            passed: combining.margin >= 0,
            observed: combining.observed,
            threshold: combining.threshold,
        },
        {
            id: 'both-beat-either',
            passed: mixing.margin >= 0,
            observed: mixing.observed,
            threshold: mixing.threshold,
        },
    ]
}

/**
 * The control. `no-ratchet` keeps nothing, so nothing about a later creature
 * should differ from the first -- and if something does, the generation index
 * alone is moving outcomes and every other chained assertion is confounded
 * until that is explained.
 */
export function controlAssertions(samples: ChainedSamples): readonly AssertionResult[] {
    const line = generationsOf(samples, CONTROL)
    const first = medianStatTotal(line[0] ?? { climbOrder: [], finalStatTotal: [0], perfectClimb: 0, capHit: 0 })

    let worstDrift = 0
    for (const generation of line) {
        const drift = Math.abs(medianStatTotal(generation) - first)
        if (drift > worstDrift) {
            worstDrift = drift
        }
    }

    return [
        {
            id: 'control-is-flat',
            passed: worstDrift <= RATCHET_SLACK,
            observed: worstDrift,
            threshold: RATCHET_SLACK,
        },
    ]
}

/**
 * Invariant 4 again, over farms rather than runs: the purse persists across
 * successions, so the curve has to be read against farm months, not against
 * the creature's own lifetime.
 */
export function chainedMoneyBoundAssertions(money: ChainedMoneyBoundInput): readonly AssertionResult[] {
    return [
        {
            id: 'chained-money-stays-bounded',
            passed: money.worstOverrun <= money.initial,
            observed: money.worstOverrun,
            threshold: money.initial,
        },
    ]
}

// ---------------------------------------------------------------------------
// The sweep design assertions: how much of a game does a keyword decide?
// Everything below takes counts and shares and nothing else, so a test can
// feed it a biased hash or a population that plays identically.
// ---------------------------------------------------------------------------

/** One breed-count sample and its statistic. */
export interface UniformitySample {
    /** `hash` or `short`. Named in the assertion id, so both rows read apart. */
    readonly name: string
    readonly size: number
    /** Counts per breed, in content order. */
    readonly counts: readonly number[]
    /** `floor(1000 * X)` for the chi-square statistic `X`. */
    readonly chiSquareMilli: number
}

/**
 * Design assertion 1: the digest spreads keywords evenly over the breeds.
 *
 * Not tunable, and not a balance row. The hash is frozen, so a failure here is
 * a bug in `src/sim/hash.ts` -- and once that file has landed, the only honest
 * response is a new shrine version (ADR 0010, design D17). It is asserted
 * twice because short, similar keywords are where a weak hash shows first and
 * a random sample would drown them.
 *
 * Both samples are fixed by the seed, so the test is deterministic: a fair
 * hash fails a fixed sample at 0.01 with probability 0.01, once, at
 * implementation time, and then never again.
 */
export function uniformityAssertions(samples: readonly UniformitySample[]): readonly AssertionResult[] {
    return samples.map((sample) => {
        const degrees = Math.max(1, sample.counts.length - 1)
        const threshold = chiSquareCriticalMilli(degrees)
        return {
            id: `shrine-breeds-are-uniform-${sample.name}`,
            passed: sample.chiSquareMilli <= threshold,
            observed: sample.chiSquareMilli,
            threshold,
        }
    })
}

/** A keyword or a breed corner, and the share of its runs that reached the floor. */
export interface FloorShare {
    /** The keyword, or the breed whose corner this is. Named in the snapshot. */
    readonly label: string
    /** Share of its `balanced` runs reaching the floor rank, in thousandths. */
    readonly share: number
}

/**
 * Design assertion 2: no dead draws.
 *
 * Asserted twice. Over the sampled keywords, which is what the request asked
 * for; and over each breed's floor corner, which is what covers the four
 * billion keywords nobody sampled. Rank is not strictly monotone in stats -- a
 * lopsided build can beat a lopsided opponent -- so the corner is a strong
 * check and not a proof.
 *
 * "Cannot reach" is read as "the typical run does not", because a keyword
 * whose creature reaches the floor rank once in forty seeds is dead for the
 * player holding it.
 */
export function floorShareAssertions(
    overSample: readonly FloorShare[],
    overCorners: readonly FloorShare[],
): readonly AssertionResult[] {
    return [
        { id: 'shrine-no-dead-keywords', shares: overSample },
        { id: 'shrine-no-dead-corners', shares: overCorners },
    ].map(({ id, shares }) => {
        const share = weakest(shares)
        return {
            id,
            passed: share >= SHRINE_FLOOR_SHARE,
            observed: share,
            threshold: SHRINE_FLOOR_SHARE,
        }
    })
}

/** The lowest share in a list. An empty list has nothing alive in it. */
function weakest(shares: readonly FloorShare[]): number {
    if (shares.length === 0) {
        return 0
    }
    let lowest = Number.POSITIVE_INFINITY
    for (const entry of shares) {
        if (entry.share < lowest) {
            lowest = entry.share
        }
    }
    return lowest
}

/**
 * Design assertion 3, first row: different keywords climb differently.
 *
 * `share` is the fraction of unordered keyword pairs whose climb orders differ
 * at the effect size, in thousandths. If this fails, every creature reaches
 * the same ceiling and the breed and base bands decided nothing.
 */
export function ceilingSpreadAssertions(share: number): readonly AssertionResult[] {
    return [
        {
            id: 'shrine-ceilings-differ',
            passed: share >= SHRINE_SPREAD_SHARE,
            observed: share,
            threshold: SHRINE_SPREAD_SHARE,
        },
    ]
}

/**
 * Design assertion 3, second row: different keywords play differently.
 *
 * `share` is the fraction of *all* sampled keywords whose decided best drill
 * differs from the modal one. This is the row that says whether the shrine is
 * decorative: the affinity band is exactly a statement about which drill grows
 * this creature fastest, so if the band is live, drill preference is where it
 * shows. Undecided keywords count against and never for, so a sample in which
 * nothing is decided fails outright, which is the right reading of "every
 * creature plays the same".
 */
export function contrarianShareAssertions(share: number): readonly AssertionResult[] {
    return [
        {
            id: 'shrine-play-differs',
            passed: share >= SHRINE_CONTRARIAN_SHARE,
            observed: share,
            threshold: SHRINE_CONTRARIAN_SHARE,
        },
    ]
}

// ---------------------------------------------------------------------------
// The technique design assertions. Both take shares and deltas and nothing
// else, so a test can feed them synthetic inputs.
// ---------------------------------------------------------------------------

/** One class's share of the sample's decided best stances, in thousandths. */
export interface ClassShare {
    readonly className: string
    /** Share of *all* sampled keywords, so undecided ones are in the denominator. */
    readonly share: number
}

/** One breed's largest absolute delta against its own technique access. */
export interface AccessDelta {
    readonly breed: string
    /** `max over other breeds a of |delta(C_b,b, C_b,a)|`, in thousandths. */
    readonly delta: number
}

/**
 * Design assertion 1: no technique class is strictly dominant.
 *
 * Every class must be the decided best stance for at least the liveness share
 * of sampled keywords. A minimum over the classes rather than a cap on the
 * modal one: a cap passes a sample in which two classes split everything and
 * the third never wins, which is a dominance finding about the third class.
 *
 * Undecided keywords count against every class and for none, so a sample in
 * which nothing is decided reads 0 for all three and fails outright -- noise
 * is not liveness. `observed` is the minimum, and the snapshot names the
 * class that produced it.
 */
export function classLivenessAssertions(shares: readonly ClassShare[]): readonly AssertionResult[] {
    let lowest = shares.length === 0 ? 0 : Number.POSITIVE_INFINITY
    for (const entry of shares) {
        if (entry.share < lowest) {
            lowest = entry.share
        }
    }
    return [
        {
            id: 'no-dominant-technique-class',
            passed: lowest >= TECHNIQUE_CLASS_LIVENESS,
            observed: lowest,
            threshold: TECHNIQUE_CLASS_LIVENESS,
        },
    ]
}

/**
 * Design assertion 2: a breed's technique list is not a costume.
 *
 * For every breed, holding its stats still and handing it another breed's
 * access must change how far it climbs, at the effect size. A per-breed
 * minimum rather than a pair share because the claim is about each list; a
 * maximum over the other lists because two breeds may legitimately share most
 * of their access and one comparison is enough to show the list matters.
 *
 * `observed` is the minimum, and the snapshot names the breed that produced it.
 */
export function accessDifferentiationAssertions(deltas: readonly AccessDelta[]): readonly AssertionResult[] {
    let lowest = deltas.length === 0 ? 0 : Number.POSITIVE_INFINITY
    for (const entry of deltas) {
        if (entry.delta < lowest) {
            lowest = entry.delta
        }
    }
    return [
        {
            id: 'technique-access-differentiates-breeds',
            passed: lowest >= TECHNIQUE_ACCESS_EFFECT_SIZE,
            observed: lowest,
            threshold: TECHNIQUE_ACCESS_EFFECT_SIZE,
        },
    ]
}

/** One player against another, over the sampled keywords, in thousandths. */
export interface MatchupReading {
    readonly better: string
    readonly worse: string
    readonly delta: { readonly p50: number }
    readonly wins: number
    readonly losses: number
}

export interface CharacterInput {
    readonly answers: readonly MatchupReading[]
    readonly pastimes: readonly MatchupReading[]
    /** Each habit's best and worst cell, as Cliff's delta in thousandths. */
    readonly habits: readonly { readonly best: number; readonly worst: number }[]
}

function reading(matchups: readonly MatchupReading[], better: string, worse: string): MatchupReading {
    const found = matchups.find((entry) => entry.better === better && entry.worse === worse)
    if (found === undefined) {
        throw new Error(`harness: no matchup of '${better}' against '${worse}'`)
    }
    return found
}

function atLeast(id: string, observed: number, threshold: number): AssertionResult {
    return { id, passed: observed >= threshold, observed, threshold }
}

function atMost(id: string, observed: number, threshold: number): AssertionResult {
    return { id, passed: observed <= threshold, observed, threshold }
}

/** Each breed is best at something, and none is best at most things. */
export function breedAssertions(
    leads: Readonly<Record<string, readonly string[]>>,
    measures: number,
): readonly AssertionResult[] {
    const counts = Object.values(leads).map((led) => led.length)
    const most = measures === 0 ? MILLI : Math.trunc((Math.max(...counts, 0) * MILLI) / measures)
    return [
        atLeast('every-breed-is-best-at-something', counts.length === 0 ? 0 : Math.min(...counts), BREED_LEADS_MIN),
        atMost('no-breed-sweeps-the-field', most, BREED_LEADS_SHARE_MAX),
    ]
}

/**
 * The character assertions (ADR 0017).
 *
 * No blanket answer is right for everybody. Answers that follow a plan beat
 * answers that follow nothing, and seldom cost anything. A pastime is worth a
 * month and does not replace training, which is one claim in two halves: the
 * player who gives up training for it falls behind, and the one who gives up
 * rests for it does not pull away. And every habit is wanted by somebody and
 * unwanted by somebody.
 */
export function characterAssertions(input: CharacterInput): readonly AssertionResult[] {
    const blanket = input.answers.filter((entry) => entry.better !== 'plan')
    const plan = reading(input.answers, 'plan', 'fickle')
    const playful = reading(input.pastimes, 'playful', 'balanced')
    const idler = reading(input.pastimes, 'idler', 'balanced')
    const sides = input.habits.map((habit) => Math.min(habit.best, -habit.worst))
    return [
        atLeast('no-answer-is-always-right', Math.min(...blanket.map((entry) => entry.wins)), ANSWER_LIVENESS),
        atLeast('a-habit-plan-beats-random-answers', plan.wins, HABIT_PLAN_SHARE),
        atMost('a-habit-plan-seldom-costs', plan.losses, HABIT_PLAN_COST_MAX),
        atLeast('pastimes-are-worth-using', playful.wins, PASTIME_SHARE),
        atMost('pastimes-do-not-pull-away', playful.delta.p50, CHARACTER_EFFECT_SIZE),
        atMost('pastimes-do-not-replace-training', idler.delta.p50, -CHARACTER_EFFECT_SIZE),
        atLeast('every-habit-has-two-sides', Math.min(...sides), CHARACTER_EFFECT_SIZE),
    ]
}
