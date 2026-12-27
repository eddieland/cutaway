/**
 * Schema for `data/tournaments.json`: the fixed calendar of ranked meets.
 *
 * An opponent is a stat block, a technique list, and a stance. It does not
 * train, age, or remember; two runs that meet it meet the same creature
 * fighting the same way.
 *
 * The list is not breed-gated, because an opponent is not a breed: it is
 * whoever the meet put in the ring. What content does guarantee is that it
 * can attack -- a bracket of pure wards would be a bracket nobody can lose
 * to and nobody can beat (design D12).
 */
import { z } from 'zod'

import { rankSchema } from './rank.ts'
import { statBlockSchema } from './stats.ts'
import { techniqueClassSchema } from './technique.ts'

/**
 * A full six-stat block whose `pace` is positive: a side with pace 0 never
 * acts, and a bracket of statues is not a tournament.
 */
export const opponentStatsSchema = statBlockSchema.extend({
    pace: z.int().positive(),
})

export const opponentSchema = z.strictObject({
    id: z.string().min(1),
    name: z.string().min(1),
    stats: opponentStatsSchema,
    /** Technique ids it knows, in the order it came to know them. */
    techniques: z.array(z.string().min(1)).min(1),
    /** The class it leads with. Selection falls through to what it has. */
    stance: techniqueClassSchema,
})

export type Opponent = z.infer<typeof opponentSchema>

export const tournamentSchema = z.strictObject({
    id: z.string().min(1),
    name: z.string().min(1),
    /** The rank a creature must have reached to enter, and to be promoted by. */
    rank: rankSchema,
    /** Which month of the year this meet falls on, `[0, calendar.monthsPerYear)`. */
    monthOfYear: z.int().nonnegative(),
    entryFee: z.int().nonnegative(),
    /** Paid only for winning every round. Capped at `money.boundPerMonth`. */
    prize: z.int().nonnegative(),
    /** Fought in this order, one round each, until the challenger loses. */
    opponents: z.array(opponentSchema).min(1),
})

export type Tournament = z.infer<typeof tournamentSchema>

export const tournamentsFileSchema = z.strictObject({
    version: z.int().positive(),
    tournaments: z.array(tournamentSchema).min(1),
})
