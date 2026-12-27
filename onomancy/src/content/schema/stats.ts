/**
 * The six stat ids and the two shaped-by-stat blocks every content file
 * uses. Stat ids are content, not code: the sim reads them from here and
 * never writes one down.
 */
import { z } from 'zod'

export const STAT_IDS = ['might', 'guard', 'pace', 'wit', 'grit', 'poise'] as const

export type StatId = (typeof STAT_IDS)[number]

/** A value per stat. Every stat must be present; unknown stats are rejected. */
export const statBlockSchema = z.strictObject({
    might: z.int().nonnegative(),
    guard: z.int().nonnegative(),
    pace: z.int().nonnegative(),
    wit: z.int().nonnegative(),
    grit: z.int().nonnegative(),
    poise: z.int().nonnegative(),
})

export type StatBlock = z.infer<typeof statBlockSchema>

/**
 * A per-stat multiplier in `tuning.scale` units (1000 = 1.0). Positive, so
 * an affinity can never zero a stat out entirely.
 */
export const affinityBlockSchema = z.strictObject({
    might: z.int().positive(),
    guard: z.int().positive(),
    pace: z.int().positive(),
    wit: z.int().positive(),
    grit: z.int().positive(),
    poise: z.int().positive(),
})

export type AffinityBlock = z.infer<typeof affinityBlockSchema>
