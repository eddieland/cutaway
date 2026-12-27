/**
 * The rank ladder. Ranks are content ids the way stat ids are: the sim
 * compares them by index and never writes a letter down.
 *
 * The ladder is ordered lowest to highest and has no demotion step, so a
 * rank ordinal is a monotonically non-decreasing number for the whole of a
 * creature's life.
 */
import { z } from 'zod'

export const RANK_IDS = ['E', 'D', 'C', 'B', 'A'] as const

export type RankId = (typeof RANK_IDS)[number]

export const rankSchema = z.enum(RANK_IDS)

/** Position on the ladder, `E` = 0 through `A` = 4. Ordering, not a score. */
export function rankIndex(rank: RankId): number {
    return RANK_IDS.indexOf(rank)
}

/** The rank one step up, or `rank` itself at the top of the ladder. */
export function nextRank(rank: RankId): RankId {
    return RANK_IDS[rankIndex(rank) + 1] ?? rank
}
