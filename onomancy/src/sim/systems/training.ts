/**
 * Monthly regimen: stat gains. Stats never exceed the cap in tuning.
 *
 * The gain for one stat is
 *
 *   floor((N + floor(N / scale) x B) / scale^4)
 *
 * where N is `gain x intensity x affinity x penalty x jitter`, the four
 * multipliers in `tuning.scale` units, and B is the farm's coach bonus on
 * that stat (also in scale units, 0 with an empty roster -- in which case the
 * expression is `floor(N / scale^4)` bit for bit).
 *
 * N is divided by `scale` before it meets B because the five-factor numerator
 * already runs to about 3.5e13 at the shipped drills, and multiplying that by
 * `scale + B` would leave 2^53 behind. Dividing first drops less than one
 * part in 1e10 and keeps the worst case near 7e13. The double floor is
 * specified, not incidental.
 *
 * What the creature brings to the gym comes after that. Its spirits and its
 * habits add one more term M, in scale units and possibly negative, and the
 * gain is `floor((C + floor(C / scale) x M) / scale^4)` where C is the
 * coached numerator above. At neutral spirits and with no habit M is 0 and the
 * gain is the coached one bit for bit.
 *
 * `jitter` is drawn once per action, not once per stat, so a lucky month is
 * lucky across the board and this module advances the RNG by exactly one step.
 *
 * The affinity is the creature's own, read from its origin. Two creatures of
 * one breed train at different speeds when the shrine read them differently,
 * which is the band's whole purpose; at zero bands the origin's affinity is
 * the breed's and the gain is the pre-shrine one bit for bit.
 */
import type { Content, Drill, Intensity, StatId, Tuning } from '@content/schema/index.ts'
import { STAT_IDS } from '@content/schema/index.ts'

import { clamp, idiv } from '../math.ts'
import type { RngState } from '../rng.ts'
import { nextInt } from '../rng.ts'
import type { Coach, Creature, Stats } from '../state.ts'
import { coachBonus } from './coaching.ts'
import { habitBonus } from './habits.ts'
import { spiritsBonus } from './temper.ts'

export interface TrainingOutcome {
    readonly stats: Stats
    readonly rng: RngState
}

/**
 * `trainingPenaltyMultiplier` once fatigue reaches its threshold, a full
 * `scale` (no change) below it. Training tired is training badly.
 */
export function fatiguePenalty(fatigue: number, tuning: Tuning): number {
    return fatigue >= tuning.fatigue.trainingPenaltyThreshold ? tuning.fatigue.trainingPenaltyMultiplier : tuning.scale
}

/** The stats after one drill, and the RNG state left behind by its one draw. */
export function trainStats(
    creature: Creature,
    drill: Drill,
    intensity: Intensity,
    coaches: readonly Coach[],
    content: Content,
    rng: RngState,
): TrainingOutcome {
    const { tuning } = content
    const { scale } = tuning
    const [jitter, nextRng] = nextInt(rng, scale - tuning.training.jitter, scale + tuning.training.jitter)

    const gainMultiplier = tuning.intensity[intensity].gain
    const penalty = fatiguePenalty(creature.fatigue, tuning)
    const denominator = scale * scale * scale * scale
    const bonus = coachBonus(coaches, tuning)
    const mood = spiritsBonus(creature.spirits, tuning)

    const stats: Record<StatId, number> = { ...creature.stats }
    for (const stat of STAT_IDS) {
        const base = drill.gains[stat]
        if (base === 0) {
            continue
        }
        const numerator = base * gainMultiplier * creature.origin.affinity[stat] * penalty * jitter
        const coached = numerator + idiv(numerator, scale) * bonus[stat]
        const brought = Math.max(-scale, mood + habitBonus(creature.habits, 'training', content, stat))
        const felt = coached + idiv(coached, scale) * brought
        stats[stat] = clamp(creature.stats[stat] + idiv(felt, denominator), 0, tuning.stats.cap)
    }

    return { stats, rng: nextRng }
}
