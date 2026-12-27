/** Schema for `data/training.json`. A drill is one month's regimen. */
import { z } from 'zod'

import { statBlockSchema } from './stats.ts'

export const drillSchema = z.strictObject({
    id: z.string().min(1),
    name: z.string().min(1),
    /** Base gain per stat before intensity, affinity, fatigue, and jitter. */
    gains: statBlockSchema,
    /** Fatigue cost at `normal` intensity. */
    fatigue: z.int().nonnegative(),
    /** Stress cost at `normal` intensity. */
    stress: z.int().nonnegative(),
})

export type Drill = z.infer<typeof drillSchema>

export const trainingFileSchema = z.strictObject({
    version: z.int().positive(),
    drills: z.array(drillSchema).min(1),
})
