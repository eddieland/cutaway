/** Schema for `data/foods.json`. One feed per month; food is free. */
import { z } from 'zod'

export const foodSchema = z.strictObject({
    id: z.string().min(1),
    name: z.string().min(1),
    fullness: z.int().nonnegative(),
    weight: z.int(),
    /** May be negative: a treat calms a creature down. */
    stress: z.int(),
})

export type Food = z.infer<typeof foodSchema>

export const foodsFileSchema = z.strictObject({
    version: z.int().positive(),
    foods: z.array(foodSchema).min(1),
})
