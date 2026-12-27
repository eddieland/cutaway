import { describe, expect, it } from 'vitest'

import { STAT_IDS } from '@content/schema/index'
import type { Action, State } from '@sim/index'
import {
    creatureAge,
    innateTechniques,
    isApplicable,
    offspringStats,
    reduce,
    statTotal,
    consultShrine,
} from '@sim/index'

import {
    content,
    deadFarm,
    fixtureOrigin,
    FIXTURE_KEYWORD,
    flatCoach,
    flatStats,
    freshState,
    tuning,
    withCreature,
    withFarm,
} from './helpers.ts'

/**
 * A keyword whose reading is a different breed from the fixture's, so the
 * cross-keyword combine really crosses. Read from the shrine rather than
 * asserted about: which breed a keyword names is the hash's business.
 */
const CROSS_KEYWORD = 'fable'
const crossOrigin = consultShrine(CROSS_KEYWORD, content)
if (crossOrigin.breed === fixtureOrigin.breed) {
    throw new Error('test fixture: the cross keyword reads to the fixture breed')
}

/** A dead creature with a trained stat block, without spending a lifetime on it. */
function dead(seed = 1, stats = flatStats(200)): State {
    return withCreature(freshState(seed), { lifespan: 0, stats, fatigue: 30, stress: 20, rank: 'B' })
}

const asCoach: Action = { type: 'succeed', legacy: 'coach', keyword: FIXTURE_KEYWORD }
const asOffspring: Action = { type: 'succeed', legacy: 'offspring', keyword: FIXTURE_KEYWORD }
const released: Action = { type: 'succeed', legacy: 'none', keyword: FIXTURE_KEYWORD }

describe('succession is applicable only on a dead creature', () => {
    it('is the identity while the creature lives', () => {
        const alive = freshState(1)
        for (const action of [asCoach, asOffspring, released]) {
            expect(isApplicable(alive, action, content)).toBe(false)
            expect(reduce(alive, action, content)).toBe(alive)
        }
    })

    // The old "unknown breed" identity case is gone: a caller names a keyword
    // and every string reads to something, so nothing about the name can make
    // the action a no-op.
    it('admits any keyword at all', () => {
        const state = dead()
        for (const keyword of ['', '   ', 'x'.repeat(1000), '\u{1F300}']) {
            const action: Action = { type: 'succeed', legacy: 'none', keyword }
            const after = reduce(state, action, content)
            expect(after).not.toBe(state)
            expect(after.creature.origin).toEqual(consultShrine(keyword, content))
            expect(content.breeds.some((breed) => breed.id === after.creature.origin.breed)).toBe(true)
        }
    })

    it('is the identity on a full roster with no replacement named', () => {
        const full = withFarm(dead(), { coaches: [flatCoach(10), flatCoach(20)] })
        expect(full.coaches).toHaveLength(tuning.coach.slots)
        expect(reduce(full, asCoach, content)).toBe(full)
    })

    it('is the identity for a replacement index the roster does not have', () => {
        const one = withFarm(dead(), { coaches: [flatCoach(10)] })
        const past: Action = { type: 'succeed', legacy: 'coach', keyword: FIXTURE_KEYWORD, replace: 1 }
        const negative: Action = {
            type: 'succeed',
            legacy: 'coach',
            keyword: FIXTURE_KEYWORD,
            replace: -1,
        }
        expect(reduce(one, past, content)).toBe(one)
        expect(reduce(one, negative, content)).toBe(one)
    })

    it('is the identity when replace is given with a legacy that has no roster', () => {
        const state = withFarm(dead(), { coaches: [flatCoach(10)] })
        for (const legacy of ['offspring', 'none'] as const) {
            const action: Action = { type: 'succeed', legacy, keyword: FIXTURE_KEYWORD, replace: 0 }
            expect(reduce(state, action, content)).toBe(state)
        }
    })

    it('agrees with isApplicable on every one of those', () => {
        const state = withFarm(dead(), { coaches: [flatCoach(10)] })
        const cases: Action[] = [
            asCoach,
            asOffspring,
            released,
            { type: 'succeed', legacy: 'coach', keyword: FIXTURE_KEYWORD, replace: 0 },
            { type: 'succeed', legacy: 'coach', keyword: FIXTURE_KEYWORD, replace: 5 },
            { type: 'succeed', legacy: 'none', keyword: '' },
        ]
        for (const action of cases) {
            expect(reduce(state, action, content) === state).toBe(!isApplicable(state, action, content))
        }
    })
})

