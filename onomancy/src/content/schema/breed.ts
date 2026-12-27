/** Schema for `data/breeds.json`. A breed is a creature's starting point. */
import { z } from 'zod'

import { affinityBlockSchema, statBlockSchema } from './stats.ts'

export const breedSchema = z.strictObject({
    id: z.string().min(1),
    name: z.string().min(1),
    /** Stats the creature is born with. */
    baseStats: statBlockSchema,
    /** Per-stat training multiplier in `tuning.scale` units. */
    affinity: affinityBlockSchema,
    /** Starting lifespan, in months. Only ever spent, never earned. */
    lifespanMonths: z.int().positive(),
    baseWeight: z.int().nonnegative(),
})

export type Breed = z.infer<typeof breedSchema>

export const breedsFileSchema = z.strictObject({
    version: z.int().positive(),
    breeds: z.array(breedSchema).min(1),
})
