/**
 * Retire a creature as a coach. Half of the prestige ratchet that makes run
 * N+1 faster than run N.
 *
 * A coach is a frozen copy of the stats a creature died holding. Its worth is
 * recomputed from those stats on every `train` rather than cached in state:
 * the state carries facts, not derived numbers.
 *
 * Every bonus here is in `tuning.scale` units and every one of them is
 * capped, twice -- once per coach, once across the roster. That is invariant
 * 7 by construction; the harness asserts it anyway.
 */
import type { StatId, Tuning } from '@content/schema/index.ts'
import { STAT_IDS } from '@content/schema/index.ts'

import { idiv } from '../math.ts'
import type { Coach, Stats } from '../state.ts'

/** What one coach is worth per stat, in scale units. Capped per stat. */
export function contribution(coach: Coach, tuning: Tuning): Stats {
    const { perPoint, perStatCap } = tuning.coach
    const per: Record<StatId, number> = {} as Record<StatId, number>
    for (const stat of STAT_IDS) {
        const raw = idiv(coach.stats[stat] * perPoint, tuning.scale)
        per[stat] = raw > perStatCap ? perStatCap : raw
    }
    return per
}

/**
 * `B[s]`: the whole roster's bonus on each stat, in scale units. The sum of
 * the per-coach contributions, capped at `coach.totalCap`.
 *
 * Summing rather than taking the best coach makes a slot a resource: a second
 * coach adds everywhere, not only where it beats the first. An empty roster
 * gives zeros, which is what keeps the training formula bit-identical to the
 * one that shipped before the ratchet.
 */
export function coachBonus(coaches: readonly Coach[], tuning: Tuning): Stats {
    const { totalCap } = tuning.coach
    const bonus: Record<StatId, number> = {} as Record<StatId, number>
    for (const stat of STAT_IDS) {
        bonus[stat] = 0
    }

    for (const coach of coaches) {
        const per = contribution(coach, tuning)
        for (const stat of STAT_IDS) {
            bonus[stat] += per[stat]
        }
    }

    for (const stat of STAT_IDS) {
        if (bonus[stat] > totalCap) {
            bonus[stat] = totalCap
        }
    }
    return bonus
}

/** Sum of a coach's contributions across the six stats. How policies rank one. */
export function contributionTotal(coach: Coach, tuning: Tuning): number {
    const per = contribution(coach, tuning)
    return STAT_IDS.reduce((total, stat) => total + per[stat], 0)
}

/**
 * The roster after seating `coach`: appended to a free slot, or written over
 * the entry at `replace`. Returns the input roster when neither is possible,
 * so the caller's applicability check and this one cannot disagree.
 */
export function withCoach(
    coaches: readonly Coach[],
    coach: Coach,
    replace: number | undefined,
    tuning: Tuning,
): readonly Coach[] {
    if (replace === undefined) {
        if (coaches.length >= tuning.coach.slots) {
            return coaches
        }
        return [...coaches, coach]
    }
    if (!Number.isInteger(replace) || replace < 0 || replace >= coaches.length) {
        return coaches
    }
    return coaches.map((seated, index) => (index === replace ? coach : seated))
}