describe('the successor', () => {
    it('is a plain newborn of its keyword under legacy none', () => {
        const before = dead()
        const after = reduce(before, released, content)
        const breed = content.breeds.find((candidate) => candidate.id === fixtureOrigin.breed)

        expect(after.creature.origin).toEqual(fixtureOrigin)
        expect(after.creature.stats).toEqual({ ...fixtureOrigin.base })
        expect(after.creature.lifespan).toBe(fixtureOrigin.lifespanMonths)
        expect(after.creature.fatigue).toBe(0)
        expect(after.creature.stress).toBe(0)
        expect(after.creature.fullness).toBe(tuning.fullness.initial)
        expect(after.creature.weight).toBe(breed?.baseWeight)
        expect(after.creature.rank).toBe('E')
        expect(after.creature.techniques).toEqual(innateTechniques(fixtureOrigin.breed, content))
        expect(after.generation).toBe(before.generation + 1)
        expect(after.coaches).toBe(before.coaches)
    })

    // Offspring inherit surplus, never moves, and coaches teach nothing. So
    // every arrival starts over on what it knows, whatever the legacy.
    it('starts over on techniques, whatever the parent learned', () => {
        const parent = withCreature(dead(), {
            techniques: [...innateTechniques(fixtureOrigin.breed, content), 'ram', 'set-guard'],
        })

        for (const action of [released, asOffspring, asCoach]) {
            const after = reduce(parent, action, content)
            expect(after.creature.techniques).toEqual(innateTechniques(after.creature.origin.breed, content))
            expect(after.creature.techniques).not.toContain('ram')
        }

        // And across a keyword that reads to another breed, it is that breed's.
        const cross: Action = { type: 'succeed', legacy: 'offspring', keyword: CROSS_KEYWORD }
        const after = reduce(parent, cross, content)
        expect(statTotal(after.creature.stats)).toBeGreaterThan(statTotal(crossOrigin.base))
        expect(after.creature.techniques).toEqual(innateTechniques(crossOrigin.breed, content))
    })

    // The same name is the same creature: the shrine is a function, so a line
    // that keeps its keyword keeps everything the keyword decided.
    it('is the same creature again when succeeded with its own keyword', () => {
        const before = dead()
        const after = reduce(before, released, content)
        expect(after.creature.origin).toEqual(before.creature.origin)
    })

    it('is a different creature under a keyword that reads differently', () => {
        const before = dead()
        const renamed: Action = { type: 'succeed', legacy: 'none', keyword: CROSS_KEYWORD }
        const after = reduce(before, renamed, content)

        expect(after.creature.origin).toEqual(crossOrigin)
        expect(after.creature.origin.breed).not.toBe(before.creature.origin.breed)
        expect(after.creature.lifespan).toBe(crossOrigin.lifespanMonths)
    })

    it('carries the inherited surplus under legacy offspring', () => {
        const before = dead()
        const after = reduce(before, asOffspring, content)

        expect(after.creature.stats).toEqual(
            offspringStats(before.creature.stats, fixtureOrigin, fixtureOrigin, tuning),
        )
        expect(statTotal(after.creature.stats)).toBeGreaterThan(statTotal(fixtureOrigin.base))
        expect(after.coaches).toEqual([])
    })

    it("takes its own reading's lifespan and weight across a cross-keyword combine", () => {
        const before = dead()
        const crossBreed = content.breeds.find((candidate) => candidate.id === crossOrigin.breed)
        const cross: Action = { type: 'succeed', legacy: 'offspring', keyword: CROSS_KEYWORD }
        const after = reduce(before, cross, content)

        expect(after.creature.origin).toEqual(crossOrigin)
        expect(after.creature.lifespan).toBe(crossOrigin.lifespanMonths)
        expect(after.creature.weight).toBe(crossBreed?.baseWeight)
        // Its own base, plus the parent's work measured over the parent's own base.
        expect(after.creature.stats).toEqual(offspringStats(before.creature.stats, fixtureOrigin, crossOrigin, tuning))
    })

    it('gives an untrained parent a newborn of its own reading', () => {
        const before = withCreature(freshState(), { lifespan: 0, stats: { ...fixtureOrigin.base } })
        const after = reduce(before, asOffspring, content)
        expect(after.creature.stats).toEqual({ ...fixtureOrigin.base })
    })

    it('is a newborn under legacy coach: the retiree teaches, it does not breed', () => {
        const after = reduce(dead(), asCoach, content)
        expect(after.creature.stats).toEqual({ ...fixtureOrigin.base })
    })
})

