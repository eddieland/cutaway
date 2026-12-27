import * as fc from 'fast-check'
/**
 * What a drill would still teach.
 *
 * `techniqueProspects` and `learnTechniques` read the same three conditions
 * -- the breed may know it, the creature does not, the thresholds are met --
 * so the property that matters is that they never disagree: a prospect at
 * zero shortfall is exactly a technique next month's drill would append.
 * The scenarios pin the shortfall arithmetic and the empty case.
 */
import { describe, expect, it } from 'vitest'

import type { StatId } from '@content/schema/index'
import { STAT_IDS } from '@content/schema/index'
import type { Learner } from '@sim/index'
import { learnTechniques, replay, techniqueProspects } from '@sim/index'

import { actionSequenceArbitrary, keywordArbitrary, seedArbitrary } from './arbitraries.ts'
import { content, defaultBreed, freshState, technique, withCreature } from './helpers.ts'

/** A six-stat block at `value`, with the named stats overridden. */
function block(value: number, patch: Partial<Record<StatId, number>> = {}) {
    const stats = Object.fromEntries(STAT_IDS.map((stat) => [stat, value])) as Record<StatId, number>
    return { ...stats, ...patch }
}

/**
 * Creatures a log actually reaches, plus creatures with hand-drawn stat
 * blocks. The first covers what training produces; the second covers the
 * thresholds a life under the committed content walks straight past.
 */
const learnerArbitrary: fc.Arbitrary<Learner> = fc.oneof(
    fc
        .tuple(seedArbitrary, keywordArbitrary, actionSequenceArbitrary(content))
        .map(([seed, keyword, actions]) => replay(seed, keyword, actions, content).creature),
    fc
        .tuple(keywordArbitrary, fc.integer({ min: 0, max: 60 }), fc.integer({ min: 0, max: 60 }))
        .map(
            ([keyword, floor, might]) =>
                withCreature(freshState(1, keyword), { stats: block(floor, { might }) }).creature,
        ),
)

describe('prospects agree with learning', () => {
    it('is, per drill, exactly what that drill would teach this month', () => {
        fc.assert(
            fc.property(learnerArbitrary, (creature) => {
                for (const drill of content.drills) {
                    const ready = techniqueProspects(creature, content)
                        .filter((prospect) => prospect.drill === drill.id)
                        .filter((prospect) => STAT_IDS.every((stat) => prospect.shortfall[stat] === 0))
                        .map((prospect) => prospect.technique.id)

                    const known = creature.techniques.length
                    const taught = learnTechniques(creature, drill.id, content).slice(known)
                    expect(new Set(ready)).toEqual(new Set(taught))
                }
            }),
            { numRuns: 500 },
        )
    })

    it('lists only what the breed may know and the creature does not', () => {
        fc.assert(
            fc.property(learnerArbitrary, (creature) => {
                for (const prospect of techniqueProspects(creature, content)) {
                    expect(prospect.technique.breeds).toContain(creature.origin.breed)
                    expect(creature.techniques).not.toContain(prospect.technique.id)
                    // Every prospect names the one drill that teaches it.
                    expect(prospect.drill).toBe(prospect.technique.drill)
                }
            }),
            { numRuns: 300 },
        )
    })

    it('is in content order', () => {
        const creature = withCreature(freshState(1, 'reference'), { stats: block(0), techniques: [] }).creature
        const listed = techniqueProspects(creature, content).map((prospect) => prospect.technique.id)
        const inOrder = content.techniques
            .filter((candidate) => candidate.drill !== undefined)
            .filter((candidate) => candidate.breeds.includes(creature.origin.breed))
            .map((candidate) => candidate.id)
        expect(listed).toEqual(inOrder)
    })

    it('draws nothing: asking does not move the stream', () => {
        const state = freshState()
        const before = JSON.stringify(state.rng)
        techniqueProspects(state.creature, content)
        expect(JSON.stringify(state.rng)).toBe(before)
    })
})

describe('the shortfall is the distance', () => {
    // `ram` wants 35 might of a loam-strider and nothing else.
    const ram = technique('ram')
    const taught = ram.breeds[0] ?? defaultBreed.id

    const taughtBreed = (stats: Record<StatId, number>): Learner => ({
        origin: { breed: taught },
        stats,
        techniques: [],
    })

    it('is 1 on the stat a creature is one point short of, and 0 on the rest', () => {
        const short = techniqueProspects(taughtBreed(block(99, { might: ram.requires.might - 1 })), content)
        const prospect = short.find((candidate) => candidate.technique.id === ram.id)
        expect(prospect?.shortfall).toEqual(block(0, { might: 1 }))
    })

    it('is 0 everywhere on the month the threshold is reached', () => {
        const met = techniqueProspects(taughtBreed(block(99, { might: ram.requires.might })), content)
        expect(met.find((candidate) => candidate.technique.id === ram.id)?.shortfall).toEqual(block(0))
    })

    it('never goes negative on a creature that is far past the threshold', () => {
        for (const prospect of techniqueProspects(taughtBreed(block(999)), content)) {
            for (const stat of STAT_IDS) {
                expect(prospect.shortfall[stat]).toBe(0)
            }
        }
    })
})

describe('nothing left to learn', () => {
    it('is empty for a creature that knows every technique its breed may know', () => {
        const known = defaultBreed.id
        const everything = content.techniques
            .filter((candidate) => candidate.breeds.includes(known))
            .map((candidate) => candidate.id)
        const learner: Learner = { origin: { breed: known }, stats: block(0), techniques: everything }
        expect(techniqueProspects(learner, content)).toEqual([])
    })

    it('is empty for a breed nothing is taught to', () => {
        const learner: Learner = { origin: { breed: 'no-such-breed' }, stats: block(999), techniques: [] }
        expect(techniqueProspects(learner, content)).toEqual([])
    })
})
