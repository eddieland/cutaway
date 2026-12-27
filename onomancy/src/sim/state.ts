/**
 * The State type: plain, serializable, versioned data. Includes the RNG state
 * so replay is total.
 *
 * Nothing here is a class and nothing holds a reference to content. A state
 * is exactly what `JSON.stringify` says it is.
 */
import type { Content, RankId, StatId, TechniqueClass } from '@content/schema/index.ts'
import { RANK_IDS, STAT_IDS } from '@content/schema/index.ts'

import type { RngState } from './rng.ts'
import { seedRng } from './rng.ts'
import type { Habits } from './systems/habits.ts'
import { innateHabits } from './systems/habits.ts'
import type { Origin } from './systems/shrine.ts'
import { consultShrine } from './systems/shrine.ts'
import { innateTechniques } from './systems/techniques.ts'
import { restingSpirits } from './systems/temper.ts'

/** What a player says to a moment. A closed set, and the order a client offers it in. */
export const ANSWERS = ['praise', 'scold'] as const

export type Answer = (typeof ANSWERS)[number]

/** Bumped when the shape changes in a way a saved state would notice. */
export const STATE_VERSION = 7

/**
 * Re-exported from the system that produces it. The reading lives beside the
 * shrine so `state.ts` depends on it and not the other way round; a cycle
 * between the two would make the boundaries meaningless.
 */
export type { Origin } from './systems/shrine.ts'

export type Stats = Readonly<Record<StatId, number>>

/** What the player did with this month. Cleared by `advance_month`. */
export type Regimen = 'none' | 'train' | 'rest' | 'play' | 'compete'

/** How this month's tournament went. Transient: the ledger clears it. */
export interface TournamentResult {
    readonly id: string
    /** The class the creature led with. Named on entry; the ledger remembers it. */
    readonly stance: TechniqueClass
    readonly roundsWon: number
    readonly won: boolean
}

/** Something the creature did this month, and what was said about it. */
export interface Moment {
    /** The habit it showed. */
    readonly habit: string
    /** `none` while the moment is open. An answer is given once. */
    readonly answer: 'none' | Answer
}

export interface Ledger {
    readonly regimen: Regimen
    readonly fed: boolean
    readonly tournament: TournamentResult | null
    /** What the creature did after the month's regimen action, if anything. */
    readonly moment: Moment | null
}

export interface Creature {
    /**
     * What the shrine read from this creature's keyword: its breed, its own
     * base stats and affinities, its starting lifespan, and the keyword itself.
     * A creature has no `breed` field of its own; its breed is `origin.breed`.
     */
    readonly origin: Origin
    readonly stats: Stats
    readonly fatigue: number
    readonly stress: number
    readonly fullness: number
    readonly weight: number
    /** Months left to live. Only ever spent. */
    readonly lifespan: number
    /** Position on the ladder. Only ever climbed. */
    readonly rank: RankId
    /**
     * The technique ids it knows, in the order it came to know them: its
     * breed's innate ones in content order, then whatever training taught it.
     *
     * Ids rather than techniques, because a state is plain data and content is
     * an argument. An id content no longer has is skipped in the ring rather
     * than thrown on, which is what keeps `reduce` total across a content edit.
     */
    readonly techniques: readonly string[]
    /** How it feels this season. Drifts toward a point its temper sets. */
    readonly spirits: number
    /** What it thinks of you. */
    readonly bond: number
    /** Strength per habit id. A habit it never showed reads 0. */
    readonly habits: Habits
    /** How much praise it has had lately. The more, the less the next is worth. */
    readonly indulgence: number
    /**
     * The food ids it has eaten, in the order it first ate them. What the farm
     * knows of its tastes is read off this and never off the origin.
     */
    readonly tasted: readonly string[]
}

/**
 * A retired creature, kept for what it teaches. Immutable once written: the
 * stats are the ones it died holding, and nothing recomputes them (ADR 0008).
 */
export interface Coach {
    readonly breed: string
    readonly stats: Stats
}

export interface State {
    readonly version: number
    readonly seed: number
    readonly rng: RngState
    /** Months elapsed on the farm. Never reset; a succession does not cost one. */
    readonly month: number
    /**
     * The farm month the current creature arrived in. 0 for the first one, and
     * set to `month` by every succession.
     *
     * Its age is `month - arrival`. The farm's clock never resets, so without
     * this nothing downstream can tell a creature's own months from the farm's,
     * and anything phased off `month` silently drifts generation to generation
     * (ADR 0009).
     */
    readonly arrival: number
    /** The farm's purse. Belongs to the farm, not the creature. */
    readonly money: number
    /** 0 for the first creature, incremented by every `succeed`. */
    readonly generation: number
    readonly creature: Creature
    /** At most `coach.slots` entries, in the order they were seated. */
    readonly coaches: readonly Coach[]
    readonly ledger: Ledger
}

