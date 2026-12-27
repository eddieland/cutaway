/**
 * The corner: what the player calls during a bout, and whether the creature listens.
 *
 * A called bout has two corners: one before the first action, and one when either side first falls to half its hit
 * points. In each, the opponent settles on a class to lead with. A renderer can show that as a tell. The player then
 * calls a class. The creature leads with it when it listens, and with its own stance when it does not. Whoever leads
 * with the class that beats the other hits harder and is hit less until the next corner.
 *
 * The circle is the one the techniques already draw (ADR 0013): a strike goes through a ward, a ward waits out a feint,
 * and a feint is quicker than a strike.
 *
 * All of it is data on the entry, so a meet is still one action and a replay is still the log (ADR 0018). An entry
 * without calls has no corners and draws exactly what it drew before there were any.
 */
import type { Content, TechniqueClass, Tuning } from '@content/schema/index.ts'
import { TECHNIQUE_CLASSES, TEMPER_IDS } from '@content/schema/index.ts'

import { clamp, idiv } from '../math.ts'
import type { RngState } from '../rng.ts'
import { nextInt } from '../rng.ts'
import type { Creature } from '../state.ts'

/** What each class beats. */
const BEATS: Readonly<Record<TechniqueClass, TechniqueClass>> = { strike: 'ward', feint: 'strike', ward: 'feint' }

/** How two leads compare, from the first one's side. */
export type Edge = 'ahead' | 'even' | 'behind'

export function edgeOf(mine: TechniqueClass, theirs: TechniqueClass): Edge {
    if (BEATS[mine] === theirs) {
        return 'ahead'
    }
    return BEATS[theirs] === mine ? 'behind' : 'even'
}

/** What one side of a called bout brings to its corners. */
export interface Corner {
    /** The classes called, in corner order. A corner past the end of the list was not called. */
    readonly calls: readonly TechniqueClass[]
    /** The chance that the creature listens, in scale units. */
    readonly heed: number
}

/** The chance that a creature listens to a call, in scale units: its bond, and then its temper. */
export function heedChance(creature: Creature, content: Content): number {
    const { heed } = content.tuning.corner
    let chance = heed.base + creature.bond * heed.perBond
    for (const temper of TEMPER_IDS) {
        chance += creature.origin.temper[temper] * heed.perTemper[temper]
    }
    return clamp(chance, heed.min, heed.max)
}

/** The class an opponent settles on in a corner: its own stance more often than the others. One draw. */
export function drawLead(stance: TechniqueClass, tuning: Tuning, rng: RngState): readonly [TechniqueClass, RngState] {
    const others = TECHNIQUE_CLASSES.filter((candidate) => candidate !== stance)
    const own = tuning.corner.ownStanceWeight
    const [draw, next] = nextInt(rng, 0, own + others.length - 1)
    return [others[draw - own] ?? stance, next]
}

/** A blow, after the edge its attacker has. */
export function edgedDamage(damage: number, edge: Edge, tuning: Tuning): number {
    if (edge === 'even') {
        return damage
    }
    const share = edge === 'ahead' ? tuning.scale + tuning.corner.edge : tuning.scale - tuning.corner.edge
    return Math.max(tuning.battle.damage.min, idiv(damage * share, tuning.scale))
}
