/**
 * Assertion thresholds, mirrored from the balance targets table in docs/balance.md.
 *
 * That table is the source of truth. If you change a number here, change the
 * row there in the same commit -- and expect to regenerate the snapshot.
 *
 * These are test targets, not balance constants, which is why they are here
 * and not in `tuning.json` (design.md D7).
 */
import type { RankId } from '@content/schema/index.ts'

/**
 * Minimum Cliff's delta, in thousandths, for train-heavy and rest-heavy to
 * count as meaningfully different on a metric. 330 is the conventional
 * "medium" effect size.
 */
export const TRADE_OFF_EFFECT_SIZE = 330

/**
 * The share of `balanced` runs whose peak rank is `A`, in thousandths. Two
 * sided on purpose: a floor alone would pass a ladder every run climbs, and
 * "reachable but not guaranteed" is the design claim being asserted.
 */
export const RANK_A_REACH_MIN = 50
export const RANK_A_REACH_MAX = 400

// ---------------------------------------------------------------------------
// The generational ratchet. Same rule as above: the docs/balance.md balance targets
// table is the source of truth and these mirror it.
// ---------------------------------------------------------------------------

/**
 * Minimum Cliff's delta, in thousandths, for one generation to count as
 * out-climbing the one before it. Equal to `TRADE_OFF_EFFECT_SIZE` today and
 * separate so the two can move apart: they measure different claims.
 */
export const RATCHET_EFFECT_SIZE = 330

/** Generations the climb assertion covers: 0 through `RATCHET_GENERATIONS - 1`. */
export const RATCHET_GENERATIONS = 6

/**
 * Perfect-climb share, in thousandths, at which "improve" becomes "hold". Once
 * this much of a generation reaches the top rank at the calendar's floor age,
 * the next one cannot be ahead by `RATCHET_EFFECT_SIZE`, because a tie at the
 * floor is not a win. It can only match it. So this is 1000 less that size.
 */
export const RATCHET_CEILING_SHARE = 1000 - RATCHET_EFFECT_SIZE

/**
 * Minimum median lead in final stat total, in points, for one distribution to
 * count as ahead of another. Stat totals have a standard deviation near 15, so
 * a 10-point shift is already a medium Cliff's delta; without this floor the
 * crossing assertions would pass on a rounding difference.
 */
export const RATCHET_MIN_LEAD = 25

/**
 * Ceiling on the second half of a chain's median gain as a share of the first
 * half's, in thousandths. This is the deceleration the design claims: a
 * monotone approach to a ceiling, not a compounding curve.
 */
export const RATCHET_DECAY_HALF = 500

/** Slack in stat points on the deceleration and no-regression comparisons. */
export const RATCHET_SLACK = 10

/**
 * Ceiling on the share of a generation with any stat at `stats.cap`, in
 * thousandths. A curve that is flat because the clamp caught it has not
 * decelerated, and this is what tells the two apart.
 */
export const RATCHET_CAP_HIT_MAX = 50

// ---------------------------------------------------------------------------
// The shrine sweep. Same rule again: the docs/balance.md balance targets table is
// the source of truth and these mirror it. The chi-square critical values at
// the end are arithmetic rather than targets, so they have no row.
// ---------------------------------------------------------------------------

/**
 * Significance of the breed-uniformity chi-square test, in thousandths. Not a
 * balance number: the hash is frozen, so this row is not tunable and a failure
 * is a bug in `src/sim/hash.ts` rather than a finding (ADR 0010, design D17).
 */
export const SHRINE_UNIFORMITY_ALPHA_MILLI = 10

/**
 * The rank a keyword's creature must be able to reach for the keyword not to
 * be a dead draw. `C` is the middle of the ladder.
 */
export const SHRINE_FLOOR_RANK: RankId = 'C'

/**
 * Share of a keyword's `balanced` runs that must reach the floor rank, in
 * thousandths, minimised over the sampled keywords and over the breeds' floor
 * corners. Read as "the median run of every keyword gets there": a keyword
 * whose creature reaches `C` once in forty seeds is dead for the player
 * holding it.
 */
export const SHRINE_FLOOR_SHARE = 500

/**
 * Cliff's delta, in thousandths, at which two keywords or two policies count
 * as different. Equal to `TRADE_OFF_EFFECT_SIZE` today and separate so the two
 * can move apart: they measure different claims.
 */
export const SHRINE_EFFECT_SIZE = 330

