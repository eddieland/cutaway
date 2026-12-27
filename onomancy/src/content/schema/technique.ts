/**
 * Schema for `data/techniques.json`: what a creature learns and what it
 * fights with.
 *
 * Technique classes are fixed here rather than being content ids, unlike
 * breeds or drills. The whole harness question is "does any class sweep", and
 * that needs a closed set the type checker can see: the `stance` payload on
 * `enter_tournament`, the three stance policies, and the liveness assertion
 * all range over it. A fourth class is a design decision, not a content edit
 * (design D3).
 *
 * Every number on a technique is that technique's, not the game's, so none of
 * them is a `tuning.json` key -- the same rule a drill's gains follow. They
 * are in `tuning.scale` units where they multiply: `power` `scale` and
 * `tempo` `scale` with `accuracy` 0 is the plain blow the resolver dealt
 * before techniques existed, which is what makes the innate-only bound exact.
 */
import { z } from 'zod'

import { statBlockSchema } from './stats.ts'

/**
 * The three jobs a technique can have, in canonical order. `strike` scales
 * with might and is checked by guard; `feint` scales with wit and pace and is
 * checked by poise; `ward` scales with guard and poise and is checked by
 * tempo, because a warded turn is a turn not attacking.
 *
 * `bypass` is what closes the triangle. A ward answers a heavy attack better
 * than a light one -- it stops a share of whatever lands next, so the bigger
 * the blow the more the brace was worth -- and without a way through, the
 * class that hits hardest is the class a warder most wants to meet. A strike
 * carries `bypass` and a feint does not: heavy attacks go through a brace and
 * quick ones do not, so strike answers ward, ward answers feint, and feint
 * answers strike on tempo and accuracy (ADR 0013).
 */
export const TECHNIQUE_CLASSES = ['strike', 'feint', 'ward'] as const

export type TechniqueClass = (typeof TECHNIQUE_CLASSES)[number]

export const techniqueClassSchema = z.enum(TECHNIQUE_CLASSES)

export const techniqueSchema = z.strictObject({
    id: z.string().min(1),
    name: z.string().min(1),
    class: techniqueClassSchema,
    /** Known at arrival by every breed in `breeds`. Then no `drill`, no thresholds. */
    innate: z.boolean(),
    /**
     * For an attack, a multiplier on the plain damage in `scale` units. For a
     * ward, the share of an incoming hit it prevents, at most `scale`.
     */
    power: z.int().nonnegative(),
    /**
     * For an attack, an offset to the plain hit chance in `scale` units, which
     * may be negative. A ward is not rolled, so its `accuracy` must be 0.
     */
    accuracy: z.int(),
    /** Multiplier on `battle.tempo.threshold` spent per use, in `scale` units. */
    tempo: z.int().positive(),
    /** For a ward, the share of the prevented damage dealt back. 0 for an attack. */
    counter: z.int().nonnegative(),
    /**
     * For an attack, the share of a held ward's block it goes through, in
     * `scale` units and at most `scale`. 0 is the plain blow, which a ward
     * stops exactly as much of as its `power` says. A ward bypasses nothing, so
     * its `bypass` must be 0.
     */
    bypass: z.int().nonnegative(),
    /** Breeds that may know it. Non-empty: a technique nobody can learn is dead. */
    breeds: z.array(z.string().min(1)).min(1),
    /** The one drill that teaches it. Absent exactly when the technique is innate. */
    drill: z.string().min(1).optional(),
    /** Six thresholds on the post-gain stats. All 0 means none. */
    requires: statBlockSchema,
})

export type Technique = z.infer<typeof techniqueSchema>

export const techniquesFileSchema = z.strictObject({
    version: z.int().positive(),
    techniques: z.array(techniqueSchema).min(1),
})
