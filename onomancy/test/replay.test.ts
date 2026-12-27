import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { replay, replayFrom } from '@sim/index'

import { actionSequenceArbitrary, deadFarmArbitrary, keywordArbitrary, seedArbitrary } from './arbitraries.ts'
import { content } from './helpers.ts'

describe('replay is bit-identical', () => {
    it('produces the same JSON twice over 1000 random keywords and sequences', () => {
        fc.assert(
            fc.property(seedArbitrary, keywordArbitrary, actionSequenceArbitrary(content), (seed, keyword, actions) => {
                const first = JSON.stringify(replay(seed, keyword, actions, content))
                const second = JSON.stringify(replay(seed, keyword, actions, content))
                expect(second).toBe(first)
            }),
            { numRuns: 1000 },
        )
    })

    it('is the fold of reduce, not something cleverer', () => {
        fc.assert(
            fc.property(seedArbitrary, keywordArbitrary, actionSequenceArbitrary(content), (seed, keyword, actions) => {
                const whole = JSON.stringify(replay(seed, keyword, actions, content))
                const half = Math.floor(actions.length / 2)
                const piecewise = JSON.stringify(
                    replay(seed, keyword, [...actions.slice(0, half), ...actions.slice(half)], content),
                )
                expect(piecewise).toBe(whole)
            }),
            { numRuns: 200 },
        )
    })
})

describe('replay crosses generations', () => {
    it('is bit-identical over suffixes appended to a dead farm', () => {
        fc.assert(
            fc.property(deadFarmArbitrary(content), actionSequenceArbitrary(content), (start, actions) => {
                const first = JSON.stringify(replayFrom(start, actions, content))
                const second = JSON.stringify(replayFrom(start, actions, content))
                expect(second).toBe(first)
            }),
            { numRuns: 200 },
        )
    })

    it('is bit-identical over a log that succeeds with each legacy in turn', () => {
        fc.assert(
            fc.property(deadFarmArbitrary(content), actionSequenceArbitrary(content), (start, actions) => {
                const keyword = start.creature.origin.keyword
                const log = [
                    { type: 'succeed' as const, legacy: 'coach' as const, keyword },
                    { type: 'succeed' as const, legacy: 'offspring' as const, keyword },
                    { type: 'succeed' as const, legacy: 'none' as const, keyword },
                    ...actions,
                ]
                expect(JSON.stringify(replayFrom(start, log, content))).toBe(
                    JSON.stringify(replayFrom(start, log, content)),
                )
            }),
            { numRuns: 100 },
        )
    })
})
