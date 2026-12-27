/**
 * Schema for `data/pastimes.json`: a month spent on neither work nor rest.
 *
 * Every number is a signed change to one meter, applied once. A negative
 * `fatigue` is recovery and a positive one is a cost, the same way round as a
 * food's `stress`.
 */
import { z } from 'zod'

import { STAT_IDS } from './stats.ts'

export const pastimeSchema = z.strictObject({
    id: z.string().min(1),
    name: z.string().min(1),
    /** The farm generation it opens at. 0 is the first creature's farm. */
    opensAt: z.int().nonnegative(),
    fatigue: z.int(),
    stress: z.int(),
    spirits: z.int(),
    bond: z.int(),
    weight: z.int(),
    /** The one stat it helps a little, in points. Absent when it teaches nothing. */
    gain: z.strictObject({ stat: z.enum(STAT_IDS), amount: z.int().positive() }).optional(),
})

export type Pastime = z.infer<typeof pastimeSchema>

export const pastimesFileSchema = z.strictObject({
    version: z.int().positive(),
    pastimes: z.array(pastimeSchema).min(1),
})
