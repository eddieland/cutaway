import * as fc from 'fast-check'
/**
 * Moves are enumerated by the portal and judged by the sim.
 *
 * Two claims and one shape. The claims: a move marked applicable always
 * moves the state and one marked otherwise never does, and the list is
 * content's length rather than a number written here. The shape: a fixed
 * order, because the goldens downstream are diffs.
 */
import { describe, expect, it } from 'vitest'

import type { Content } from '@content/schema/index'
import { INTENSITIES, TECHNIQUE_CLASSES } from '@content/schema/index'
import { moves, successions } from '@portal/index.ts'
import type { State } from '@sim/index'
import { ANSWERS, reduce, replay } from '@sim/index'

import { actionSequenceArbitrary, deadFarmArbitrary, keywordArbitrary, seedArbitrary } from './arbitraries.ts'
import { content, freshState, tuning, withCreature, withFarm } from './helpers.ts'

const reachableStateArbitrary: fc.Arbitrary<State> = fc.oneof(
    fc
        .tuple(seedArbitrary, keywordArbitrary, actionSequenceArbitrary(content))
        .map(([seed, keyword, actions]) => replay(seed, keyword, actions, content)),
    deadFarmArbitrary(content),
)

describe('applicable moves apply, and the rest do not', () => {
    it('holds for every move and every succession of any reachable state', () => {
        fc.assert(
            fc.property(reachableStateArbitrary, keywordArbitrary, (state, keyword) => {
                const listed = [...moves(state, content), ...successions(state, content, keyword)]
                for (const move of listed) {
                    const next = reduce(state, move.action, content)
                    expect({ action: move.action, moved: next !== state }).toEqual({
                        action: move.action,
                        moved: move.applicability.ok,
                    })
                }
            }),
            { numRuns: 200 },
        )
    })
})

/** The shipped content with the collections cut down. */
function trimmed(drills: number, foods: number, tournaments: number): Content {
    return {
        ...content,
        drills: content.drills.slice(0, drills),
        foods: content.foods.slice(0, foods),
        tournaments: content.tournaments.slice(0, tournaments),
    }
}

function counts(state: State, against: Content) {
    const listed = moves(state, against)
    return {
        train: listed.filter((move) => move.action.type === 'train').length,
        rest: listed.filter((move) => move.action.type === 'rest').length,
        play: listed.filter((move) => move.action.type === 'play').length,
        respond: listed.filter((move) => move.action.type === 'respond').length,
        feed: listed.filter((move) => move.action.type === 'feed').length,
        enter: listed.filter((move) => move.action.type === 'enter_tournament').length,
        month: listed.filter((move) => move.action.type === 'advance_month').length,
    }
}

describe('the list is content-driven', () => {
    it('counts one train per drill and intensity, one feed per food, one entry per meet and stance', () => {
        expect(counts(freshState(), content)).toEqual({
            train: content.drills.length * INTENSITIES.length,
            rest: 1,
            play: content.pastimes.length,
            respond: ANSWERS.length,
            feed: content.foods.length,
            enter: content.tournaments.length * TECHNIQUE_CLASSES.length,
            month: 1,
        })
    })

    it('changes with content, and nothing is hard-coded', () => {
        const small = trimmed(2, 1, 3)
        expect(counts(freshState(), small)).toEqual({
            train: 2 * INTENSITIES.length,
            rest: 1,
            play: content.pastimes.length,
            respond: ANSWERS.length,
            feed: 1,
            enter: 3 * TECHNIQUE_CLASSES.length,
            month: 1,
        })
        // Content with none of a kind lists none of that move, and still lists
        // the ones that are not content at all.
        expect(counts(freshState(), trimmed(0, 0, 0))).toEqual({
            train: 0,
            rest: 1,
            play: content.pastimes.length,
            respond: ANSWERS.length,
            feed: 0,
            enter: 0,
            month: 1,
        })
    })

    it('names every drill, food, and meet content has, in content order', () => {
        const listed = moves(freshState(), content)
        const drills = listed.flatMap((move) => (move.action.type === 'train' ? [move.action.drill] : []))
        expect([...new Set(drills)]).toEqual(content.drills.map((drill) => drill.id))

        const foods = listed.flatMap((move) => (move.action.type === 'feed' ? [move.action.food] : []))
        expect(foods).toEqual(content.foods.map((food) => food.id))

        const meets = listed.flatMap((move) =>
            move.action.type === 'enter_tournament' ? [move.action.tournament] : [],
        )
        expect([...new Set(meets)]).toEqual(content.tournaments.map((meet) => meet.id))
    })

    it('is in a fixed order: drills, rest, pastimes, answers, foods, meets, the month', () => {
        const kinds: readonly string[] = moves(freshState(), content).map((move) => move.action.type)
        const first = (kind: string) => kinds.indexOf(kind)
        expect(first('train')).toBe(0)
        expect(first('rest')).toBeGreaterThan(first('train'))
        expect(first('play')).toBeGreaterThan(first('rest'))
        expect(first('respond')).toBeGreaterThan(first('play'))
        expect(first('feed')).toBeGreaterThan(first('respond'))
        expect(first('enter_tournament')).toBeGreaterThan(first('feed'))
        expect(first('advance_month')).toBe(kinds.length - 1)
        // The same list twice is the same list: the order depends on nothing else.
        expect(moves(freshState(), content)).toEqual(moves(freshState(), content))
    })
})

describe('a dead creature', () => {
    const dead = withCreature(freshState(), { lifespan: 0 })

    it('has no move but a succession, and every one of them reads `dead`', () => {
        for (const move of moves(dead, content)) {
            expect(move.applicability).toEqual({ ok: false, reason: 'dead' })
        }
        expect(successions(dead, content, 'x').some((move) => move.applicability.ok)).toBe(true)
    })

    it('offers one succession per seat once the roster is full', () => {
        const coach = { breed: content.breeds[0]?.id ?? '', stats: { ...dead.creature.stats } }
        const full = withFarm(dead, { coaches: Array.from({ length: tuning.coach.slots }, () => coach) })

        const listed = successions(full, content, 'heir')
        const seats = listed.flatMap((move) =>
            move.action.type === 'succeed' && move.action.legacy === 'coach' ? [move.action.replace] : [],
        )
        expect(seats).toEqual(Array.from({ length: tuning.coach.slots }, (_seat, index) => index))
        for (const move of listed) {
            expect(move.applicability.ok).toBe(true)
        }
    })

    it('offers one coach succession with no seat named while the roster has room', () => {
        const listed = successions(dead, content, 'heir')
        expect(listed).toHaveLength(3)
        expect(listed.map((move) => move.action.type === 'succeed' && move.action.legacy)).toEqual([
            'coach',
            'offspring',
            'none',
        ])
        for (const move of listed) {
            expect(move.action.type === 'succeed' && move.action.replace).toBeUndefined()
        }
    })

    it('carries the keyword it was handed, and does not touch it', () => {
        for (const move of successions(dead, content, ' Fable ')) {
            expect(move.action.type === 'succeed' && move.action.keyword).toBe(' Fable ')
        }
    })
})
