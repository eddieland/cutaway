/**
 * The creature's character: what the shrine reads of it, what the player's
 * answers make of it, and what the portal says about it.
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import type { Habit } from '@content/schema/index'
import { habitSchema, STAT_IDS, TEMPER_IDS } from '@content/schema/index'
import { crossCheck } from '@content/validate'
import {
    characterView,
    dispatch,
    facts,
    lineageView,
    parseSave,
    pastimesView,
    refused,
    SAVE_VERSION,
    startSession,
    successionView,
    toSave,
} from '@portal/index.ts'
import { keywordDigest } from '@sim/hash'
import type { Action, State } from '@sim/index'
import {
    ANSWERS,
    applicability,
    consultShrine,
    effectAt,
    generations,
    habitBonus,
    heldHabits,
    inheritedHabits,
    innateHabits,
    knownTastes,
    lanes,
    praiseWorth,
    reduce,
    replayFrom,
    restingSpirits,
    ringStats,
    scoldingCost,
    spiritsBonus,
} from '@sim/index'

import { actionSequenceArbitrary, deadFarmArbitrary, keywordArbitrary, seedArbitrary } from './arbitraries.ts'
import { afterMoment, content, evenState, firstDrill, freshState, tuning, withCreature, withFarm } from './helpers.ts'

const [habit] = content.habits as readonly [Habit, ...Habit[]]

/** A state whose creature has just done `habit` and is waiting on an answer. */
function waiting(state: State, id = habit.id): State {
    return { ...state, ledger: { ...state.ledger, regimen: 'rest', moment: { habit: id, answer: 'none' } } }
}

/** The points one hard month of training is worth at these spirits. */
const gained = (spirits: number) => {
    const before = withCreature(evenState(3), { spirits })
    const after = reduce(before, { type: 'train', drill: firstDrill.id, intensity: 'hard' }, content)
    return STAT_IDS.reduce((sum, stat) => sum + after.creature.stats[stat] - before.creature.stats[stat], 0)
}

/** What scolding costs an otherwise even creature. */
const cost = (bold: number, stubborn: number) => {
    const { creature } = evenState()
    const temper = { ...creature.origin.temper, bold, stubborn }
    return scoldingCost({ ...creature, origin: { ...creature.origin, temper } }, tuning)
}

describe('the shrine reads a character', () => {
    it('keeps every axis in the band and never makes one food both loved and hated', () => {
        fc.assert(
            fc.property(keywordArbitrary, (keyword) => {
                const { temper, loves, hates } = consultShrine(keyword, content)
                for (const axis of TEMPER_IDS) {
                    expect(Math.abs(temper[axis])).toBeLessThanOrEqual(tuning.shrine.temper.spread)
                }
                const foods = content.foods.map((food) => food.id)
                expect(foods).toContain(loves)
                expect(foods).toContain(hates)
                expect(loves).not.toBe(hates)
            }),
            { numRuns: 1000 },
        )
    })

    it('reads it from lanes after the old ones, which mean what they meant', () => {
        // Growing the count is all that happened: a lane is a function of the
        // digest and its own index, so the first fourteen cannot have moved.
        const before = 2 + 2 * STAT_IDS.length
        const digest = keywordDigest('fable')
        expect(lanes(digest, before + 6).slice(0, before)).toEqual(lanes(digest, before))
    })

    it('reaches every food as loved and as hated', () => {
        const read = Array.from({ length: 200 }, (_entry, index) => consultShrine(`k${String(index)}`, content))
        expect(new Set(read.map((origin) => origin.loves)).size).toBe(content.foods.length)
        expect(new Set(read.map((origin) => origin.hates)).size).toBe(content.foods.length)
    })
})

describe('spirits', () => {
    it('drift to the resting point and stay there', () => {
        const start = withCreature(evenState(), { spirits: 0, fatigue: 0, stress: 0 })
        const resting = restingSpirits(start.creature.origin.temper, tuning)
        let state = start
        for (let month = 0; month < 20; month += 1) {
            const next = reduce(state, { type: 'advance_month' }, content)
            expect(next.creature.spirits - state.creature.spirits).toBeLessThanOrEqual(tuning.spirits.driftPerMonth)
            state = next
        }
        expect(state.creature.spirits).toBe(resting)
    })

    it('make training worth more when high and less when low', () => {
        expect(gained(0)).toBeLessThan(gained(tuning.spirits.neutral))
        expect(gained(tuning.spirits.cap)).toBeGreaterThan(gained(tuning.spirits.neutral))
        expect(spiritsBonus(tuning.spirits.neutral, tuning)).toBe(0)
    })
})

