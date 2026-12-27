import type { CourseId } from '../core/play.ts'
import { clonePreset, PRESETS } from '../core/settings.ts'
import type { PresetId, Settings } from '../core/settings.ts'
import type { SparkUse } from '../core/sparks.ts'
import { PEOPLE } from '../ladder/people.ts'
import type { PersonId } from '../ladder/people.ts'
import { MODES, PLACES } from './lists.ts'
import { hasSurfed } from './store.ts'
import type { TouchChoices } from './store.ts'

/** Whose ghost flies along. Until there is a best run of your own, 'best' is the bot. */
export type Against = 'best' | 'bot' | 'nobody' | PersonId

/** What Play starts. All of it is remembered, so that Play is all there is to press the next time. */
export interface Choices {
    course: CourseId
    /** The physics on ramps and the physics on skis: a visit to the hills does not lose the other. */
    surf: Settings
    ski: Settings
    /** What to collect, or null for the race. */
    mode: SparkUse | null
    against: Against
    sensitivity: number
    fovDeg: number
    touch: TouchChoices
    /** Has played or watched a run. Until then the first screen offers to watch one. */
    met: boolean
    /** Shows the hands of whoever is watched, and says what to notice. */
    showsHow: boolean
}

export const isHills = (course: CourseId): boolean => course === 'open-hills'
/** The physics of the course that is chosen. */
export const settingsOf = (choices: Choices): Settings => (isHills(choices.course) ? choices.ski : choices.surf)
/** There is no line in the hills to hang a light on. */
export const modeOf = ({ course, mode }: Choices): SparkUse | null => (isHills(course) ? null : mode)

export const isPreset = (id: unknown): id is PresetId => typeof id === 'string' && Object.hasOwn(PRESETS, id)
/** Whether a slider or a switch was moved since the preset was chosen. */
export const isTuned = (settings: Settings): boolean =>
    !isPreset(settings.preset) || JSON.stringify(settings) !== JSON.stringify(PRESETS[settings.preset])

const KEY = 'airstrafe/choices/1'

/** The same keys all the way down, with the same kind of value: what another version saved may not fit any more. */
const sameShape = (value: unknown, like: unknown): boolean => {
    if (typeof like !== 'object' || like === null) {
        return typeof value === typeof like && (like !== null || value === null) && !Number.isNaN(value)
    }
    return (
        typeof value === 'object' &&
        value !== null &&
        Object.keys(value).length === Object.keys(like).length &&
        Object.entries(like).every(([key, one]) => sameShape(Reflect.get(value, key), one))
    )
}
/** A preset is kept by its name, so that a better Easy reaches everybody who plays Easy. */
const packSettings = (settings: Settings): Settings | string => (isTuned(settings) ? settings : settings.preset)
const unpackSettings = (saved: unknown, fallback: 'easy' | 'ski'): Settings => {
    const like = PRESETS[fallback]
    if (isPreset(saved) && (PRESETS[saved].ski === null) === (like.ski === null)) {
        return clonePreset(saved)
    }
    return sameShape(saved, like) ? structuredClone(saved as Settings) : clonePreset(fallback)
}

const MET_KEY = 'airstrafe/met/1'
const loadMet = (): boolean => {
    try {
        return localStorage.getItem(MET_KEY) !== null || hasSurfed()
    } catch {
        return false
    }
}
/** Kept by itself: whoever plays from a link has not chosen what the link says. */
export const saveMet = (): void => {
    try {
        localStorage.setItem(MET_KEY, '1')
    } catch {
        // Offered once more the next time.
    }
}

export const loadChoices = (touch: TouchChoices): Choices => {
    let saved: unknown = null
    try {
        saved = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    } catch {
        // Unreadable: as on a first visit.
    }
    const read = (key: string): unknown =>
        typeof saved === 'object' && saved !== null ? Reflect.get(saved, key) : undefined
    const within = (key: string, low: number, high: number, fallback: number): number => {
        const value = read(key)
        return typeof value === 'number' && value >= low && value <= high ? value : fallback
    }
    const rivals: Against[] = ['best', 'bot', 'nobody', ...PEOPLE.map(({ id }) => id)]
    return {
        course: PLACES.find(({ id }) => id === read('course'))?.id ?? 'first-light',
        surf: unpackSettings(read('surf'), 'easy'),
        ski: unpackSettings(read('ski'), 'ski'),
        mode: MODES.find(({ id }) => id === read('mode'))?.id ?? null,
        against: rivals.find((one) => one === read('against')) ?? 'best',
        sensitivity: within('sensitivity', 0.2, 8, 2.2),
        fovDeg: within('fovDeg', 75, 120, 95),
        touch,
        met: loadMet(),
        showsHow: read('showsHow') !== false,
    }
}

/** The buttons on the screen have a place of their own in store.ts. */
export const saveChoices = ({ touch: _touch, met: _met, surf, ski, ...rest }: Choices): void => {
    try {
        localStorage.setItem(KEY, JSON.stringify({ ...rest, surf: packSettings(surf), ski: packSettings(ski) }))
    } catch {
        // Not kept, and asked for again next time.
    }
}
