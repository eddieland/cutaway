/**
 * What a creature knows and which of it comes out in a battle.
 *
 * Three functions and one rule each. `innateTechniques` says what a breed
 * arrives with; `learnTechniques` says what a month of training added;
 * `selectTechnique` says what a side does with this action. The learning
 * predicate and the selection rule live here and nowhere else -- the
 * resolver, the reducer, and every policy read them from this file rather
 * than restating them.
 *
 * Nothing here draws. Learning is an integer comparison against the post-gain
 * stats, and selection is a function of the known list, the stance, and
 * whether a ward is already up. The RNG stream is the seed's alone, and
 * techniques do not touch it (AGENTS.md invariant 1).
 *
 * `state.ts` seats a newborn's innate list from here, so this file names no
 * type from `state.ts`: `Learner` below is the structural shape learning
 * reads, exactly as `shrine.ts` declares its own `Block` rather than
 * importing `Stats`. A cycle between the two would make the boundaries
 * meaningless.
 */
import type { Content, StatId, Technique, TechniqueClass } from '@content/schema/index.ts'
import { STAT_IDS, TECHNIQUE_CLASSES } from '@content/schema/index.ts'

export { TECHNIQUE_CLASSES }
export type { Technique, TechniqueClass }

/** What learning reads off a creature. Structurally the `Creature` of `state.ts`. */
export interface Learner {
    readonly origin: { readonly breed: string }
    readonly stats: Readonly<Record<StatId, number>>
    readonly techniques: readonly string[]
}

/**
 * The techniques a creature of `breed` is born knowing, in content order.
 * Content validation guarantees at least one of them is an attack, which is
 * what makes selection total without a fallback the sim has to invent.
 */
export function innateTechniques(breed: string, content: Content): readonly string[] {
    return content.techniques
        .filter((technique) => technique.innate && technique.breeds.includes(breed))
        .map((technique) => technique.id)
}

/** Whether every threshold on `technique` is met by `stats`. */
function meetsThresholds(technique: Technique, stats: Readonly<Record<StatId, number>>): boolean {
    return STAT_IDS.every((stat) => technique.requires[stat] <= stats[stat])
}

/**
 * The creature's list after training `drill`, in the order it came to know
 * things: what it already knew, then every technique in content order that
 * its breed may learn, that this drill teaches, and whose thresholds its
 * stats now meet.
 *
 * Called with the *post-gain* creature, so a creature one point short learns
 * in the month it crosses and a threshold means "reached" rather than
 * "already had" (design D5). Returns the input list by reference when nothing
 * was learned, so the common month allocates nothing.
 */
export function learnTechniques(creature: Learner, drill: string, content: Content): readonly string[] {
    const known = creature.techniques
    let learned: string[] | null = null

    for (const technique of content.techniques) {
        if (technique.drill !== drill) {
            continue
        }
        if (!technique.breeds.includes(creature.origin.breed)) {
            continue
        }
        if (known.includes(technique.id)) {
            continue
        }
        if (!meetsThresholds(technique, creature.stats)) {
            continue
        }
        learned ??= [...known]
        learned.push(technique.id)
    }

    return learned ?? known
}

/**
 * A technique the creature's breed may still learn: which one, which drill
 * teaches it, and how far each stat still is from its threshold.
 *
 * A prospect is not a plan. It says what is true of the creature now, and
 * nothing about whether the drill is worth the month -- that judgment is the
 * player's and the policy's, and neither belongs in the sim.
 */
export interface Prospect {
    readonly technique: Technique
    /** The drill that teaches it. Every prospect has one; see below. */
    readonly drill: string
    /** `max(0, requires[s] - stats[s])` per stat. All zeroes means "next month". */
    readonly shortfall: Readonly<Record<StatId, number>>
}

/**
 * Everything `creature`'s breed may still learn, in content order.
 *
 * Draws nothing and reads nothing but its arguments, so a screen can ask it
 * every frame and a policy could ask it every month without moving the
 * stream (AGENTS.md invariant 1).
 *
 * It agrees with `learnTechniques` by construction: a prospect whose
 * shortfall is 0 on every stat is exactly one that training its drill would
 * append this month, which is the property the techniques spec asserts.
 *
 * "May still learn" means a drill teaches it. Content validation makes
 * `innate` and `drill` exact opposites -- an innate technique names no drill
 * and has no thresholds -- and a newborn is seated with every innate
 * technique its breed has, so on every reachable creature "of its breed and
 * not known" and "of its breed, not known, and taught by a drill" are the
 * same list. A hand-built creature missing an innate technique is the one
 * divergence, and it is not a prospect: nothing teaches it.
 */
export function techniqueProspects(creature: Learner, content: Content): readonly Prospect[] {
    const prospects: Prospect[] = []

    for (const technique of content.techniques) {
        const drill = technique.drill
        if (drill === undefined) {
            continue
        }
        if (!technique.breeds.includes(creature.origin.breed)) {
            continue
        }
        if (creature.techniques.includes(technique.id)) {
            continue
        }

        const shortfall: Record<StatId, number> = {} as Record<StatId, number>
        for (const stat of STAT_IDS) {
            const missing = technique.requires[stat] - creature.stats[stat]
            shortfall[stat] = Math.max(missing, 0)
        }
        prospects.push({ technique, drill, shortfall })
    }

    return prospects
}

/**
 * The classes a side considers this action: its stance first, then the rest
 * in canonical order. The canonical order is what decides fallbacks and ties
 * and nothing else -- the stance is what the player named.
 */
function classOrder(stance: TechniqueClass): readonly TechniqueClass[] {
    return [stance, ...TECHNIQUE_CLASSES.filter((className) => className !== stance)]
}

/**
 * The technique a side uses for this action, or `undefined` when it knows
 * nothing content has.
 *
 * Walk the classes in stance order; skip `ward` entirely while a ward is
 * already held, which is what keeps the ward stance from being a stall (a
 * side in `ward` alternates bracing and swinging, and never wards twice);
 * take the first class with a candidate, highest `power` first and earliest
 * in the known list on a tie.
 *
 * Power is the within-class key because it is the one number every technique
 * of a class shares a meaning for; comparing a ward's block share against a
 * strike's damage multiplier would not be comparing anything. Earliest known
 * is content order for the innate techniques and learn order after, and learn
 * order is deterministic.
 *
 * The same function serves the challenger and the opponent: a side is a list,
 * a stance, and a ward, whichever corner it stands in.
 */
export function selectTechnique(
    known: readonly Technique[],
    stance: TechniqueClass,
    warded: boolean,
): Technique | undefined {
    for (const className of classOrder(stance)) {
        if (warded && className === 'ward') {
            continue
        }
        let best: Technique | undefined
        for (const technique of known) {
            if (technique.class !== className) {
                continue
            }
            if (best === undefined || technique.power > best.power) {
                best = technique
            }
        }
        if (best !== undefined) {
            return best
        }
    }
    return undefined
}
