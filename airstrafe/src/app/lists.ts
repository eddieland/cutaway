import type { CourseId } from '../core/play.ts'
import type { PresetId } from '../core/settings.ts'
import type { SparkUse } from '../core/sparks.ts'

/**
 * Everything the menu offers, in the order it is offered. A new course, mode or physics is one more line here, and the
 * first screen stays as it is: see "How the menu grows" in the README.
 */

export interface Place {
    id: CourseId
    name: string
    about: string
    /** Seconds into a run from which the first screen shows it. */
    from: number
}
/** Swiped through. The first is where a new player starts. */
export const PLACES: Place[] = [
    { id: 'first-light', name: 'First Light', about: 'Learn to surf. Four ramps.', from: 4.6 },
    { id: 'long-water', name: 'Long Water', about: 'The real course. Eleven ramps.', from: 8 },
    { id: 'open-hills', name: 'Open Hills', about: 'Skis and a jetpack instead.', from: 6 },
]

export interface Mode {
    /** What there is to collect, or null for the race. */
    id: SparkUse | null
    name: string
    about: string
}
/** In the sheet behind the line above Play. */
export const MODES: Mode[] = [
    { id: null, name: 'Race', about: 'A ghost to beat, and the clock.' },
    { id: 'dare', name: 'Dare', about: 'Fetch lights that cost you time.' },
    { id: 'flow', name: 'Flow', about: 'Follow the lights. Miss none.' },
]

export interface Physics {
    id: PresetId
    name: string
    about: string
}
/** In the settings. */
export const PHYSICS: Physics[] = [
    { id: 'easy', name: 'Easy', about: 'The ramp holds on to you a little. Start here.' },
    { id: 'source', name: 'Modern', about: 'No help. Moves like Counter-Strike: Source.' },
    { id: 'cs16', name: 'Classic', about: 'No help, and the old quirks. Moves like Counter-Strike 1.6.' },
]
