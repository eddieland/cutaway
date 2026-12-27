/**
 * An origin to `Looks`. The breed gives the family: body, coat, colors. The keyword gives the individual. An
 * offspring shows its parent beside what its own word gives (`src/stage/looks/heir.ts`).
 */
import type { State } from '@sim/index.ts'
import { clamp, clamp01, hashText } from '@stage/core/rng.ts'
import { childOf } from '@stage/looks/heir.ts'
import type { Looks, LooksInput } from '@stage/looks/looks.ts'
import { BACKS, completeLooks, suitsPlan } from '@stage/looks/looks.ts'
import { meaningOf, soundOf } from '@stage/looks/words.ts'

import { cast, part } from './cast.ts'

type Origin = State['creature']['origin']

function choose<T>(list: readonly T[], seed: number, salt: string): T {
    return list[hashText(`${salt}/${String(seed)}`) % list.length]
}

export function looksOf(origin: Origin, temperLimit: number, parent: Looks | null = null): Looks {
    const breed = part(cast.breeds, origin.breed)
    const seed = hashText(origin.keyword)
    const sound = soundOf(origin.keyword)
    const meaning = meaningOf(origin.keyword)
    const temperament: LooksInput['temperament'] = {}
    for (const [axis, value] of Object.entries(origin.temper)) {
        temperament[part(cast.tempers, axis).axis] = clamp(value / temperLimit, -1, 1)
    }
    const plan = breed.plans.find((p) => p === meaning.plan) ?? choose(breed.plans, seed, 'plan')
    // What its word says, where its own body can have it.
    const back = BACKS.find((b) => b === meaning.back && b !== 'none' && suitsPlan(plan, 'back', b))
    const input: LooksInput = {
        seed,
        plan,
        coat: choose(breed.coats, seed, 'coat'),
        palette: meaning.palette ?? choose(breed.palettes, seed, 'palette'),
        shape: { round: clamp01(1 - sound.sharp + (meaning.round ?? 0)), length: clamp01(0.25 + sound.long * 0.5) },
        temperament,
        ...(back === undefined ? {} : { back }),
    }
    const own = completeLooks(input)
    return parent ? childOf(own, parent) : own
}

/** An opponent: its name and id are all the game says of it, so they decide how it looks. */
export function looksOfRival(id: string, name: string, boldness: number): Looks {
    const meaning = meaningOf(name)
    const input = {
        seed: hashText(id),
        // Stars are for a word that somebody found, and not for a rival that everybody meets.
        rare: 'none' as const,
        ...(meaning.palette === undefined ? {} : { palette: meaning.palette }),
        temperament: { bold: boldness, warm: -0.6, stubborn: 0.6 },
    }
    const looks = completeLooks(input)
    // Everybody at the ring has a coat. A bare one looks unfinished beside them.
    return looks.coat === 'slick' ? completeLooks({ ...input, coat: 'downy' }) : looks
}

/** Where it is in its life: 0 newborn, 1 at the end. Months already lost to bad care count as lived. */
export function ageOf(monthsLived: number, monthsLeft: number): number {
    const span = Math.max(1, monthsLived + monthsLeft)
    return clamp01(0.06 + 0.94 * (monthsLived / span) ** 0.8)
}