describe('the roster after a succession', () => {
    it('seats the dead creature in a free slot', () => {
        const before = dead()
        const after = reduce(before, asCoach, content)

        expect(after.coaches).toHaveLength(1)
        expect(after.coaches[0]).toEqual({
            breed: before.creature.origin.breed,
            stats: { ...before.creature.stats },
        })
    })

    it('overwrites only the named slot when the roster is full', () => {
        const first = flatCoach(10)
        const second = flatCoach(20)
        const before = withFarm(dead(), { coaches: [first, second] })
        const action: Action = { type: 'succeed', legacy: 'coach', keyword: FIXTURE_KEYWORD, replace: 1 }
        const after = reduce(before, action, content)

        expect(after.coaches).toHaveLength(tuning.coach.slots)
        expect(after.coaches[0]).toEqual(first)
        expect(after.coaches[1]).toEqual({
            breed: before.creature.origin.breed,
            stats: { ...before.creature.stats },
        })
    })

    it('is untouched by the other two legacies', () => {
        const before = withFarm(dead(), { coaches: [flatCoach(10)] })
        expect(reduce(before, asOffspring, content).coaches).toBe(before.coaches)
        expect(reduce(before, released, content).coaches).toBe(before.coaches)
    })

    it('freezes what it seats: later training does not move a coach', () => {
        const before = dead()
        let after = reduce(before, asCoach, content)
        const seated = structuredClone(after.coaches[0])

        for (let month = 0; month < 6; month += 1) {
            after = reduce(after, { type: 'train', drill: 'stone-haul', intensity: 'hard' }, content)
            after = reduce(after, { type: 'advance_month' }, content)
        }
        expect(after.coaches[0]).toEqual(seated)
    })
})

describe('a succession costs nothing but a generation', () => {
    it('leaves the month, the RNG, and the ledger where they were', () => {
        for (const action of [asCoach, asOffspring, released]) {
            const before = { ...dead(), month: 40, money: 555 }
            const after = reduce(before, action, content)

            expect(after.month).toBe(before.month)
            expect(after.rng).toEqual(before.rng)
            expect(after.ledger).toEqual(before.ledger)
            expect(after.generation).toBe(before.generation + 1)
        }
    })

    it('starts the successor on its own clock', () => {
        for (const action of [asCoach, asOffspring, released]) {
            const before = { ...dead(), month: 40, arrival: 0 }
            const after = reduce(before, action, content)

            expect(after.arrival).toBe(before.month)
            expect(creatureAge(after)).toBe(0)
        }
    })

    it('gives the successor the same stake every generation, rich parent or broke', () => {
        // The purse used to carry over, and a creature that spent its winnings
        // stranded its successor below the entry fees (ADR 0009).
        for (const money of [0, 55, 5000]) {
            const after = reduce({ ...dead(), money }, asCoach, content)
            expect(after.money).toBe(tuning.money.initial)
        }
    })

    it('does not revive the creature it replaced', () => {
        const before = deadFarm(42)
        expect(before.creature.lifespan).toBe(0)

        const after = reduce(before, asCoach, content)
        expect(after.generation).toBe(before.generation + 1)
        expect(after.creature.lifespan).toBe(fixtureOrigin.lifespanMonths)
        // The dead creature is reachable only through the roster, never as itself.
        expect(after.creature).not.toEqual(before.creature)
        expect(after.coaches.at(-1)?.stats).toEqual({ ...before.creature.stats })
    })

    it('leaves the successor free to live its own months', () => {
        let state = reduce(deadFarm(42), asOffspring, content)
        const arrival = state.month
        for (let month = 0; month < 3; month += 1) {
            state = reduce(state, { type: 'advance_month' }, content)
        }
        expect(state.month).toBe(arrival + 3)
        // At least one month of lifespan per month lived; neglect costs more.
        expect(state.creature.lifespan).toBeLessThanOrEqual(fixtureOrigin.lifespanMonths - 3)
        expect(state.creature.lifespan).toBeGreaterThan(0)
    })

    it('round-trips through JSON and reduces identically afterwards', () => {
        const state = reduce(deadFarm(11), asCoach, content)
        const revived = JSON.parse(JSON.stringify(state)) as State
        expect(revived).toEqual(state)

        const action: Action = { type: 'train', drill: 'puzzle-box', intensity: 'normal' }
        expect(JSON.stringify(reduce(revived, action, content))).toBe(JSON.stringify(reduce(state, action, content)))
    })
})

describe('a coached generation trains faster than the one that taught it', () => {
    it('out-gains an uncoached successor on the same seed', () => {
        const parent = deadFarm(5)
        const drill: Action = { type: 'train', drill: 'stone-haul', intensity: 'normal' }

        const coached = reduce(reduce(parent, asCoach, content), drill, content)
        const bare = reduce(reduce(parent, released, content), drill, content)

        const gained = STAT_IDS.reduce(
            (total, stat) => total + (coached.creature.stats[stat] - bare.creature.stats[stat]),
            0,
        )
        expect(gained).toBeGreaterThan(0)
    })
})
