import type { CourseId } from '../core/play.ts'
import type { Recording } from '../core/run.ts'
import type { Settings } from '../core/settings.ts'
import type { Attempt } from '../ladder/board.ts'
import { PEOPLE } from '../ladder/people.ts'
import type { PersonId } from '../ladder/people.ts'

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

/** How a player likes the buttons on their own phone. */
export interface TouchChoices {
    oneThumb: boolean
    dragSpeed: number
    size: number
    opacity: number
}

const TOUCH_KEY = 'airstrafe/touch/1'

/** Somebody who has made a run of a few seconds here, whatever else is kept. */
export const hasSurfed = (): boolean => {
    try {
        const world: unknown = JSON.parse(localStorage.getItem(WORLD_KEY) ?? 'null')
        return typeof world === 'object' && world !== null && /[1-9]/u.test(JSON.stringify(Reflect.get(world, 'runs') ?? ''))
    } catch {
        return false
    }
}

export const loadTouch = (): TouchChoices => {
    // One thumb: the first tap already surfs, and beginners stay on the ramp more often (README, "Thumbs").
    const choices: TouchChoices = { oneThumb: true, dragSpeed: 1, size: 1, opacity: 0.6 }
    try {
        const saved: unknown = JSON.parse(localStorage.getItem(TOUCH_KEY) ?? 'null')
        if (typeof saved !== 'object' || saved === null) {
            // Who surfed here before one thumb was what a phone starts with knows two.
            choices.oneThumb = !hasSurfed()
            // Kept now: after the first run nobody could tell any more.
            saveTouch(choices)
            return choices
        }
        const within = (key: string, low: number, high: number, fallback: number): number => {
            const value: unknown = Reflect.get(saved, key)
            return typeof value === 'number' && value >= low && value <= high ? value : fallback
        }
        return {
            oneThumb: Reflect.get(saved, 'oneThumb') === true,
            dragSpeed: within('dragSpeed', 0.4, 2.5, choices.dragSpeed),
            size: within('size', 0.7, 1.5, choices.size),
            opacity: within('opacity', 0.2, 1, choices.opacity),
        }
    } catch {
        return choices
    }
}

export const saveTouch = (choices: TouchChoices): void => {
    try {
        localStorage.setItem(TOUCH_KEY, JSON.stringify(choices))
    } catch {
        // Not kept, and asked for again next time.
    }
}

/** This player's world: their own luck for the people in it, the day it began, and how much they have played. */
export interface World {
    seed: number
    /** Days since 1970. */
    since: number
    runs: Partial<Record<CourseId, number>>
}

const WORLD_KEY = 'airstrafe/world/1'
const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0

export const saveWorld = (world: World): void => {
    try {
        localStorage.setItem(WORLD_KEY, JSON.stringify(world))
    } catch {
        // Not kept: tomorrow is their first day again.
    }
}

export const loadWorld = (): World => {
    const world: World = {
        seed: Math.floor(Math.random() * 1e9),
        since: Math.floor(Date.now() / 86_400_000),
        runs: {},
    }
    try {
        const saved: unknown = JSON.parse(localStorage.getItem(WORLD_KEY) ?? 'null')
        if (typeof saved === 'object' && saved !== null) {
            const seed: unknown = Reflect.get(saved, 'seed')
            const since: unknown = Reflect.get(saved, 'since')
            const runs: unknown = Reflect.get(saved, 'runs')
            if (isCount(seed) && isCount(since) && typeof runs === 'object' && runs !== null) {
                for (const course of ['first-light', 'long-water', 'open-hills'] as const) {
                    const count: unknown = Reflect.get(runs, course)
                    world.runs[course] = isCount(count) ? count : 0
                }
                return { ...world, seed, since }
            }
        }
    } catch {
        // Unreadable: a new world.
    }
    saveWorld(world)
    return world
}

/**
 * The tries of everybody but Alien, who has no tries. The version goes up when the people or the physics change, so
 * that nobody keeps a time they could not make any more.
 */
const BOARD_KEY = 'airstrafe/board/1'
export const boardKey = (course: CourseId, settings: Settings): string => keyOf(course, settings)

const isAttempt = (value: unknown): value is Attempt =>
    typeof value === 'object' &&
    value !== null &&
    'runs' in value &&
    isCount(value.runs) &&
    'falls' in value &&
    isCount(value.falls) &&
    'timeMs' in value &&
    (value.timeMs === null || typeof value.timeMs === 'number') &&
    'splitsMs' in value &&
    isNumbers(value.splitsMs)

export const loadBoard = (key: string, seed: number): Map<PersonId, Attempt[]> => {
    const board = new Map<PersonId, Attempt[]>()
    try {
        const saved: unknown = JSON.parse(localStorage.getItem(`${BOARD_KEY}/${key}`) ?? 'null')
        if (typeof saved === 'object' && saved !== null && Reflect.get(saved, 'seed') === seed) {
            for (const { id } of PEOPLE) {
                const tries: unknown = Reflect.get(saved, id)
                if (Array.isArray(tries) && tries.every((one) => isAttempt(one))) {
                    board.set(id, tries)
                }
            }
        }
    } catch {
        // They practice it all again.
    }
    return board
}

export const saveBoard = (key: string, seed: number, board: ReadonlyMap<PersonId, Attempt[]>): void => {
    try {
        localStorage.setItem(`${BOARD_KEY}/${key}`, JSON.stringify({ seed, ...Object.fromEntries(board) }))
    } catch {
        // Storage full or refused: they practice again next time.
    }
}
