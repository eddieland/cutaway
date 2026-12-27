/**
 * Schema for `data/habits.json`: what a creature does without being told, and
 * what that is worth.
 *
 * The effect kinds are a closed set, because each one is a place in the sim
 * that reads it. A habit is data and a kind is a rule (ADR 0003). Every
 * `amount` is what the habit is worth at full strength, and the sim scales it
 * by the strength the creature holds.
 *
 * Validation requires at least one effect that helps and one that hurts. A
 * habit with no price is a bonus, and a habit with no use is a chore
 * (ADR 0017).
 */
import { z } from 'zod'

import { STAT_IDS } from './stats.ts'
import { temperBlockSchema } from './temper.ts'

const statSchema = z.enum(STAT_IDS)

export const habitEffectSchema = z.discriminatedUnion('kind', [
    /** Added to the multiplier on what training gains on one stat, in scale units. */
    z.strictObject({ kind: z.literal('training'), stat: statSchema, amount: z.int() }),
    /** Added to the multiplier on one stat in the ring, in scale units. */
    z.strictObject({ kind: z.literal('ring'), stat: statSchema, amount: z.int() }),
    /** Added to the multiplier on what a month of rest recovers, in scale units. */
    z.strictObject({ kind: z.literal('rest'), amount: z.int() }),
    /** Added to the multiplier on the fatigue a drill costs, in scale units. */
    z.strictObject({ kind: z.literal('fatigue_cost'), amount: z.int() }),
    /** Added to the multiplier on the stress a drill costs, in scale units. */
    z.strictObject({ kind: z.literal('stress_cost'), amount: z.int() }),
    /** Added to the multiplier on the food a month burns, in scale units. */
    z.strictObject({ kind: z.literal('appetite'), amount: z.int() }),
    /** Coins found in a month, or lost when negative. */
    z.strictObject({ kind: z.literal('coins'), amount: z.int() }),
])

export type HabitEffect = z.infer<typeof habitEffectSchema>

export type HabitEffectKind = HabitEffect['kind']

/** Kinds where a lower number is the better one: they are all costs. */
const COST_KINDS: ReadonlySet<HabitEffectKind> = new Set(['fatigue_cost', 'stress_cost', 'appetite'])

/** Whether an effect helps the creature that has it. An amount of 0 does neither. */
export function isBenefit(effect: HabitEffect): boolean {
    return COST_KINDS.has(effect.kind) ? effect.amount < 0 : effect.amount > 0
}

/** Whether an effect hurts the creature that has it. */
export function isDrawback(effect: HabitEffect): boolean {
    return COST_KINDS.has(effect.kind) ? effect.amount > 0 : effect.amount < 0
}

export const habitSchema = z.strictObject({
    id: z.string().min(1),
    name: z.string().min(1),
    /**
     * How each temper axis leans toward it: the weight on that axis, which may
     * be negative. The sum over the axes says who arrives with the habit and
     * who takes to it.
     */
    leaning: temperBlockSchema,
    /** How likely it is to show after each kind of month. Relative weights. */
    during: z.strictObject({
        train: z.int().nonnegative(),
        rest: z.int().nonnegative(),
        play: z.int().nonnegative(),
        compete: z.int().nonnegative(),
    }),
    effects: z.array(habitEffectSchema).min(2),
})

export type Habit = z.infer<typeof habitSchema>

export const habitsFileSchema = z.strictObject({
    version: z.int().positive(),
    habits: z.array(habitSchema).min(1),
})