describe('bond', () => {
    it('grows in a kind month and is lost in an overworked one', () => {
        const kind = withCreature(evenState(), { fatigue: 0, stress: 0 })
        const hard = withCreature(evenState(), { fatigue: tuning.fatigue.cap, stress: tuning.stress.cap })
        const month: Action = { type: 'advance_month' }
        expect(reduce(kind, month, content).creature.bond).toBe(kind.creature.bond + tuning.bond.growthPerMonth)
        expect(reduce(hard, month, content).creature.bond).toBe(hard.creature.bond - tuning.bond.overwork)
    })
})

describe('tastes', () => {
    const origin = consultShrine('fable', content)
    const start = freshState(1, 'fable')

    it('are unknown until the food is eaten', () => {
        expect(knownTastes(start.creature)).toEqual({ loves: null, hates: null })
        const treated = reduce(start, { type: 'feed', food: origin.loves }, content)
        expect(knownTastes(treated.creature)).toEqual({ loves: origin.loves, hates: null })
        expect(treated.creature.spirits).toBe(start.creature.spirits + tuning.spirits.lovedMeal)

        const forced = reduce(start, { type: 'feed', food: origin.hates }, content)
        expect(knownTastes(forced.creature)).toEqual({ loves: null, hates: origin.hates })
        expect(forced.creature.bond).toBe(start.creature.bond - tuning.bond.hatedMeal)
    })

    it('are kept off the page until then', () => {
        const told = facts(start, content).filter((fact) => fact.path === 'character.loves')
        expect(told).toEqual([{ path: 'character.loves', value: null }])
    })
})

describe('moments', () => {
    it('come in about two months of three, and every habit shows', () => {
        const seen = new Map<string, number>()
        let open = 0
        const count = 3000
        for (let seed = 0; seed < count; seed += 1) {
            const { moment } = reduce(evenState(seed), { type: 'rest' }, content).ledger
            if (moment !== null) {
                open += 1
                seen.set(moment.habit, (seen.get(moment.habit) ?? 0) + 1)
            }
        }
        expect(open / count).toBeGreaterThan(0.62)
        expect(open / count).toBeLessThan(0.71)
        expect([...seen.keys()].toSorted()).toEqual(content.habits.map((entry) => entry.id).toSorted())
    })

    it('spend two draws whether or not one opens, on rest and on play', () => {
        for (let seed = 0; seed < 50; seed += 1) {
            const before = freshState(seed)
            expect(reduce(before, { type: 'rest' }, content).rng).toEqual(afterMoment(before.rng))
            const pastime = content.pastimes[0]?.id ?? ''
            expect(reduce(before, { type: 'play', pastime }, content).rng).toEqual(afterMoment(before.rng))
        }
    })

    it('take one answer, refuse a second, and refuse one when nothing happened', () => {
        const state = waiting(evenState())
        const answer: Action = { type: 'respond', answer: 'praise' }
        expect(applicability(evenState(), answer, content)).toEqual({ ok: false, reason: 'no_moment' })
        const after = reduce(state, answer, content)
        expect(after.ledger.moment?.answer).toBe('praise')
        expect(after.rng).toEqual(state.rng)
        expect(applicability(after, answer, content)).toEqual({ ok: false, reason: 'already_answered' })
        expect(reduce(after, answer, content)).toBe(after)
    })

    it('make the creature what is praised, and less of what is scolded or ignored', () => {
        const state = waiting(withCreature(evenState(), { habits: { [habit.id]: 40 } }))
        const strength = (from: State) => from.creature.habits[habit.id] ?? 0
        const [praised, scolded] = ANSWERS.map((answer) => reduce(state, { type: 'respond', answer }, content))
        if (praised === undefined || scolded === undefined) {
            throw new Error('two answers')
        }
        expect(strength(praised)).toBe(40 + tuning.answers.praise.habit)
        expect(strength(scolded)).toBe(40 - tuning.answers.scold.habit)
        expect(strength(reduce(state, { type: 'advance_month' }, content))).toBe(40 - tuning.answers.silence.habit)
        expect(praised.creature.spirits).toBeGreaterThan(state.creature.spirits)
        expect(praised.creature.bond).toBeGreaterThan(state.creature.bond)
        expect(scolded.creature.spirits).toBeLessThan(state.creature.spirits)
        expect(scolded.creature.bond).toBeLessThan(state.creature.bond)
    })

    it('are worth less praise the more there has been', () => {
        const spoiled = withCreature(evenState(), { indulgence: tuning.answers.indulgence.cap })
        expect(praiseWorth(evenState().creature, tuning)).toBe(tuning.scale)
        expect(praiseWorth(spoiled.creature, tuning)).toBe(0)
        const after = reduce(waiting(spoiled), { type: 'respond', answer: 'praise' }, content)
        expect(after.creature.habits[habit.id] ?? 0).toBe(0)
    })

    it('cost a timid creature more than a stubborn one when scolded', () => {
        const spread = tuning.shrine.temper.spread
        expect(cost(-spread, 0)).toBeGreaterThan(cost(0, 0))
        expect(cost(0, spread)).toBeLessThan(cost(0, 0))
    })
})

