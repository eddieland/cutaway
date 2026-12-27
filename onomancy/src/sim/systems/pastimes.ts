/**
 * Pastimes: a month spent on neither work nor rest.
 *
 * Each one is a row of signed changes, applied once and clamped. Some open at
 * a later farm generation, so a succession brings something new to do.
 */
import type { Content, Pastime, Tuning } from '@content/schema/index.ts'

import { clamp } from '../math.ts'
import type { Creature, State } from '../state.ts'
import { feel } from './temper.ts'

/** Whether this farm has lived long enough to know the pastime. */
export function isOpen(state: State, pastime: Pastime): boolean {
    return state.generation >= pastime.opensAt
}

/** The pastimes this farm may choose from, in content order. */
export function openPastimes(state: State, content: Content): readonly Pastime[] {
    return content.pastimes.filter((pastime) => isOpen(state, pastime))
}

/** The creature after the pastime. The gain is flat: no affinity, no coach, no jitter. */
export function applyPastime(creature: Creature, pastime: Pastime, tuning: Tuning): Creature {
    const { gain } = pastime
    const stats =
        gain === undefined
            ? creature.stats
            : {
                  ...creature.stats,
                  [gain.stat]: clamp(creature.stats[gain.stat] + gain.amount, 0, tuning.stats.cap),
              }
    return feel(
        {
            ...creature,
            stats,
            fatigue: clamp(creature.fatigue + pastime.fatigue, 0, tuning.fatigue.cap),
            stress: clamp(creature.stress + pastime.stress, 0, tuning.stress.cap),
            weight: clamp(creature.weight + pastime.weight, 0, tuning.weight.cap),
        },
        pastime.spirits,
        pastime.bond,
        tuning,
    )
}
