import * as fc from 'fast-check'
/**
 * What a creature knows, how it came to know it, and which of it comes out.
 *
 * Three rules, one describe block each: innate techniques arrive with the
 * creature, training teaches on the drill that teaches, and selection walks
 * the classes with the stance first.
 */
import { describe, expect, it } from 'vitest'

import type { Content, StatId, Technique } from '@content/schema/index'
import { STAT_IDS } from '@content/schema/index'
import type { Action, State } from '@sim/index'
import { innateTechniques, learnTechniques, reduce, selectTechnique } from '@sim/index'

import { actionSequenceArbitrary, seedArbitrary, keywordArbitrary } from './arbitraries.ts'
import { content, freshState, PLAIN_BLOW, technique, tuning, withCreature } from './helpers.ts'

const { scale } = tuning

/** A technique content does not have, built from a shipped one. */
function invented(patch: Partial<Technique> & { readonly id: string }): Technique {
    return { ...technique(PLAIN_BLOW), ...patch }
}

/** A six-stat block at `value`, with the named stats overridden. */
function block(value: number, patch: Partial<Record<StatId, number>> = {}) {
    const stats = Object.fromEntries(STAT_IDS.map((stat) => [stat, value])) as Record<StatId, number>
    return { ...stats, ...patch }
}

/**
 * A state of the given breed with the given stats, seated by hand. Keyword
 * readings vary the breed, and these tests are about the breed gate.
 */
function creatureOf(breed: string, stats: Record<StatId, number>, known?: readonly string[]): State {
    const state = freshState(1)
    const origin = { ...state.creature.origin, breed, base: stats }
    return withCreature(state, {
        origin,
        stats,
        techniques: known ?? innateTechniques(breed, content),
    })
}

describe('innate techniques', () => {
    it('are the innate ones listing the breed, in content order', () => {
        for (const breed of content.breeds) {
            const expected = content.techniques
                .filter((candidate) => candidate.innate && candidate.breeds.includes(breed.id))
                .map((candidate) => candidate.id)
            expect(innateTechniques(breed.id, content)).toEqual(expected)
            expect(expected.length).toBeGreaterThan(0)
        }
    })

    it('are what a newborn knows, and nothing else', () => {
        for (const breed of content.breeds) {
            const state = creatureOf(breed.id, block(25))
            expect(state.creature.techniques).toEqual(innateTechniques(breed.id, content))
        }
        const fresh = freshState(1)
        expect(fresh.creature.techniques).toEqual(innateTechniques(fresh.creature.origin.breed, content))
    })

    it('names a breed nobody lists nothing', () => {
        expect(innateTechniques('no-such-breed', content)).toEqual([])
    })
})

describe('learning a technique', () => {
    // `ram`: taught by `stone-haul`, gated on might, and only `loam-strider`
    // may learn it. Everything below is that technique from a different angle.
    const ram = technique('ram')

    it('appends it when the drill teaches it and the stats meet it', () => {
        const state = creatureOf('loam-strider', block(50))
        const learned = learnTechniques(state.creature, ram.drill ?? '', content)
        expect(learned).toContain(ram.id)
        expect(learned.at(-1)).toBe('ram')
        // Everything it already knew is still there, in order.
        expect(learned.slice(0, state.creature.techniques.length)).toEqual(state.creature.techniques)
    })

    it('teaches nothing on another drill', () => {
        const state = creatureOf('loam-strider', block(50))
        for (const drill of content.drills) {
            if (drill.id === ram.drill) {
                continue
            }
            // Another drill may teach its own, but never this one.
            expect(learnTechniques(state.creature, drill.id, content)).not.toContain(ram.id)
        }
        // A drill that teaches this breed nothing returns the list by reference.
        expect(learnTechniques(state.creature, 'puzzle-box', content)).toBe(state.creature.techniques)
    })

    it('judges the threshold after the gain', () => {
        const shortOf = creatureOf('loam-strider', block(50, { might: ram.requires.might - 1 }))
        const justAt = creatureOf('loam-strider', block(50, { might: ram.requires.might }))
        expect(learnTechniques(shortOf.creature, ram.drill ?? '', content)).not.toContain(ram.id)
        expect(learnTechniques(justAt.creature, ram.drill ?? '', content)).toContain(ram.id)
    })

    it('gates on the breed whatever the stats', () => {
        expect(ram.breeds).not.toContain('mirefox')
        const strong = creatureOf('mirefox', block(tuning.stats.cap))
        expect(learnTechniques(strong.creature, ram.drill ?? '', content)).not.toContain(ram.id)
    })

    it('never teaches the same technique twice', () => {
        const state = creatureOf('loam-strider', block(50))
        const once = learnTechniques(state.creature, ram.drill ?? '', content)
        const twice = learnTechniques({ ...state.creature, techniques: once }, ram.drill ?? '', content)
        expect(twice).toBe(once)
    })

    it('learns every technique a drill teaches, in content order', () => {
        // `set-forms` teaches both wards; a loam-strider that meets both learns
        // them in the order content lists them.
        const state = creatureOf('loam-strider', block(90))
        const learned = learnTechniques(state.creature, 'set-forms', content)
        const taught = content.techniques
            .filter((candidate) => candidate.drill === 'set-forms' && candidate.breeds.includes('loam-strider'))
            .map((candidate) => candidate.id)
        expect(learned.slice(state.creature.techniques.length)).toEqual(taught)
    })
})

