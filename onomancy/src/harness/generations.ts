/**
 * One farm, several creatures. The unit of work behind every number in the
 * chained snapshot.
 *
 * `run.ts` measures a lifecycle; this measures a *line* of them. Everything
 * here is per creature and dated from that creature's own arrival, because
 * the farm's month counter never resets and a generation-3 creature promoted
 * in farm month 220 has not taken 220 months to do it.
 */
import type { Content, RankId } from '@content/schema/index.ts'
import { STAT_IDS } from '@content/schema/index.ts'
import type { Policy } from '@policies/index.ts'
import type { State } from '@sim/index.ts'
import { initialState, nextRank, RANK_IDS, rankIndex, reduce, startingRank, statTotal } from '@sim/index.ts'

import { CLIMBABLE_RANKS } from './run.ts'

/** The top of the ladder: the rank a perfect climb ends at. */
const TOP_RANK: RankId = RANK_IDS.at(-1) ?? 'A'

/** Age each rank above `E` was first held, or null for one never reached. */
export type PromotionAges = Readonly<Record<string, number | null>>

export interface GenerationResult {
    /** 0 for the farm's first creature. */
    readonly generation: number
    /** Months this creature lived. */
    readonly lifetimeMonths: number
    /** Highest rank held, as an ordinal. Rank never falls, so it died holding it. */
    readonly peakRank: number
    /** Age at which the peak rank was first held. 0 for a creature that never promoted. */
    readonly monthsToPeak: number
    /** Months beyond the calendar's floor for that peak rank. 0 is a perfect climb. */
    readonly monthsBeyondFloor: number
    /** For each rank above `E`, the age it was first held. */
    readonly promotionAge: PromotionAges
    /** Peak rank and speed as one total order, higher is better. See `climbKey`. */
    readonly climbOrder: number
    readonly finalStatTotal: number
    /** The technique ids it knew at death, in the order it came to know them. */
    readonly techniquesKnown: readonly string[]
    /** The farm's purse when this creature died. It belongs to the farm, not to it. */
    readonly finalMoney: number
    /** Farm month at this creature's death. What the money bound is read against. */
    readonly farmMonthAtDeath: number
    /** True when any of the six stats sat at `stats.cap` at death. */
    readonly capHit: boolean
    /** True when this creature arrived as an offspring rather than a newborn. */
    readonly offspring: boolean
    /** Coaches seated when this creature arrived. */
    readonly coachesAtArrival: number
    /** True when it held rank `A` no later than the calendar's floor age. */
    readonly perfectClimb: boolean
}

/**
 * The calendar's floor on the climb: the age at which a creature arriving at
 * farm month `arrivalMonth` would first hold `rank`, if it won the first meet
 * at its own rank in every month from its arrival, at most one meet a month.
 *
 * Read off the calendar, not off tuning. It is what "as fast as this ladder
 * allows" means for *this* arrival month, and it is not the same number for
 * every creature: one arriving in month-of-year 0 can reach `A` by age 4, one
 * arriving in month-of-year 9 cannot do it before age 7. Comparing raw ages
 * across generations therefore compares creatures against different floors,
 * which is why the climb order is measured relative to this (ADR 0009).
 */
export function perfectClimbAgeFor(rank: RankId, arrivalMonth: number, content: Content): number {
    const monthsPerYear = content.tuning.calendar.monthsPerYear
    // Every rank has a meet (content validation says so), so the worst case is
    // one promotion a year. The bound only keeps a broken calendar from hanging.
    const limit = RANK_IDS.length * monthsPerYear

    let held: RankId = startingRank()
    if (rankIndex(held) >= rankIndex(rank)) {
        return 0
    }

    for (let age = 0; age <= limit; age += 1) {
        const monthOfYear = (arrivalMonth + age) % monthsPerYear
        if (!hasMeet(held, monthOfYear, content)) {
            continue
        }
        held = nextRank(held)
        if (rankIndex(held) >= rankIndex(rank)) {
            return age
        }
    }
    return limit
}

/** Whether the calendar holds a meet of `rank` in `monthOfYear`. */
function hasMeet(rank: RankId, monthOfYear: number, content: Content): boolean {
    return content.tournaments.some((tournament) => tournament.rank === rank && tournament.monthOfYear === monthOfYear)
}

/** The floor for the top of the ladder: what "a perfect climb" means outright. */
export function perfectClimbAge(arrivalMonth: number, content: Content): number {
    return perfectClimbAgeFor(TOP_RANK, arrivalMonth, content)
}

/**
 * Peak rank and how much slower than the calendar allowed it was reached, as
 * one integer, higher is better.
 *
 * `rank * (L + 1) - excess` with `L` the longest lifespan any reading can
 * have -- the longest breed's, widened by `shrine.lifespan.spread` -- and
 * `excess` the months beyond that rank's floor for this creature's arrival, so
 * no excess can reach across a rank boundary for any keyword and the order is
 * exactly "higher rank first, then closer to the calendar's floor".
 *
 * Excess rather than raw age because a creature whose parent died three months
 * early arrives out of phase with the ladder and cannot reach `A` as young,
 * however strong it is. Scoring raw age makes that phase shift look like a
 * ratchet regression; scoring excess measures the thing the design actually
 * claims, which is that later creatures climb as well as the ladder permits.
 * One integer rather than a pair because Cliff's delta wants a scalar.
 */
