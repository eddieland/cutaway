import type { Recording } from '../core/run.ts'
import type { Settings } from '../core/settings.ts'

/** A best run counts only for the exact course and settings it was made with. */
const keyOf = (course: string, settings: Settings): string => {
    const { preset: _name, ...rest } = settings
    return `surf-prototype/1/${course}/${JSON.stringify(rest)}`
}

const isNumbers = (value: unknown): value is number[] =>
    Array.isArray(value) && value.every((one) => typeof one === 'number')

const isRecording = (value: unknown): value is Recording =>
    typeof value === 'object' &&
    value !== null &&
    'inputs' in value &&
    isNumbers(value.inputs) &&
    'splitsMs' in value &&
    isNumbers(value.splitsMs) &&
    'timeMs' in value &&
    typeof value.timeMs === 'number'

export const loadBest = (course: string, settings: Settings): Recording | null => {
    try {
        const saved: unknown = JSON.parse(localStorage.getItem(keyOf(course, settings)) ?? 'null')
        return isRecording(saved) ? saved : null
    } catch {
        return null
    }
}

export const saveBest = (recording: Recording): void => {
    try {
        localStorage.setItem(keyOf(recording.course, recording.settings), JSON.stringify(recording))
    } catch {
        // Storage full or refused: the run still counts, it is only not kept.
    }
}
