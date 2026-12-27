/**
 * Schema for `data/tuning.json`: every balance constant the sim reads.
 * A numeric literal in `src/sim` is a bug; it belongs here instead.
 *
 * Multipliers are in `scale` units, where `scale` is 1.0. Everything else
 * is a plain integer in the unit named by its key.
 */
import { z } from 'zod'

import { temperBlockSchema } from './temper.ts'

const intensitySchema = z.strictObject({
    /** Multiplier on stat gain. */
    gain: z.int().nonnegative(),
    /** Multiplier on the drill's fatigue cost. */
    fatigue: z.int().nonnegative(),
    /** Multiplier on the drill's stress cost. */
    stress: z.int().nonnegative(),
    /** Points of spirits a month of drills at this intensity costs. */
    spirits: z.int().nonnegative(),
})

const mistreatmentTermSchema = z.strictObject({
    threshold: z.int().nonnegative(),
    /** Extra months of lifespan lost per month the term applies. */
    decay: z.int().nonnegative(),
})

export const tuningSchema = z.strictObject({
    version: z.int().positive(),
    /** Fixed-point denominator. 1000 means a multiplier of 1000 is 1.0. */
    scale: z.int().positive(),
    stats: z.strictObject({ cap: z.int().positive() }),
    /** The tournament calendar repeats every `monthsPerYear` months. */
    calendar: z.strictObject({
        monthsPerYear: z.int().positive(),
    }),
    /**
     * The farm's purse. Fee in, prize out, and nothing else: food is free.
     * `boundPerMonth` is invariant 4's curve, and no prize may exceed it.
     */
    money: z.strictObject({
        initial: z.int().nonnegative(),
        boundPerMonth: z.int().nonnegative(),
    }),
    /** Everything the battle resolver reads. See the battle-resolution spec. */
    battle: z.strictObject({
        hp: z.strictObject({
            base: z.int().positive(),
            /** Hit points per point of effective grit, in scale units. */
            perGrit: z.int().nonnegative(),
        }),
        damage: z.strictObject({
            mightWeight: z.int().nonnegative(),
            guardWeight: z.int().nonnegative(),
            /** A guard wall is beaten slowly, never never. */
            min: z.int().positive(),
        }),
        hit: z.strictObject({
            /** Chance to hit at equal wit and poise, in scale units. */
            base: z.int().nonnegative(),
            /** Chance gained per point of wit over the defender's poise. */
            perPointLead: z.int().nonnegative(),
            min: z.int().nonnegative(),
            max: z.int().nonnegative(),
        }),
        tempo: z.strictObject({
            /** Tempo a side must reach to act. Pace is added to it every tick. */
            threshold: z.int().positive(),
        }),
        /** Actions across both sides before the battle is called on hit points. */
        maxActions: z.int().positive(),
        /** Separate from the training penalty so the ring and the gym tune apart. */
        fatiguePenalty: z.strictObject({
            threshold: z.int().nonnegative(),
            multiplier: z.int().nonnegative(),
        }),
        /** Charged per battle fought, win or lose. Meters only, never lifespan. */
        cost: z.strictObject({
            fatigue: z.int().nonnegative(),
            stress: z.int().nonnegative(),
        }),
    }),
    /** Called bouts (ADR 0018). An entry without calls reads none of this. */
    corner: z.strictObject({
        /** Damage gained by the side whose lead beats the other's, and lost by the other, in scale units. */
        edge: z.int().nonnegative(),
        /** How often an opponent keeps its own stance, against 1 for each other class. */
        ownStanceWeight: z.int().positive(),
        /** The chance that the creature listens, in scale units. */
        heed: z.strictObject({
            base: z.int(),
            perBond: z.int(),
            perTemper: z.strictObject({ bold: z.int(), warm: z.int(), lively: z.int(), stubborn: z.int() }),
            min: z.int().nonnegative(),
            max: z.int().nonnegative(),
        }),
    }),
    /** The keys of this object are exactly the `Intensity` union. */
    intensity: z.strictObject({
        light: intensitySchema,
        normal: intensitySchema,
        hard: intensitySchema,
    }),
    training: z.strictObject({
        /** Half-width of the per-action gain jitter, in scale units. */
        jitter: z.int().nonnegative(),
    }),
    fatigue: z.strictObject({
        cap: z.int().positive(),
        restRecovery: z.int().nonnegative(),
        passiveRecovery: z.int().nonnegative(),
        /** At or above this, training gains are multiplied by the penalty. */
        trainingPenaltyThreshold: z.int().nonnegative(),
        trainingPenaltyMultiplier: z.int().nonnegative(),
    }),
    stress: z.strictObject({
        cap: z.int().positive(),
        restRecovery: z.int().nonnegative(),
        passiveRecovery: z.int().nonnegative(),
    }),
    fullness: z.strictObject({
        cap: z.int().positive(),
        initial: z.int().nonnegative(),
        decayPerMonth: z.int().nonnegative(),
    }),
    weight: z.strictObject({
        cap: z.int().positive(),
        burnPerMonth: z.int().nonnegative(),
    }),
    aging: z.strictObject({
        naturalDecayPerMonth: z.int().nonnegative(),
    }),
    /**
     * The coach roster and what a retired creature is worth in the gym. Every
     * bonus is in `scale` units and every one of them is capped: invariant 7
     * wants the ratchet bounded by construction, not by the stat cap.
     */
    coach: z.strictObject({
        /** Coaches a farm may keep at once. A full roster must name a replacement. */
        slots: z.int().positive(),
        /** Bonus per point of the coach's own stat, in scale units. */
        perPoint: z.int().nonnegative(),
        /** Ceiling on one coach's contribution to one stat, in scale units. */
        perStatCap: z.int().nonnegative(),
        /** Ceiling on the whole roster's bonus to one stat, in scale units. */
        totalCap: z.int().nonnegative(),
    }),
    /**
     * The shrine's bands: how far a keyword's reading may sit from its breed's
     * centre on each axis. One symmetric `spread` per axis, in the axis's own
     * unit, so a reading is `breed value + offset` with the offset drawn from
     * `[-spread, +spread]` by the digest (never by the RNG).
     *
     * These are balance and they live here; the hash that picks the offset is
     * the algorithm and lives frozen in `src/sim/hash.ts` (ADR 0010). A spread
     * of 0 on every axis reduces the shrine to the breed exactly.
     *
     * Cross-checked in `validate.ts` against every breed, so no band can read a
     * base stat outside `[0, stats.cap]`, an affinity below 1, or a lifespan
     * below 1. That is what makes every reading a valid creature before any
     * action is reduced.
     */
    shrine: z.strictObject({
        /** Half-width of the base-stat band, in stat points. */
        base: z.strictObject({ spread: z.int().nonnegative() }),
        /** Half-width of the affinity band, in scale units. */
        affinity: z.strictObject({ spread: z.int().nonnegative() }),
        /** Half-width of the starting-lifespan band, in months. */
        lifespan: z.strictObject({ spread: z.int().nonnegative() }),
        /** Half-width of the band on each temper axis, in points. The centre is 0. */
        temper: z.strictObject({ spread: z.int().nonnegative() }),
    }),
    /**
     * How the creature feels this season. Spirits drift toward a resting point
     * that its temper sets, and they decide what a month in the gym is worth.
     */
    spirits: z.strictObject({
        cap: z.int().positive(),
        /** The value at which spirits change nothing in the gym. */
        neutral: z.int().nonnegative(),
        /** The resting point of a creature with a temper of 0 on every axis. */
        restingBase: z.int().nonnegative(),
        /** What one point of each temper axis adds to the resting point, in scale units. */
        restingPerTemper: temperBlockSchema,
        /** The most points spirits move toward the resting point in a month. */
        driftPerMonth: z.int().nonnegative(),
        /** Added to the training multiplier per point above neutral, in scale units. */
        trainingPerPoint: z.int().nonnegative(),
        lovedMeal: z.int().nonnegative(),
        /** Points lost to a hated meal. */
        hatedMeal: z.int().nonnegative(),
    }),
    /** What the creature thinks of you. Slow to grow and quick to lose. */
    bond: z.strictObject({
        cap: z.int().positive(),
        initial: z.int().nonnegative(),
        /** Points a month that did not overwork it adds. */
        growthPerMonth: z.int().nonnegative(),
        /** Points a month costs when fatigue or stress reaches its mistreatment threshold. */
        overwork: z.int().nonnegative(),
        lovedMeal: z.int().nonnegative(),
        /** Points lost to a hated meal. */
        hatedMeal: z.int().nonnegative(),
    }),
    habits: z.strictObject({
        cap: z.int().positive(),
        /** The habits a temper brings with it, before anybody answered one. */
        innate: z.strictObject({
            /** Leaning a habit needs before the creature arrives with any of it. */
            threshold: z.int().nonnegative(),
            /** Strength per point of leaning above the threshold, in scale units. */
            perPoint: z.int().nonnegative(),
        }),
        /** What decides which habit shows. Added to the habit's own `during` weight. */
        moment: z.strictObject({
            /** Chance a month has one at a `lively` of 0, in scale units. */
            chance: z.int().nonnegative(),
            /** Chance added per point of `lively`, in scale units. */
            chancePerLively: z.int().nonnegative(),
            /** Weight per point of leaning, in scale units. */
            perLeaning: z.int().nonnegative(),
            /** Weight per point of strength, in scale units. */
            perStrength: z.int().nonnegative(),
        }),
    }),
    /** What an answer does. Silence is an answer too, and the month's end gives it. */
    answers: z.strictObject({
        /**
         * How much less a stubborn creature changes, in scale units per point. An
         * eager one changes more by the same amount.
         */
        stubbornness: z.int().nonnegative(),
        praise: z.strictObject({
            /** Points of strength the habit gains. */
            habit: z.int().nonnegative(),
            spirits: z.int().nonnegative(),
            bond: z.int().nonnegative(),
        }),
        scold: z.strictObject({
            /** Points of strength the habit loses. */
            habit: z.int().nonnegative(),
            /** Points of spirits it costs. */
            spirits: z.int().nonnegative(),
            /** Points of bond it costs a creature with a temper of 0. */
            bond: z.int().nonnegative(),
            /** What one point of each temper axis adds to that cost, in scale units. */
            bondPerTemper: temperBlockSchema,
        }),
        silence: z.strictObject({
            /** Points of strength the habit loses. */
            habit: z.int().nonnegative(),
        }),
        /**
         * How much praise the creature has had lately. Praise is worth its full
         * weight at 0 and nothing at the cap.
         */
        indulgence: z.strictObject({
            cap: z.int().positive(),
            perPraise: z.int().nonnegative(),
            fadePerMonth: z.int().nonnegative(),
        }),
    }),
    /** Offspring. `inheritance` is the key that makes the ratchet converge. */
    combine: z.strictObject({
        /**
         * Share of the parent's trained surplus an offspring starts with, in
         * scale units. Strictly below `scale`, or the chain compounds forever.
         */
        inheritance: z.int().nonnegative(),
        /** What an offspring takes of its parent's character. */
        habits: z.strictObject({
            /** How many of the parent's strongest habits it takes a share of. */
            count: z.int().nonnegative(),
            /** The share, in scale units. Strictly below `scale`. */
            inheritance: z.int().nonnegative(),
        }),
    }),
    /** Each term costs extra lifespan while its meter is out of band. */
    mistreatment: z.strictObject({
        fatigue: mistreatmentTermSchema,
        stress: mistreatmentTermSchema,
        fullness: mistreatmentTermSchema,
    }),
})

export type Tuning = z.infer<typeof tuningSchema>

/** Training intensities are exactly the keys of `tuning.intensity`. */
export type Intensity = keyof Tuning['intensity']

export const INTENSITIES = ['light', 'normal', 'hard'] as const satisfies readonly Intensity[]