export function climbKey(peakRank: number, excessMonths: number, content: Content): number {
    const longest =
        Math.max(...content.breeds.map((breed) => breed.lifespanMonths)) + content.tuning.shrine.lifespan.spread
    return peakRank * (longest + 1) - excessMonths
}

/**
 * Which month of the year farm `seed` starts in.
 *
 * A creature lives about 64 months against a 12-month calendar, so each
 * successor arrives about four months later in the year than its parent, and
 * arrival phase cycles with period three. Phase decides which meets a creature
 * meets in its life, so it moves the final stat total by a few points on its
 * own. With every farm starting in month 0 that phase is *perfectly correlated
 * with generation index*: generation 2 is a month-8 creature in all 2000
 * farms, generation 3 a month-0 one, and the difference between their medians
 * reads as a ratchet regression when it is the calendar.
 *
 * Spreading the farms across the year decorrelates the two. Each generation's
 * pool then covers every phase in the same proportion, phase cancels out of
 * the median, and the generation-to-generation difference is the ratchet's
 * alone. Same fix as ADR 0009, one level up: that one stopped reading a
 * creature's age off the farm's clock, this one stops reading a generation's
 * strength off the farm's phase (ADR 0012).
 *
 * A function of the seed rather than a draw, so a farm is still reproducible
 * from its seed alone.
 */
export function farmStartMonth(seed: number, content: Content): number {
    const year = content.tuning.calendar.monthsPerYear
    return ((seed % year) + year) % year
}

/**
 * A policy that stops making progress would otherwise spin forever, and in
 * chained mode it could also stall at a succession rather than at a month.
 * Either way the reducer's identity is the exact condition.
 */
function assertProgress(before: State, after: State, policyName: string): void {
    if (before === after) {
        throw new Error(
            `harness: policy '${policyName}' emitted an action with no effect at farm month ${String(before.month)}`,
        )
    }
}

/** Drives one creature to death and measures it, dating everything from its arrival. */
function observe(
    start: State,
    policy: Policy,
    content: Content,
    offspring: boolean,
    policyName: string,
): { readonly result: GenerationResult; readonly state: State } {
    const arrivalMonth = start.month
    const coachesAtArrival = start.coaches.length

    // Rank is observed between reductions rather than reconstructed afterwards:
    // the state carries the rank a creature holds, not when it earned it.
    const promotionAge: Record<string, number | null> = {}
    for (const rank of CLIMBABLE_RANKS) {
        promotionAge[rank] = null
    }
    let monthsToPeak = 0

    let state = start
    while (state.creature.lifespan > 0) {
        const next = reduce(state, policy(state, content), content)
        assertProgress(state, next, policyName)
        if (next.creature.rank !== state.creature.rank) {
            const age = next.month - arrivalMonth
            promotionAge[next.creature.rank] = age
            monthsToPeak = age
        }
        state = next
    }

    const peakRank = rankIndex(state.creature.rank)
    const topAge = promotionAge[TOP_RANK]
    const floor = perfectClimbAgeFor(state.creature.rank, arrivalMonth, content)
    // The floor is the fastest the calendar allows, so this cannot go negative;
    // the clamp is against a content change making it lie, not against arithmetic.
    const monthsBeyondFloor = Math.max(0, monthsToPeak - floor)

    return {
        result: {
            generation: state.generation,
            lifetimeMonths: state.month - arrivalMonth,
            peakRank,
            monthsToPeak,
            monthsBeyondFloor,
            promotionAge,
            climbOrder: climbKey(peakRank, monthsBeyondFloor, content),
            finalStatTotal: statTotal(state.creature.stats),
            techniquesKnown: state.creature.techniques,
            finalMoney: state.money,
            farmMonthAtDeath: state.month,
            capHit: STAT_IDS.some((stat) => state.creature.stats[stat] >= content.tuning.stats.cap),
            offspring,
            coachesAtArrival,
            perfectClimb: topAge !== null && topAge !== undefined && topAge <= perfectClimbAge(arrivalMonth, content),
        },
        state,
    }
}

/**
 * Drives `generations` creatures on one farm under a chained policy. The last
 * creature is not succeeded: a farm stops at the death of its last creature,
 * and a succession nobody measures is a succession nobody needs.
 *
 * `startMonth` is which month of the year the farm opens in, and it defaults
 * to the first. One farm read on its own is a month-0 farm, which is what the
 * CLI prints; the population sampler passes `farmStartMonth` instead, so a
 * *sample* of farms spreads across the calendar (ADR 0012).
 */
export function runFarm(
    policy: Policy,
    seed: number,
    keyword: string,
    content: Content,
    generations: number,
    policyName = 'anonymous',
    startMonth = 0,
): readonly GenerationResult[] {
    let state = initialState(seed, keyword, content, startMonth)
    const results: GenerationResult[] = []
    let offspring = false

    for (let generation = 0; generation < generations; generation += 1) {
        const observed = observe(state, policy, content, offspring, policyName)
        results.push(observed.result)
        state = observed.state
        if (generation === generations - 1) {
            break
        }

        const succession = policy(state, content)
        const next = reduce(state, succession, content)
        assertProgress(state, next, policyName)
        offspring = succession.type === 'succeed' && succession.legacy === 'offspring'
        state = next
    }

    return results
}