describe('habits', () => {
    it('do nothing at strength 0, and scale to their full amount', () => {
        for (const entry of content.habits) {
            for (const effect of entry.effects) {
                const stat = 'stat' in effect ? effect.stat : undefined
                expect(habitBonus({ [entry.id]: 0 }, effect.kind, content, stat)).toBe(0)
                expect(habitBonus({ [entry.id]: tuning.habits.cap }, effect.kind, content, stat)).toBe(effect.amount)
            }
        }
        expect(effectAt(-300, 50, tuning)).toBe(-150)
        const plain = evenState().creature
        expect(ringStats(plain, content)).toEqual(plain.stats)
    })

    it('ignore an id content does not have', () => {
        expect(heldHabits({ 'no-such-habit': 50 }, content)).toEqual([])
    })

    it('pass to an offspring at half of the parent`s strongest, and never past its own', () => {
        const ids = content.habits.map((entry) => entry.id)
        const [first = '', second = '', third = ''] = ids
        const own = innateHabits({ bold: 0, warm: 0, lively: 0, stubborn: 0 }, content)
        const taken = inheritedHabits({ [first]: 100, [second]: 80, [third]: 60 }, own, content)
        expect([taken[first], taken[second], taken[third]]).toEqual([50, 40, 0])
        expect(inheritedHabits({ [first]: 100 }, { [first]: 70 }, content)[first]).toBe(70)
    })

    it('reach an offspring and nobody else through `succeed`', () => {
        const dead = withCreature(evenState(), { lifespan: 0, habits: { [habit.id]: 100 } })
        const keyword = 'fable'
        const own = innateHabits(consultShrine(keyword, content).temper, content)
        const strength = (legacy: 'offspring' | 'none') =>
            reduce(dead, { type: 'succeed', legacy, keyword }, content).creature.habits[habit.id]
        expect(strength('offspring')).toBe(Math.max(50, own[habit.id] ?? 0))
        expect(strength('none')).toBe(own[habit.id] ?? 0)
        const view = successionView(dead, content, keyword)
        expect(view.inherited.find((held) => held.habit === habit.id)?.strength).toBe(strength('offspring'))
    })

    it('have a good side and a bad side, or do not load', () => {
        const kind = { ...habit, effects: habit.effects.filter((effect) => effect.kind === 'coins') }
        expect(habitSchema.safeParse(kind).success).toBe(false)
        const doubled = { ...habit, effects: [...kind.effects, ...kind.effects] }
        const habits = [doubled, ...content.habits.slice(1)]
        expect(() => {
            crossCheck({ ...content, habits })
        }).toThrow(new RegExp(habit.id, 'u'))
    })
})

