/**
 * The four temper axes, and the block shaped by them.
 *
 * Temper is what a creature is like before anybody raised it. The axes are
 * fixed here rather than being content ids, for the reason the technique
 * classes are: the shrine reads one lane for each, so a fifth axis is a design
 * decision and not a content edit (ADR 0017).
 *
 * Every axis has two ends and neither is the good one. A creature low on
 * `bold` is timid, low on `warm` is aloof, low on `lively` is calm, and low on
 * `stubborn` is eager to please.
 */
import { z } from 'zod'

export const TEMPER_IDS = ['bold', 'warm', 'lively', 'stubborn'] as const

export type TemperId = (typeof TEMPER_IDS)[number]

/** A signed value per axis. What it means belongs to the key that holds it. */
export const temperBlockSchema = z.strictObject({
    bold: z.int(),
    warm: z.int(),
    lively: z.int(),
    stubborn: z.int(),
})

export type TemperBlock = z.infer<typeof temperBlockSchema>
