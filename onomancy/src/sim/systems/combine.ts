/**
 * Combine a retiring creature with a shrine newborn to produce offspring. The
 * other half of the prestige ratchet.
 *
 * The offspring starts at its own origin's base stats plus `combine.inheritance`
 * of the parent's *surplus* -- what the parent trained above its own origin's
 * base. Both bases are the shrine's readings and not their breeds' centres:
 * measuring the surplus against the parent's own base is what lets an
 * offspring of any keyword inherit work rather than pedigree, and landing it
 * on the child's own base is what keeps the child the creature its keyword
 * named (AGENTS.md invariant 7).
 *
 * Along a chain of offspring the surplus obeys `s_n = f * s_{n-1} + G`, one
 * lifetime of training `G` per generation, so it converges to `G / (1 - f)`
 * exactly when `f < 1`. Content validation rejects `f >= scale`; the stat cap
 * is a second, independent bound, and the harness's cap-hit assertion exists
 * to prove the first one did the work.
 */
import type { StatId, Tuning } from '@content/schema/index.ts'
import { STAT_IDS } from '@content/schema/index.ts'

import { clamp, idiv } from '../math.ts'
import type { Stats } from '../state.ts'
import type { Origin } from './shrine.ts'

/**
 * The stats an offspring of `parent` arrives with. No RNG draw: inheritance
 * is exact, so a succession is replayable without touching the stream.
 */
export function offspringStats(parent: Stats, from: Origin, to: Origin, tuning: Tuning): Stats {
    const { inheritance } = tuning.combine
    const stats: Record<StatId, number> = {} as Record<StatId, number>

    for (const stat of STAT_IDS) {
        const surplus = parent[stat] - from.base[stat]
        const inherited = surplus > 0 ? idiv(surplus * inheritance, tuning.scale) : 0
        stats[stat] = clamp(to.base[stat] + inherited, 0, tuning.stats.cap)
    }

    return stats
}