/** A month in which nothing has happened yet. */
export const EMPTY_LEDGER: Ledger = { regimen: 'none', fed: false, tournament: null, moment: null }

/** Aliveness is derived, never stored. */
export function isAlive(state: State): boolean {
    return state.creature.lifespan > 0
}

/**
 * Months the current creature has lived, as opposed to months the farm has
 * existed. The farm's clock runs on; a creature's starts at its succession.
 *
 * Anything that means "how long has *this* creature been at it" reads this and
 * never `state.month` (ADR 0009).
 */
export function creatureAge(state: State): number {
    return state.month - state.arrival
}

/** Sum of the six stats. The harness's strength metric. */
export function statTotal(stats: Stats): number {
    return STAT_IDS.reduce((total, stat) => total + stats[stat], 0)
}

export function findBreed(content: Content, breedId: string) {
    return content.breeds.find((breed) => breed.id === breedId)
}

export function findDrill(content: Content, drillId: string) {
    return content.drills.find((drill) => drill.id === drillId)
}

export function findFood(content: Content, foodId: string) {
    return content.foods.find((food) => food.id === foodId)
}

export function findPastime(content: Content, pastimeId: string) {
    return content.pastimes.find((pastime) => pastime.id === pastimeId)
}

export function findTournament(content: Content, tournamentId: string) {
    return content.tournaments.find((tournament) => tournament.id === tournamentId)
}

export function findTechnique(content: Content, techniqueId: string) {
    return content.techniques.find((technique) => technique.id === techniqueId)
}

/** The rank every creature starts at: the bottom of the ladder. */
export function startingRank(): RankId {
    return RANK_IDS[0]
}

/**
 * A creature as it arrives: its origin's base stats, clean meters, its
 * origin's lifespan, the bottom of the ladder. Shared by `initialState` and
 * every succession, so an arrival is the same event whether it is the farm's
 * first or its ninth.
 *
 * Lifespan comes from the origin, not from the breed: the shrine's offset is
 * part of what a keyword decided, and a successor starting at its breed's
 * months rather than its own would quietly undo it (AGENTS.md invariant 2).
 * Weight comes from the breed, because the shrine does not vary weight.
 *
 * `stats` and `habits` are overrides rather than a second function: an
 * offspring differs from a newborn in those two and in nothing else.
 *
 * Techniques come from the breed, never from the parent: an offspring
 * inherits surplus, and a coach teaches nothing. So every arrival starts over
 * on what it knows, whatever the legacy (generational-ratchet spec).
 */
export function newborn(
    origin: Origin,
    content: Content,
    stats: Stats = origin.base,
    habits: Habits = innateHabits(origin.temper, content),
): Creature {
    const breed = findBreed(content, origin.breed)
    return {
        origin,
        stats: { ...stats },
        fatigue: 0,
        stress: 0,
        fullness: content.tuning.fullness.initial,
        weight: breed?.baseWeight ?? 0,
        lifespan: origin.lifespanMonths,
        rank: startingRank(),
        techniques: innateTechniques(origin.breed, content),
        spirits: restingSpirits(origin.temper, content.tuning),
        bond: content.tuning.bond.initial,
        habits,
        indulgence: 0,
        tasted: [],
    }
}

/**
 * A newborn farm under `seed`, seated with whatever `keyword` reads to.
 *
 * The keyword decides who arrives and the seed decides how the dice fall: the
 * shrine touches no RNG, so the state's stream is still derived from the seed
 * alone and two runs of the same seed start bit-identical whatever they are
 * called. Any string is a keyword, the empty one included.
 *
 * `startMonth` is which month of the farm's calendar the first creature
 * arrives in, and it defaults to the first. Time is an input to the reducer,
 * so where a farm starts on the calendar is an argument like any other; the
 * harness uses it to spread a sample across the year rather than pinning
 * every farm to the same phase (ADR 0012). It moves nothing but the clock:
 * `month` and `arrival` start equal, so the creature's age is 0 either way.
 */
export function initialState(seed: number, keyword: string, content: Content, startMonth = 0): State {
    return {
        version: STATE_VERSION,
        seed,
        rng: seedRng(seed),
        month: startMonth,
        arrival: startMonth,
        money: content.tuning.money.initial,
        generation: 0,
        creature: newborn(consultShrine(keyword, content), content),
        coaches: [],
        ledger: EMPTY_LEDGER,
    }
}