describe('pastimes', () => {
    it('open by generation, and are refused by name before that', () => {
        const late = content.pastimes.find((pastime) => pastime.opensAt > 0)
        if (late === undefined) {
            throw new Error('content opens nothing later')
        }
        const action: Action = { type: 'play', pastime: late.id }
        expect(applicability(freshState(), action, content)).toEqual({ ok: false, reason: 'not_open_yet' })
        const grown = withFarm(freshState(), { generation: late.opensAt })
        expect(applicability(grown, action, content)).toEqual({ ok: true })
        expect(applicability(grown, { type: 'play', pastime: 'no-such-thing' }, content)).toEqual({
            ok: false,
            reason: 'unknown_pastime',
        })
        expect(pastimesView(freshState(), content).pastimes).toHaveLength(content.pastimes.length)
    })

    it('spend the month`s regimen and keep every meter in range', () => {
        const farm = withFarm(freshState(), { generation: 9 })
        for (const pastime of content.pastimes) {
            const after = reduce(farm, { type: 'play', pastime: pastime.id }, content)
            expect(after.ledger.regimen).toBe('play')
            expect(after.creature.fatigue).toBeGreaterThanOrEqual(0)
            expect(applicability(after, { type: 'rest' }, content)).toEqual({ ok: false, reason: 'regimen_spent' })
        }
    })
})

describe('meters stay in range', () => {
    it('over any action sequence, across generations', () => {
        fc.assert(
            fc.property(deadFarmArbitrary(content), actionSequenceArbitrary(content), (start, actions) => {
                const { creature } = replayFrom(start, actions, content)
                const ranged: readonly (readonly [number, number])[] = [
                    [creature.spirits, tuning.spirits.cap],
                    [creature.bond, tuning.bond.cap],
                    [creature.indulgence, tuning.answers.indulgence.cap],
                    ...Object.values(creature.habits).map((value) => [value, tuning.habits.cap] as const),
                ]
                for (const [value, cap] of ranged) {
                    expect(Number.isInteger(value)).toBe(true)
                    expect(value).toBeGreaterThanOrEqual(0)
                    expect(value).toBeLessThanOrEqual(cap)
                }
            }),
            { numRuns: 300 },
        )
    })
})

describe('generations', () => {
    it('ends where the replay ends, with one entry per creature, each earlier one dead', () => {
        fc.assert(
            fc.property(deadFarmArbitrary(content), actionSequenceArbitrary(content), (start, actions) => {
                const all = generations(start, actions, content)
                const last = replayFrom(start, actions, content)
                expect(all.at(-1)).toEqual(last)
                expect(all).toHaveLength(last.generation - start.generation + 1)
                for (const ended of all.slice(0, -1)) {
                    expect(ended.creature.lifespan).toBe(0)
                }
            }),
            { numRuns: 300 },
        )
    })
})

describe('the lineage view', () => {
    it('lists each creature that has been succeeded, with what became of it', () => {
        let session = startSession(3, 'fable', content)
        expect(lineageView(session).past).toEqual([])
        for (const [legacy, keyword] of [
            ['offspring', 'bramble'],
            ['none', 'third'],
        ] as const) {
            while (session.state.creature.lifespan > 0) {
                session = dispatch(session, { type: 'advance_month' })
            }
            session = dispatch(session, { type: 'succeed', legacy, keyword })
        }
        const { past } = lineageView(session)
        expect(past.map((entry) => [entry.generation, entry.keyword, entry.legacy])).toEqual([
            [0, 'fable', 'offspring'],
            [1, 'bramble', 'none'],
        ])
        expect(past.reduce((sum, entry) => sum + entry.months, 0)).toBe(session.state.arrival)
    })
})

describe('the character view', () => {
    it('says what each habit is worth now and at full strength', () => {
        const state = withCreature(evenState(), { habits: { [habit.id]: 50 } })
        const shown = characterView(state, content).habits.find((entry) => entry.habit === habit.id)
        expect(shown?.strength).toBe(50)
        for (const [index, effect] of habit.effects.entries()) {
            expect(shown?.effects[index]?.full).toBe(effect.amount)
            expect(shown?.effects[index]?.now).toBe(effectAt(effect.amount, 50, tuning))
        }
    })
})

describe('a save from before moments', () => {
    it('is refused, because its log would replay to another life', () => {
        fc.assert(
            fc.property(seedArbitrary, (seed) => {
                const save = toSave(startSession(seed, 'fable', content))
                expect(save.version).toBe(SAVE_VERSION)
                expect(refused(parseSave(save))).toBe(false)
                expect(parseSave({ ...save, version: 1 })).toEqual({
                    error: expect.stringMatching(/version/u) as string,
                })
            }),
            { numRuns: 5 },
        )
    })
})