describe('learning through the reducer', () => {
    /** A train action on the drill that teaches `ram`. */
    const stoneHaul: Action = { type: 'train', drill: 'stone-haul', intensity: 'normal' }

    it('appends the technique in the same action as the gain', () => {
        const short = technique('ram').requires.might - 1
        const state = creatureOf('loam-strider', block(short, { might: short }))
        const after = reduce(state, stoneHaul, content)
        // The gain carries might over the threshold and `ram` is learned in that action.
        expect(after.creature.stats.might).toBeGreaterThanOrEqual(technique('ram').requires.might)
        expect(after.creature.techniques).toContain('ram')
    })

    it('leaves every stat, meter, and the RNG exactly where content without it would', () => {
        const state = creatureOf('loam-strider', block(60))
        const without: Content = {
            ...content,
            techniques: content.techniques.filter((candidate) => candidate.innate),
        }

        const taught = reduce(state, stoneHaul, content)
        const untaught = reduce({ ...state, creature: { ...state.creature } }, stoneHaul, without)

        expect(taught.creature.techniques).toContain('ram')
        expect(untaught.creature.techniques).not.toContain('ram')
        // Everything but the list is untouched by the technique's existence.
        expect({ ...taught.creature, techniques: [] }).toEqual({ ...untaught.creature, techniques: [] })
        expect(taught.rng).toEqual(untaught.rng)
        expect(taught.money).toBe(untaught.money)
    })

    it('grows the list by appending and never loses or repeats an entry', () => {
        fc.assert(
            fc.property(seedArbitrary, keywordArbitrary, actionSequenceArbitrary(content), (seed, keyword, actions) => {
                let state = freshState(seed, keyword)
                for (const action of actions) {
                    const next = reduce(state, action, content)
                    const before = state.creature.techniques
                    const after = next.creature.techniques
                    if (next.generation === state.generation) {
                        expect(after.slice(0, before.length)).toEqual(before)
                    }
                    expect(new Set(after).size).toBe(after.length)
                    state = next
                }
            }),
            { numRuns: 200 },
        )
    })
})

describe('selecting a technique', () => {
    const strike = invented({ id: 'a-strike', class: 'strike', power: scale })
    const bigStrike = invented({ id: 'big-strike', class: 'strike', power: 2 * scale })
    const feint = invented({ id: 'a-feint', class: 'feint', power: scale })
    const ward = invented({ id: 'a-ward', class: 'ward', power: scale, accuracy: 0 })

    it('takes the stance class first', () => {
        const known = [strike, feint, ward]
        expect(selectTechnique(known, 'feint', false)?.id).toBe(feint.id)
        expect(selectTechnique(known, 'strike', false)?.id).toBe(strike.id)
        expect(selectTechnique(known, 'ward', false)?.id).toBe(ward.id)
    })

    it('skips the ward class while a ward is held', () => {
        const known = [ward, strike]
        expect(selectTechnique(known, 'ward', false)?.id).toBe(ward.id)
        // Warded, the canonical order puts `strike` before `feint`.
        expect(selectTechnique(known, 'ward', true)?.id).toBe(strike.id)
    })

    it('falls through to the innate attack when the stance has no candidate', () => {
        const known = [technique(PLAIN_BLOW)]
        for (const stance of ['strike', 'feint', 'ward'] as const) {
            expect(selectTechnique(known, stance, false)?.id).toBe(PLAIN_BLOW)
        }
    })

    it('takes the highest power in the class, earliest known on a tie', () => {
        expect(selectTechnique([strike, bigStrike], 'strike', false)?.id).toBe(bigStrike.id)
        expect(selectTechnique([bigStrike, strike], 'strike', false)?.id).toBe(bigStrike.id)
        const tied = invented({ id: 'tied', class: 'strike', power: strike.power })
        expect(selectTechnique([strike, tied], 'strike', false)?.id).toBe(strike.id)
        expect(selectTechnique([tied, strike], 'strike', false)?.id).toBe(tied.id)
    })

    it('has nothing to offer an empty list, or a warded ward-only one', () => {
        expect(selectTechnique([], 'strike', false)).toBeUndefined()
        expect(selectTechnique([ward], 'ward', true)).toBeUndefined()
    })
})
