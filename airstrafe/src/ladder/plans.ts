import type { CourseId } from '../core/play.ts'
import { PRESETS } from '../core/settings.ts'
import type { PresetId, Settings } from '../core/settings.ts'

/** A run that was worked out beforehand: nothing but a view angle and keys for every step, as a player sends them. */
export interface Plan {
    timeMs: number
    splitsMs: number[]
    /** Every step in 3 bytes, the angle's two and the keys, as base64. */
    steps: string
}

/** What Alien has for one course and preset: its first idea, a better one, and the best found so far. */
export interface PlanFile {
    course: CourseId
    preset: PresetId
    plans: Plan[]
}

/** [steps, yaw, keys] in a row, as a recording keeps them. */
export const packSteps = (inputs: readonly number[]): string => {
    let bytes = ''
    for (let i = 0; i + 2 < inputs.length; i += 3) {
        const yaw = inputs[i + 1] ?? 0
        const step = String.fromCodePoint(yaw % 256, Math.floor(yaw / 256), inputs[i + 2] ?? 0)
        bytes += step.repeat(inputs[i] ?? 0)
    }
    return btoa(bytes)
}

export const unpackSteps = (steps: string): number[] => {
    const bytes = atob(steps)
    const at = (i: number): number => bytes.codePointAt(i) ?? 0
    const inputs: number[] = []
    for (let i = 0; i + 2 < bytes.length; i += 3) {
        inputs.push(1, at(i) + at(i + 1) * 256, at(i + 2))
    }
    return inputs
}

/** The preset these settings are, slider for slider, or null. A plan holds only for the physics it was made in. */
export const presetOf = (settings: Settings): PresetId | null => {
    const plain = ({ preset: _name, ...rest }: Settings): string => JSON.stringify(rest)
    const found = Object.entries(PRESETS).find(([, preset]) => plain(preset) === plain(settings))
    return (found?.[0] as PresetId | undefined) ?? null
}

/** Runs after which Alien has thought of the next plan. */
const THOUGHT_AFTER = [0, 6, 24]
export const planAfter = (runs: number, plans: number): number =>
    Math.min(plans, THOUGHT_AFTER.filter((after) => runs >= after).length) - 1
