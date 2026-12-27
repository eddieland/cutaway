/**
 * One lifecycle, start to death, under one policy. The unit of work behind
 * every number in the snapshot.
 */
import type { Content, RankId } from '@content/schema/index.ts'
import type { Policy } from '@policies/index.ts'
import type { State } from '@sim/index.ts'
import { initialState, RANK_IDS, rankIndex, reduce, statTotal } from '@sim/index.ts'

/** Every rank a creature can be promoted to: the ladder minus its bottom rung. */
export const CLIMBABLE_RANKS: readonly RankId[] = RANK_IDS.slice(1)

/** Month each rank above `E` was first held, or null for one never reached. */
export type PromotionMonths = Readonly<Record<string, number | null>>

export interface RunResult {
    /** Months the creature lived. */
    readonly lifetimeMonths: number
    /** Highest rank held, as an ordinal. Rank never decreases, so this is the last one. */
    readonly peakRank: number
    /** For each rank above `E`, the month it was first held. */
    readonly promotionMonth: PromotionMonths
    /** The purse at death. */
    readonly finalMoney: number
    /** Sum of the six stats at death. Secondary to rank. */
    readonly finalStatTotal: number
    /** The technique ids it knew at death, in the order it came to know them. */
    readonly techniquesKnown: readonly string[]
    /** Bracket rounds won over the whole life, across every meet entered. */
    readonly roundsWon: number
    /** Bracket rounds fought over the whole life. A lost round is still fought. */
    readonly roundsFought: number
}

/**
 * How often this creature won the round it was actually in, in thousandths,
 * or 0 for a life that never entered a meet.
 *
 * The measure that has resolution *inside* a rank. Climb order is peak rank
 * with a speed tiebreak, so once a creature's rank is pinned -- and on the
 * committed ladder three quarters of keywords pin at `C` -- it is a step
 * function sitting on a step and no technique can move it. Winning rounds
 * moves whatever the ladder does, which is what makes it the right measure
 * for a question about how a creature fights rather than how far it climbs
 * (ADR 0012).
 */
export function roundWinShare(result: RunResult, scale: number): number {
    if (result.roundsFought === 0) {
        return 0
    }
    return Math.trunc((result.roundsWon * scale) / result.roundsFought)
}

/**
 * A policy that stops making progress would otherwise spin forever. The
 * reducer is the identity on inapplicable actions, so "the state did not
 * change" is the exact condition, and it is a bug in the policy, not a
 * balance result.
 */
function assertProgress(before: State, after: State, policyName: string): void {
    if (before === after) {
        throw new Error(
            `harness: policy '${policyName}' emitted an action with no effect at month ${String(before.month)}`,
        )
    }
}

/** Drives `policy` from the creature `keyword` reads to until lifespan hits 0. */
export function runLifecycle(
    policy: Policy,
    seed: number,
    keyword: string,
    content: Content,
    policyName = 'anonymous',
): RunResult {
    return runLifecycleFrom(policy, initialState(seed, keyword, content), content, policyName)
}

/**
 * The same, from a state the caller already has. The sweep's corners are the
 * reason it exists: a corner is a creature no keyword reads to, so the harness
 * assembles its farm from plain data rather than asking the sim for an entry
 * point that would let any client seat any creature and make the shrine a
 * suggestion.
 */
export function runLifecycleFrom(policy: Policy, start: State, content: Content, policyName = 'anonymous'): RunResult {
    let state = start

    // Rank is observed between reductions rather than reconstructed afterwards:
    // the state carries the rank a creature holds, not the month it earned it.
    const promotionMonth: Record<string, number | null> = {}
    for (const rank of CLIMBABLE_RANKS) {
        promotionMonth[rank] = null
    }

    // Meets are counted between reductions for the same reason ranks are: the
    // ledger carries the meet this month held, and `advance_month` clears it, so
    // a tally kept here sees every one and a tally reconstructed afterwards sees
    // the last.
    let roundsWon = 0
    let roundsFought = 0

    while (state.creature.lifespan > 0) {
        const next = reduce(state, policy(state, content), content)
        assertProgress(state, next, policyName)
        if (next.creature.rank !== state.creature.rank) {
            promotionMonth[next.creature.rank] = next.month
        }
        const meet = next.ledger.tournament
        if (meet !== null && meet !== state.ledger.tournament) {
            roundsWon += meet.roundsWon
            // A bracket stops at the first loss, so a meet it did not win holds one
            // more round than it won.
            roundsFought += meet.won ? meet.roundsWon : meet.roundsWon + 1
        }
        state = next
    }

    return {
        lifetimeMonths: state.month - start.arrival,
        peakRank: rankIndex(state.creature.rank),
        promotionMonth,
        finalMoney: state.money,
        finalStatTotal: statTotal(state.creature.stats),
        techniquesKnown: state.creature.techniques,
        roundsWon,
        roundsFought,
    }
}
