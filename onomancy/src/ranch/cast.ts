import type { ActionId } from '@stage/creature/types.ts'
/**
 * Content ids to things on the stage, and to words. `cast.json` holds all of it, so no id is written in code.
 * `test/ranch-cast.test.ts` fails when content has an id that the cast lacks.
 */
import type { CoatId, PlanId, Temperament } from '@stage/looks/looks.ts'
import type { PlaceId } from '@stage/world/hollow.ts'
import type { DishId } from '@stage/world/meal.ts'
import type { TrinketId } from '@stage/world/trinkets.ts'

import raw from './cast.json' with { type: 'json' }

export interface BreedPart {
    plans: PlanId[]
    coats: CoatId[]
    palettes: string[]
    lines: string[]
}
/** Where it happens, what the creature does there, and what the page says. */
export interface Doing {
    place: PlaceId
    act: ActionId
    lines: string[]
    /** The time of day it happens at, when that matters. */
    hour?: number
    /** What lies in front of it there. */
    toy?: TrinketId
    /** What it does there when the pond has ice on it. */
    ice?: { place: PlaceId; lines: string[] }
}
export interface HabitPart {
    act: ActionId
    /** Where you find it at it. `lens` is as close to you as it can get. */
    place: PlaceId | 'lens'
    /** What is there afterwards. */
    toy?: TrinketId
    /** What it does when it is praised for it. */
    thanks: ActionId
    seen: string[]
    praise: string[]
    scold: string[]
    known: string
}
export interface ClassPart {
    name: string
    acts: ActionId[]
    line: string
    /** Whether its acts end in a blow, or in a stance that is held. */
    blow: boolean
    /** How a rival stands when it is about to lead with this. The words never name the class. */
    /** The way it stands, in plain words, for a first meet. */
    stance: string
    lead: ActionId
    tells: string[]
}
export interface TemperPart {
    axis: keyof Temperament
    low: string
    high: string
}
type Book<T> = Record<string, T>
export interface Cast {
    breeds: Book<BreedPart>
    drills: Book<Doing>
    pastimes: Book<Doing>
    habits: Book<HabitPart>
    foods: Book<{ color: string; shape: DishId; lines: string[] }>
    /** What it does with a food it loves or hates: the first time, and later. */
    tastes: Record<'loves' | 'hates', { first: string; again: string[] }>
    tempers: Book<TemperPart>
    classes: Book<ClassPart>
    impacts: Book<{ act: ActionId; says: string[] }>
    counter: string[]
    finish: string[]
    /** What a call in the corner came to. */
    answers: Book<string[]>
    walk: string[]
    /** On the way to work or to play. */
    going: string[]
    /** Praise that has lost its worth. */
    worn: string[]
    /** The treat is gone. */
    treated: string[]
    stats: Book<string>
    /** What each stat is good for, after its name. */
    uses: Book<string>
    intensities: Book<string>
    effects: Book<string>
    /** Each kind of effect as a gain and as a price. */
    trades: Book<{ good: string; bad: string }>
    refusals: Book<string>
}

// The test checks each place, act, and plan against the stage's own lists.
export const cast = raw as unknown as Cast

/** A part for an id. An id with no part is a mistake that the test catches, so this throws. */
export function part<T>(book: Book<T>, id: string): T {
    const found = book[id]
    if (found === undefined) {
        throw new Error(`cast.json has nothing for ${id}`)
    }
    return found
}

/** A keyword as a name: the first letter is a capital, the rest is the player's. */
export function nameOf(keyword: string): string {
    const text = keyword.trim() || 'Nameless'
    return text.slice(0, 1).toUpperCase() + text.slice(1)
}

export function say(line: string, name: string, other = '', meet = ''): string {
    return line.replaceAll('NAME', name).replaceAll('OTHER', other).replaceAll('MEET', meet)
}