/**
 * Share of keyword pairs that must differ on the climb order, in thousandths.
 * A quarter of the time, two players comparing keywords have a real difference
 * to talk about.
 */
export const SHRINE_SPREAD_SHARE = 250

/**
 * Share of *all* sampled keywords whose decided best drill differs from the
 * population's modal best drill, in thousandths. This is the row that says
 * whether the shrine is decorative: undecided keywords count against it and
 * never for it, so a sample in which nothing is decided fails outright.
 */
export const SHRINE_CONTRARIAN_SHARE = 200

// ---------------------------------------------------------------------------
// Techniques. Same rule again: the docs/balance.md balance targets table is the
// source of truth and these mirror it. Both rows are read on the sweep's
// stance policies rather than on the reference creature, because "no class
// sweeps" and "no breed's list is a costume" are claims about the population
// of creatures and not about one of them (design D13, D16).
// ---------------------------------------------------------------------------

/**
 * Share of *all* sampled keywords whose decided best stance is each class, in
 * thousandths, minimised over the three classes.
 *
 * A minimum share rather than a cap on the modal class: a cap passes a sample
 * in which two classes split everything and the third never wins, which is a
 * dominance finding about the third class. Undecided keywords count against
 * every class and for none, so noise cannot pass it.
 */
export const TECHNIQUE_CLASS_LIVENESS = 100

/**
 * Cliff's delta on the climb order, in thousandths, at which one breed's
 * technique access counts as changing another breed's game. Equal to
 * `SHRINE_EFFECT_SIZE` today and separate so the two can move apart: they
 * measure different claims.
 */
export const TECHNIQUE_ACCESS_EFFECT_SIZE = 330

// ---------------------------------------------------------------------------
// Character. The docs/balance.md balance targets table is the source of truth and
// these mirror it. All of them are read on the climb order (ADR 0017).
// ---------------------------------------------------------------------------

/**
 * Cliff's delta, in thousandths, at which two ways to treat a creature count
 * as different. Equal to `SHRINE_EFFECT_SIZE` today and separate for the same
 * reason the others are.
 */
export const CHARACTER_EFFECT_SIZE = 330

/**
 * Share of keywords, in thousandths, for which each blanket answer beats each
 * other one. A minimum over the ordered pairs, so an answer that is never the
 * better one for anybody fails, and so does one that is never the worse.
 */
export const ANSWER_LIVENESS = 50

/** Share of keywords for which answering toward a plan beats answering at random. */
export const HABIT_PLAN_SHARE = 250

/** The most keywords for which the plan may do worse than random answers. */
export const HABIT_PLAN_COST_MAX = 50

/** Share of keywords for which giving half of the rests to pastimes climbs higher. */
export const PASTIME_SHARE = 100

// ---------------------------------------------------------------------------
// Breeds. The docs/balance.md balance targets table is the source of truth and
// these mirror it.
// ---------------------------------------------------------------------------

/** How far ahead of the second a breed must be to lead a measure, in thousandths of the second's mean. */
export const BREED_LEAD_MIN = 5

/** Measures that each breed must lead. */
export const BREED_LEADS_MIN = 1

/** The most measures that one breed may lead, as a share of them all, in thousandths. */
export const BREED_LEADS_SHARE_MAX = 400

/**
 * Breeds whose technique lists each breed is tried with, in the access
 * experiment. The next ones in content order. The number
 * of all pairs grows with the square of the breeds, and one other list is
 * enough to show that a list matters.
 */
export const ACCESS_NEIGHBOURS = 4

/**
 * Chi-square critical values at significance 0.01, in thousandths, indexed by
 * degrees of freedom minus one (so index 1 is two degrees of freedom, which is
 * what three breeds give). Arithmetic, not a target: the significance is the
 * row in the balance targets table and these are what it means.
 */
export const CHI_SQUARE_CRITICAL_MILLI: readonly number[] = [
    6635, 9210, 11345, 13277, 15086, 16812, 18475, 20090, 21666, 23209, 24725,
]

/** The critical value for `degrees` degrees of freedom, in thousandths. */
export function chiSquareCriticalMilli(degrees: number): number {
    const value = CHI_SQUARE_CRITICAL_MILLI[degrees - 1]
    if (value === undefined) {
        throw new Error(`harness: no chi-square critical value for ${String(degrees)} degrees of freedom`)
    }
    return value
}
