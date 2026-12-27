import * as fc from 'fast-check'
/**
 * The save is the action log.
 *
 * Four fields, a version, and a door that never throws. The round trip is
 * the main claim; the refusals are the door; and the other-content load is
 * the one place a save meets content it was not written under, which the sim
 * is already total over -- the count is a fact, not a failure.
 */
import { describe, expect, it } from 'vitest'

import { fromSave, parseSave, refused, SAVE_VERSION, startSession, toSave, dispatch } from '@portal/index.ts'
import type { Action } from '@sim/index'

import { actionSequenceArbitrary, keywordArbitrary, seedArbitrary } from './arbitraries.ts'
import { content, firstDrill, firstFood, FIXTURE_KEYWORD } from './helpers.ts'

/** A session with a handful of months on it. */
function played(seed = 42, keyword = FIXTURE_KEYWORD) {
    const log: readonly Action[] = [
        { type: 'train', drill: firstDrill.id, intensity: 'normal' },
        { type: 'feed', food: firstFood.id },
        { type: 'advance_month' },
        { type: 'rest' },
        { type: 'advance_month' },
    ]
    return log.reduce((farm, action) => dispatch(farm, action), startSession(seed, keyword, content))
}

/** A save as it would come back off a disk or out of a text box. */
function throughJson(value: unknown): unknown {
    return JSON.parse(JSON.stringify(value)) as unknown
}

describe('the save round trip', () => {
    it('is four fields and nothing else', () => {
        const save = toSave(played())
        expect(Object.keys(save).toSorted()).toEqual(['actions', 'keyword', 'seed', 'version'])
        expect(save.version).toBe(SAVE_VERSION)
    })

    it('comes back as the same log and the same state', () => {
        fc.assert(
            fc.property(seedArbitrary, keywordArbitrary, actionSequenceArbitrary(content), (seed, keyword, log) => {
                const session = log.reduce(
                    (farm, action) => dispatch(farm, action),
                    startSession(seed, keyword, content),
                )
                const parsed = parseSave(throughJson(toSave(session)))
                if (refused(parsed)) {
                    throw new Error(`a session did not survive its own save: ${parsed.error}`)
                }

                const loaded = fromSave(parsed, content)
                expect(loaded.session.actions).toEqual(session.actions)
                expect(loaded.session.state).toEqual(session.state)
                // Nothing was skipped: the log was written under this content.
                expect(loaded.skipped).toBe(0)
            }),
            { numRuns: 150 },
        )
    })

    it('holds the keyword the sim hashed, uncanonicalised', () => {
        const save = toSave(played(1, ' Fable '))
        expect(save.keyword).toBe(' Fable ')
        const parsed = parseSave(throughJson(save))
        if (refused(parsed)) {
            throw new Error(parsed.error)
        }
        expect(fromSave(parsed, content).session.state.creature.origin.keyword).toBe(' Fable ')
    })
})

/** The refusal message, or a failure saying the value was accepted. */
function refusal(value: unknown): string {
    const parsed = parseSave(value)
    if (!refused(parsed)) {
        throw new Error('parseSave accepted something it should not have')
    }
    return parsed.error
}

describe('a malformed save is refused', () => {
    const save = toSave(played())

    it('refuses a save missing a field', () => {
        const { keyword: _keyword, ...missing } = save
        expect(refusal(missing)).toContain('keyword')
    })

    it('refuses a save carrying an extra field', () => {
        expect(refusal({ ...save, month: 3 })).toContain('month')
    })

    it('refuses an action with an unknown type', () => {
        expect(refusal({ ...save, actions: [{ type: 'fly' }] })).toContain('actions')
    })

    it('refuses a train with no intensity', () => {
        expect(refusal({ ...save, actions: [{ type: 'train', drill: firstDrill.id }] })).toContain('intensity')
    })

    it('refuses anything that is not an object, without throwing', () => {
        for (const value of [null, undefined, 3, 'save', [], true]) {
            expect(() => parseSave(value)).not.toThrow()
            expect(refused(parseSave(value))).toBe(true)
        }
    })

    it('accepts a succession with and without a replacement slot', () => {
        const withSlot = { ...save, actions: [{ type: 'succeed', legacy: 'coach', keyword: 'x', replace: 1 }] }
        const without = { ...save, actions: [{ type: 'succeed', legacy: 'none', keyword: '' }] }
        for (const value of [withSlot, without]) {
            expect(refused(parseSave(value))).toBe(false)
        }
        // A replacement that is not a roster index at all is not a save.
        expect(refused(parseSave({ ...save, actions: [{ ...withSlot.actions[0], replace: -1 }] }))).toBe(true)
    })
})

describe('a save from other content still loads', () => {
    it('skips what the content no longer has, and counts it', () => {
        const session = played()
        const save = toSave(session)
        const renamed = {
            ...content,
            drills: content.drills.map((drill) =>
                drill.id === firstDrill.id ? { ...drill, id: `${drill.id}-renamed` } : drill,
            ),
        }

        const loaded = fromSave(save, renamed)
        const trains = save.actions.filter((action) => action.type === 'train').length
        expect(trains).toBeGreaterThan(0)
        expect(loaded.skipped).toBe(trains)
        expect(loaded.session.actions).toHaveLength(save.actions.length - trains)
        // The log that remains is a log this content can replay.
        expect(loaded.session.state).toEqual(
            fromSave({ ...save, actions: [...loaded.session.actions] }, renamed).session.state,
        )
    })

    it('reports 0 when every action still applies', () => {
        expect(fromSave(toSave(played()), content).skipped).toBe(0)
    })
})
