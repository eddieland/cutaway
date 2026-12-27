import { createRandom } from '../core/math.ts'
import type { Gifts, Person } from './people.ts'

/** How much somebody has practiced: runs on this course, and on all others. */
export interface Practiced {
    here: number
    elsewhere: number
}

/** More than a lifetime of them, so that no sum runs out of digits. */
const MOST_RUNS = 1e9

/** Runs that count here. A run elsewhere counts for a share. */
export const runsThatCount = (person: Person, { here, elsewhere }: Practiced): number =>
    Math.min(MOST_RUNS, Math.max(0, here) + person.carry * Math.max(0, elsewhere))

/** One number from 0 to 1 that belongs to this person, this player's seed and this occasion, and never changes. */
const luck = (person: Person, seed: number, occasion: number): number => {
    let mixed = Math.trunc(seed)
    for (const letter of `${person.id}/${occasion}`) {
        mixed = Math.imul(mixed ^ (letter.codePointAt(0) ?? 0), 16_777_619)
    }
    return createRandom(mixed)()
}

/** A plateau: practice goes on and nothing shows, and then it does. Never backward, so the slope stays above 0. */
const PLATEAU_DEPTH = 0.85
const PLATEAUS = 3.2

/**
 * How far from the first day to the ceiling, 0 to 1 and never 1. It climbs fast, then slower for ever, in steps:
 * the steps are even in the doublings of practice, as plateaus are.
 */
export const progress = (person: Person, seed: number, runs: number): number => {
    const doublings = Math.log2(1 + Math.max(0, runs) / person.halfway)
    const turn = 2 * Math.PI
    const phase = luck(person, seed, -1) * turn
    const wave = (at: number): number => (Math.sin(at * PLATEAUS + phase) * PLATEAU_DEPTH) / PLATEAUS
    const climbed = Math.max(0, doublings + wave(doublings) - wave(0))
    return Math.min(1 - 2 ** -40, 1 - 2 ** -climbed)
}

/** Runs to a day of practice, as far as good and bad days go. */
const RUNS_A_DAY = 6
/** A bad day takes at most this much of a gift. A good day takes nothing: nobody is better than they are. */
const BAD_DAY = 0.09

/** What a person can do after so many runs: a pure function of who, which player's world, and how much practice. */
export const giftsAfter = (person: Person, seed: number, runs: number): Gifts => {
    const p = progress(person, seed, runs)
    const bad = luck(person, seed, Math.floor(Math.max(0, runs) / RUNS_A_DAY)) ** 2 * BAD_DAY
    const gift = (key: keyof Gifts): number => {
        const from = person.start[key]
        // The ceiling holds by itself. The minimum is for the last digit of the sum.
        return Math.max(0, Math.min(person.talent[key], from + (person.talent[key] - from) * p) - bad)
    }
    return {
        eyes: gift('eyes'),
        aim: gift('aim'),
        turn: gift('turn'),
        keys: gift('keys'),
        line: gift('line'),
        plan: gift('plan'),
        calm: gift('calm'),
    }
}

/** What is left of a first-timer's habits. */
export const habitAfter = (person: Person, seed: number, runs: number): number =>
    person.habit * (1 - (1 - person.habitLeft) * progress(person, seed, runs))
