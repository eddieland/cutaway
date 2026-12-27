import { describe, expect, it } from 'vitest'

import { STAT_IDS } from '@content/schema/index'
import {
    consultShrine,
    EMPTY_LEDGER,
    initialState,
    innateTechniques,
    isAlive,
    reduce,
    STATE_VERSION,
    statTotal,
} from '@sim/index'
import { seedRng } from '@sim/rng'

import { content, fixtureOrigin, FIXTURE_KEYWORD, freshState, tuning, zeroBandContent } from './helpers.ts'

describe('initial state', () => {
    it('comes from the keyword and the seed alone', () => {
        const state = initialState(4, FIXTURE_KEYWORD, content)
        const breed = content.breeds.find((candidate) => candidate.id === fixtureOrigin.breed)

        expect(state.creature.origin).toEqual(fixtureOrigin)
        expect(state.creature.stats).toEqual(fixtureOrigin.base)
        expect(state.creature.lifespan).toBe(fixtureOrigin.lifespanMonths)
        expect(state.creature.fatigue).toBe(0)
        expect(state.creature.stress).toBe(0)
        expect(state.creature.fullness).toBe(tuning.fullness.initial)
        expect(state.creature.weight).toBe(breed?.baseWeight)
        expect(state.creature.rank).toBe('E')
        expect(state.creature.techniques).toEqual(innateTechniques(fixtureOrigin.breed, content))
        expect(state.version).toBe(STATE_VERSION)
        expect(state.money).toBe(tuning.money.initial)
        expect(state.month).toBe(0)
        expect(state.arrival).toBe(0)
        expect(state.generation).toBe(0)
        expect(state.coaches).toEqual([])
        expect(state.ledger).toEqual(EMPTY_LEDGER)
        expect(state.rng).toEqual(seedRng(4))
        expect(isAlive(state)).toBe(true)
    })

    // The keyword decides who arrives; the seed decides how the dice fall. The
    // shrine touches no RNG, so the two are independent by construction.
    it('separates who arrives from how the dice fall', () => {
        const sameName = [initialState(1, 'fable', content), initialState(2, 'fable', content)]
        expect(sameName[0]?.creature.origin).toEqual(sameName[1]?.creature.origin)
        expect(sameName[0]?.rng).not.toEqual(sameName[1]?.rng)

        const sameSeed = [initialState(7, 'fable', content), initialState(7, 'Fable', content)]
        expect(sameSeed[0]?.rng).toEqual(sameSeed[1]?.rng)
        expect(sameSeed[0]?.rng).toEqual(seedRng(7))
        expect(sameSeed[0]?.creature.origin).not.toEqual(sameSeed[1]?.creature.origin)
    })

    it('admits any string as a keyword', () => {
        for (const keyword of ['', '   ', 'gänseblümchen', '\u{1F300}', 'x'.repeat(500)]) {
            const state = initialState(1, keyword, content)
            expect(state.creature.origin).toEqual(consultShrine(keyword, content))
            expect(state.creature.origin.keyword).toBe(keyword)
        }
    })

    // At zero bands the shrine is the breed, exactly as before it existed. This
    // is the property task 8.1's regression proof rests on.
    it('is the breed itself when every band is 0', () => {
        const state = initialState(4, FIXTURE_KEYWORD, zeroBandContent)
        const origin = state.creature.origin
        const breed = zeroBandContent.breeds.find((candidate) => candidate.id === origin.breed)
        if (breed === undefined) {
            throw new Error('the shrine named a breed content does not have')
        }

        expect(state.creature.stats).toEqual({ ...breed.baseStats })
        expect(origin.affinity).toEqual({ ...breed.affinity })
        expect(state.creature.lifespan).toBe(breed.lifespanMonths)
        expect(state.creature.weight).toBe(breed.baseWeight)
    })

    it('sums the six stats', () => {
        const state = freshState()
        const expected = STAT_IDS.reduce((total, stat) => total + fixtureOrigin.base[stat], 0)
        expect(statTotal(state.creature.stats)).toBe(expected)
    })
})

describe('serialization', () => {
    it('round-trips through JSON and reduces identically', () => {
        let state = freshState(11)
        for (let month = 0; month < 40; month += 1) {
            const drill = content.drills[month % content.drills.length]?.id ?? ''
            state = reduce(state, { type: 'train', drill, intensity: 'hard' }, content)
            state = reduce(state, { type: 'feed', food: 'honeycake' }, content)
            state = reduce(state, { type: 'advance_month' }, content)
        }
        // Forty months of every drill in turn teach any breed something, so
        // the round trip carries a learned list and not only the innate one.
        expect(state.creature.techniques.length).toBeGreaterThan(
            innateTechniques(state.creature.origin.breed, content).length,
        )

        const revived = JSON.parse(JSON.stringify(state)) as typeof state
        expect(revived).toEqual(state)

        const action = { type: 'train', drill: 'puzzle-box', intensity: 'normal' } as const
        expect(JSON.stringify(reduce(revived, action, content))).toBe(JSON.stringify(reduce(state, action, content)))
    })

    // The keyword is the first string the sim stores, and it round-trips like
    // everything else -- including one whose code points are outside the BMP.
    it('round-trips a non-ASCII keyword', () => {
        const state = reduce(initialState(3, 'gänseblümchen \u{1F300}', content), { type: 'rest' }, content)
        const revived = JSON.parse(JSON.stringify(state)) as typeof state

        expect(revived).toEqual(state)
        expect(revived.creature.origin.keyword).toBe('gänseblümchen \u{1F300}')
        expect(JSON.stringify(reduce(revived, { type: 'advance_month' }, content))).toBe(
            JSON.stringify(reduce(state, { type: 'advance_month' }, content)),
        )
    })
})
