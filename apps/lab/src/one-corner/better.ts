/** The better driver of each corner, as tools/one-corner found it, driven once more here so that nothing is copied. */
import type { Corner } from './corner.ts'
import { drivePlan } from './driver.ts'
import type { Drive, Plan } from './driver.ts'

/** The drive, and the plan behind it: what the thumbs were told, to drive it again exactly. */
export interface Better extends Drive {
    readonly plan: Plan
}

export type BetterFile = Readonly<Record<string, { timeS: number; n: number[]; pedal: number[] } | undefined>>

function isBetterFile(value: unknown): value is BetterFile {
    return (
        typeof value === 'object' &&
        value !== null &&
        Object.values(value).every((entry: unknown) => typeof entry === 'object' && entry !== null && 'pedal' in entry)
    )
}

export function asBetterFile(value: unknown): BetterFile {
    if (!isBetterFile(value)) {
        throw new Error('better.json is not what tools/one-corner writes')
    }
    return value
}

export function betterPlan(file: BetterFile, corner: Corner): Plan {
    const entry = file[corner.spec.id]
    if (entry === undefined) {
        throw new Error(`no better driver for ${corner.spec.id}`)
    }
    return { n: Float32Array.from(entry.n), pedal: Float32Array.from(entry.pedal) }
}

export function betterDrive(file: BetterFile, corner: Corner): Better {
    const plan = betterPlan(file, corner)
    const drive = drivePlan(corner, plan)
    if (drive === null) {
        throw new Error(`the better driver does not reach the end of ${corner.spec.id}`)
    }
    return { ...drive, plan }
}
