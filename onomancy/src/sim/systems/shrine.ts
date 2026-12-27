/**
 * The shrine: a keyword, hashed, becomes a creature.
 *
 * The digest is frozen (`../hash.ts`, ADR 0010). This module is not: it turns
 * a digest into an origin through bands that live in `tuning.json`, because
 * how wide a band is *is* balance. The split is the point of ADR 0010 -- the
 * algorithm never changes and the bands are read against the harness.
 *
 * A reading is a function of the keyword and content alone. It draws nothing:
 * the keyword decides who arrives and the seed decides how the dice fall, and
 * the RNG state after `initialState` is still derived from the seed by itself.
 *
 * Nothing here compares a keyword, a digest, or a lane against a literal. No
 * keyword is special, there is no lookup table, and there are no reserved
 * words -- which is the whole claim ADR 0007 makes about the shrine.
 */
import type { Content, StatId, TemperId } from '@content/schema/index.ts'
import { STAT_IDS, TEMPER_IDS } from '@content/schema/index.ts'

import type { Digest } from '../hash.ts'
import { keywordDigest, lane, laneToRange, SHRINE_VERSION } from '../hash.ts'

/** A value per stat. Structurally the `Stats` of `state.ts`. */
type Block = Readonly<Record<StatId, number>>

/**
 * Everything the shrine decided about a creature, carried in its state.
 *
 * It lives in state rather than being recomputed because three consumers need
 * it and only one of them could look it up: training reads the affinity every
 * month, `combine` reads the parent's base at succession, and a disposition
 * policy reads the line's keyword to name the successor. A policy is a pure
 * function of the state, so anything it cannot read from the state it cannot
 * know -- that is the lesson of ADR 0009, and it is why the keyword is state.
 *
 * `version` is here so a state says which shrine read it.
 */
export interface Origin {
    /** The `SHRINE_VERSION` that produced this reading. */
    readonly version: number
    /** The keyword, exactly as given: no trimming, no folding, no normalisation. */
    readonly keyword: string
    readonly breed: string
    /** Stats the creature is born with: its breed's, offset by the shrine. */
    readonly base: Block
    /** Its own training multipliers, in scale units. Not its breed's. */
    readonly affinity: Block
    /** Starting lifespan in months: its breed's, offset by the shrine. */
    readonly lifespanMonths: number
    /** What it is like, in `[-spread, +spread]` on every axis. 0 is neither end. */
    readonly temper: Readonly<Record<TemperId, number>>
    /** The food it loves, and the one it hates. Never the same one. */
    readonly loves: string
    readonly hates: string
}

/** Lane 0 chooses the breed; the offsets follow it. */
const BREED_LANE = 0
const FIRST_BASE_LANE = 1
const FIRST_AFFINITY_LANE = FIRST_BASE_LANE + STAT_IDS.length
const LIFESPAN_LANE = FIRST_AFFINITY_LANE + STAT_IDS.length
const FIRST_TEMPER_LANE = LIFESPAN_LANE + 1
const LOVES_LANE = FIRST_TEMPER_LANE + TEMPER_IDS.length
const HATES_LANE = LOVES_LANE + 1

/**
 * Lanes a reading consumes: one for the breed, one per stat for the base
 * offsets, one per stat for the affinity offsets, one for lifespan, one per
 * temper axis, and one each for the loved and the hated food.
 *
 * The character lanes came last and moved none of the ones before them,
 * because every lane is expanded independently from the digest pair. A keyword
 * therefore kept its breed, its stats, and its lifespan when it gained a
 * temper. `content` is
 * taken so the signature does not move on the day the stat set becomes
 * content-driven rather than the fixed `STAT_IDS`.
 */
export function laneCount(_content: Content): number {
    return HATES_LANE + 1
}

/** The first `count` lanes of a digest, in order. */
export function lanes(digest: Digest, count: number): readonly number[] {
    const drawn: number[] = []
    for (let index = 0; index < count; index += 1) {
        drawn.push(lane(digest, index))
    }
    return drawn
}

/**
 * The two foods a pair of lanes chooses. The hated one is drawn from the foods
 * that are left, so the two never coincide. Content validation guarantees two
 * foods; the empty id is the total answer for content that has none.
 */
function readTastes(drawn: readonly number[], content: Content): { readonly loves: string; readonly hates: string } {
    const foods = content.foods.map((food) => food.id)
    const loves = foods[laneToRange(drawn[LOVES_LANE] ?? 0, 0, foods.length - 1)] ?? ''
    const others = foods.filter((food) => food !== loves)
    const hates = others[laneToRange(drawn[HATES_LANE] ?? 0, 0, others.length - 1)] ?? ''
    return { loves, hates }
}

/**
 * The reading, given the lanes. Split out from `consultShrine` so the harness
 * can read a *corner* -- the pointwise weakest or strongest creature a set of
 * bands allows for one breed -- by handing in lanes no keyword may ever
 * produce, and so a test can hold the digest still while the bands move.
 *
 * Every offset is `laneToRange(lane, -spread, +spread)`, which is monotone in
 * the lane and monotone in the spread: two keywords keep their order on an
 * axis whatever the band's width, and widening a band rescales the population
 * rather than replacing it.
 */
export function readOrigin(keyword: string, drawn: readonly number[], content: Content): Origin {
    const { shrine } = content.tuning
    const breeds = content.breeds
    const chosen = breeds[laneToRange(drawn[BREED_LANE] ?? 0, 0, breeds.length - 1)]
    if (chosen === undefined) {
        throw new Error('sim: content has no breeds')
    }

    const base: Record<StatId, number> = { ...chosen.baseStats }
    const affinity: Record<StatId, number> = { ...chosen.affinity }

    for (const [index, stat] of STAT_IDS.entries()) {
        const baseLane = drawn[FIRST_BASE_LANE + index] ?? 0
        const affinityLane = drawn[FIRST_AFFINITY_LANE + index] ?? 0
        base[stat] = chosen.baseStats[stat] + laneToRange(baseLane, -shrine.base.spread, shrine.base.spread)
        affinity[stat] =
            chosen.affinity[stat] + laneToRange(affinityLane, -shrine.affinity.spread, shrine.affinity.spread)
    }

    const lifespanLane = drawn[LIFESPAN_LANE] ?? 0
    const lifespanMonths =
        chosen.lifespanMonths + laneToRange(lifespanLane, -shrine.lifespan.spread, shrine.lifespan.spread)

    const temper: Record<TemperId, number> = {} as Record<TemperId, number>
    for (const [index, axis] of TEMPER_IDS.entries()) {
        const temperLane = drawn[FIRST_TEMPER_LANE + index] ?? 0
        // `0 - spread` and not `-spread`: at a zero band the second is -0, which JSON loses.
        temper[axis] = laneToRange(temperLane, 0 - shrine.temper.spread, shrine.temper.spread)
    }

    return {
        version: SHRINE_VERSION,
        keyword,
        breed: chosen.id,
        base,
        affinity,
        lifespanMonths,
        temper,
        ...readTastes(drawn, content),
    }
}

/**
 * What a keyword reads to, under this content and this tuning. The one door
 * into the game: every creature the sim ever seats comes through here.
 *
 * Content validation guarantees the result is a valid creature -- base stats
 * inside `[0, stats.cap]`, positive affinity on every stat, positive lifespan
 * -- before any action is reduced, for every keyword and not just the sampled
 * ones. That is what makes this function total without a clamp.
 */
export function consultShrine(keyword: string, content: Content): Origin {
    return readOrigin(keyword, lanes(keywordDigest(keyword), laneCount(content)), content)
}
