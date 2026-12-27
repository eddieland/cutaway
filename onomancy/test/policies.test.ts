import { describe, expect, it } from 'vitest'

import { TECHNIQUE_CLASSES } from '@content/schema/index'
import {
    alwaysPraise,
    alwaysScold,
    answering,
    balanced,
    chain,
    coachThenCombine,
    dispositionNames,
    dispositions,
    fickle,
    focus,
    focusName,
    buildOf,
    habitWorth,
    idler,
    planFor,
    playful,
    policies,
    policyNames,
    REFERENCE_STANCE,
    stance,
    silent,
    stanceName,
    towardPlan,
    weakestCoach,
} from '@policies/index'
import type { Policy } from '@policies/index'
import type { Action, State } from '@sim/index'
import { isApplicable, rankIndex, reduce, statTotal } from '@sim/index'

import { content, deadFarm, flatCoach, flatStats, freshState, tuning, withCreature, withFarm } from './helpers.ts'

/**
 * The same content with the ladder taken away. The cadence is defined over
 * the months the ladder leaves alone, so this is how a test reads a cadence
 * without the calendar interleaved into it.
 */
const noLadder = { ...content, tournaments: [] }

const trainingMonths = (name: (typeof policyNames)[number], world: typeof content) => {
    let state = freshState(1)
    let months = 0
    let trained = 0
    while (months < 24) {
        const action = policies[name](state, world)
        if (action.type === 'train') {
            trained += 1
        }
        if (action.type === 'advance_month') {
            months += 1
        }
        state = reduce(state, action, world)
    }
    return trained
}

describe('policies are pure and deterministic', () => {
    it('returns deeply equal actions for deeply equal states', () => {
        for (const name of policyNames) {
            const a = freshState(5)
            const b = JSON.parse(JSON.stringify(a)) as typeof a
            expect(policies[name](a, content)).toEqual(policies[name](b, content))
        }
    })

    it('never emits an action the reducer would ignore', () => {
        for (const name of policyNames) {
            for (const seed of [1, 42, 1000]) {
                let state = freshState(seed)
                while (state.creature.lifespan > 0) {
                    const action = policies[name](state, content)
                    expect(isApplicable(state, action, content)).toBe(true)
                    const next = reduce(state, action, content)
                    expect(next).not.toBe(state)
                    state = next
                }
                expect(state.month).toBeGreaterThan(0)
            }
        }
    })

    it('rotates through every drill in content order', () => {
        for (const name of policyNames) {
            const used = new Set<string>()
            let state = freshState(1)
            while (state.creature.lifespan > 0) {
                const action = policies[name](state, content)
                if (action.type === 'train') {
                    used.add(action.drill)
                }
                state = reduce(state, action, content)
            }
            expect([...used].toSorted()).toEqual(content.drills.map((drill) => drill.id).toSorted())
        }
    })

    it('spends one regimen slot and one feed slot per month', () => {
        for (const name of policyNames) {
            let state = freshState(2)
            for (let month = 0; month < 12; month += 1) {
                const regimen = policies[name](state, content)
                expect(['train', 'rest', 'enter_tournament']).toContain(regimen.type)
                state = reduce(state, regimen, content)

                const meal = policies[name](state, content)
                expect(meal.type).toBe('feed')
                state = reduce(state, meal, content)

                const clock = policies[name](state, content)
                expect(clock.type).toBe('advance_month')
                state = reduce(state, clock, content)
            }
            expect(state.month).toBe(12)
        }
    })

    it('differ only in cadence: train-heavy trains most, rest-heavy least', () => {
        // With no ladder to interrupt it, the cadence is the whole story.
        expect(trainingMonths('train-heavy', noLadder)).toBe(18)
        expect(trainingMonths('balanced', noLadder)).toBe(12)
        expect(trainingMonths('rest-heavy', noLadder)).toBe(6)

        // With one, the ordering survives: a meet costs every policy the same month.
        expect(trainingMonths('train-heavy', content)).toBeGreaterThan(trainingMonths('balanced', content))
        expect(trainingMonths('balanced', content)).toBeGreaterThan(trainingMonths('rest-heavy', content))
    })
})

/** The cheapest entry fee the ladder charges at `rank`. */
function floorFee(rank: string): number {
    const fees = content.tournaments.filter((t) => t.rank === rank).map((t) => t.entryFee)
    return Math.min(...fees)
}

describe('policies work the ladder', () => {
    it('enters the meet at its own rank instead of training or resting', () => {
        for (const name of policyNames) {
            let state = freshState(3)
            let competed = 0

            while (state.creature.lifespan > 0) {
                const action = policies[name](state, content)
                if (action.type === 'enter_tournament') {
                    const meet = content.tournaments.find((t) => t.id === action.tournament)
                    // Its own rank, unless the purse cannot reach its own rank at all.
                    if (state.money >= floorFee(state.creature.rank)) {
                        expect(meet?.rank).toBe(state.creature.rank)
                    }
                    expect(meet?.monthOfYear).toBe(state.month % content.tuning.calendar.monthsPerYear)
                    competed += 1
                }
                state = reduce(state, action, content)
            }

            expect(competed).toBeGreaterThan(0)
            expect(state.creature.rank).not.toBe('E')
        }
    })

    it('takes a meet over the cadence action whenever it can pay', () => {
        for (const name of policyNames) {
            let state = freshState(5)
            while (state.month < 1) {
                state = reduce(state, policies[name](state, content), content)
            }

            // Month 1 is the rank E meet and a newborn is rank E with the fee in hand.
            expect(state.month).toBe(1)
            expect(policies[name](state, content)).toEqual({
                type: 'enter_tournament',
                tournament: 'paddock-trials',
                // The reference stance: the innate class, and the one a creature that
                // learned nothing fights in whatever it names.
                stance: 'strike',
            })
        }
    })

    it('enters below its own rank only when it cannot afford its own', () => {
        // The guard is the whole rule: winning down the ladder pays but does not
        // promote, so a player who can afford its own rank never goes down for
        // one, and a broke one goes down rather than sit the rest of a life out
        // (ADR 0013).
        for (const name of policyNames) {
            let state = freshState(9)
            let droppedWhileSolvent = 0
            let dropped = 0

            while (state.creature.lifespan > 0) {
                const action = policies[name](state, content)
                if (action.type === 'enter_tournament') {
                    const meet = content.tournaments.find((t) => t.id === action.tournament)
                    const own = state.creature.rank
                    if (meet !== undefined && meet.rank !== own) {
                        expect(rankIndex(meet.rank)).toBeLessThan(rankIndex(own))
                        dropped += 1
                        droppedWhileSolvent += state.money >= floorFee(own) ? 1 : 0
                    }
                }
                state = reduce(state, action, content)
            }

            expect(droppedWhileSolvent).toBe(0)
            // The committed ladder does strand this creature, so the fallback is
            // exercised rather than merely permitted.
            expect(dropped).toBeGreaterThan(0)
        }
    })

    it('takes the highest meet it can afford when it drops', () => {
        // The committed calendar holds one meet a month, so the choice between
        // two meets below a rank is made against content that holds two.
        const monthOfYear = content.tournaments.find((t) => t.rank === 'D')?.monthOfYear ?? 0
        const drop = content.tournaments.find((t) => t.monthOfYear === monthOfYear && t.rank === 'D')
        const cheap = content.tournaments.find((t) => t.rank === 'E')
        if (drop === undefined || cheap === undefined) {
            throw new Error('content has no D or E meet')
        }
        const alsoOpen = { ...cheap, id: 'also-open', monthOfYear }
        // The cheap one first in content order, so "first applicable" would take
        // it and only "highest rank below" takes the other.
        const twoOpen = { ...content, tournaments: [alsoOpen, ...content.tournaments] }

        const atMonth = withCreature({ ...freshState(4), month: monthOfYear }, { rank: 'B' })
        const broke = withFarm(atMonth, { money: drop.entryFee })
        expect(balanced(broke, twoOpen)).toEqual({
            type: 'enter_tournament',
            tournament: drop.id,
            stance: 'strike',
        })

        // One coin short of the D fee, the free E meet is what is left.
        const poorer = withFarm(atMonth, { money: drop.entryFee - 1 })
        expect(balanced(poorer, twoOpen)).toEqual({
            type: 'enter_tournament',
            tournament: alsoOpen.id,
            stance: 'strike',
        })
    })
})

describe('disposition policies', () => {
    it('returns deeply equal succeed actions for deeply equal dead states', () => {
        for (const name of dispositionNames) {
            const a = deadFarm(5)
            const b = JSON.parse(JSON.stringify(a)) as typeof a
            const action = dispositions[name](a, content)
            expect(action).toEqual(dispositions[name](b, content))
            expect(action.type).toBe('succeed')
        }
    })

    it('emits an applicable succession from every dead farm it is handed', () => {
        for (const name of dispositionNames) {
            for (const successions of [0, 1, 2]) {
                const state = deadFarm(7, successions)
                expect(isApplicable(state, dispositions[name](state, content), content)).toBe(true)
            }
        }
    })

    it('names the weakest coach once the roster is full', () => {
        const weak = flatCoach(1)
        const strong = flatCoach(tuning.stats.cap)
        const state = withFarm(deadFarm(3), { coaches: [strong, weak] })

        const action = dispositions['always-coach'](state, content)
        expect(action).toEqual({
            type: 'succeed',
            legacy: 'coach',
            keyword: state.creature.origin.keyword,
            replace: 1,
        })
        expect(weakestCoach(withFarm(state, { coaches: [weak, strong] }), content)).toBe(0)
    })

    it('breaks a tie on the lowest index', () => {
        const same = flatCoach(40)
        const state = withFarm(deadFarm(3), { coaches: [same, same] })
        expect(weakestCoach(state, content)).toBe(0)
    })

    it('seats one coach and then combines forever under coach-then-combine', () => {
        const empty = deadFarm(3)
        expect(coachThenCombine(empty, content)).toMatchObject({ type: 'succeed', legacy: 'coach' })
        const seated = withFarm(empty, { coaches: [flatCoach(50)] })
        expect(coachThenCombine(seated, content)).toMatchObject({ type: 'succeed', legacy: 'offspring' })
    })
})

describe('chained policies', () => {
    const GENERATIONS = 3

    it('drives three generations from three seeds without ever stalling', () => {
        for (const name of dispositionNames) {
            for (const seed of [1, 42, 1000]) {
                const policy = chain(policies.balanced, dispositions[name])
                let state = freshState(seed)
                let raisedWhileDead = 0

                for (let generation = 0; generation < GENERATIONS; generation += 1) {
                    while (state.creature.lifespan > 0) {
                        const action = policy(state, content)
                        expect(isApplicable(state, action, content)).toBe(true)
                        const next = reduce(state, action, content)
                        expect(next).not.toBe(state)
                        state = next
                    }
                    expect(state.generation).toBe(generation)
                    if (generation === GENERATIONS - 1) {
                        break
                    }

                    // While dead, the raising policy must not be consulted: every action
                    // it can emit is inapplicable, so a stall would prove it was.
                    if (isApplicable(state, policies.balanced(state, content), content)) {
                        raisedWhileDead += 1
                    }

                    const succession = policy(state, content)
                    expect(succession.type).toBe('succeed')
                    const next = reduce(state, succession, content)
                    expect(next).not.toBe(state)
                    state = next
                }

                expect(raisedWhileDead).toBe(0)
                expect(state.generation).toBe(GENERATIONS - 1)
            }
        }
    })

    it('leaves the control flat and lets the ratcheting ones climb', () => {
        const totals = new Map<string, number[]>()

        for (const name of dispositionNames) {
            const policy = chain(policies.balanced, dispositions[name])
            const perGeneration: number[] = []
            let state = freshState(11)

            for (let generation = 0; generation < GENERATIONS; generation += 1) {
                while (state.creature.lifespan > 0) {
                    state = reduce(state, policy(state, content), content)
                }
                perGeneration.push(statTotal(state.creature.stats))
                if (generation < GENERATIONS - 1) {
                    state = reduce(state, policy(state, content), content)
                }
            }
            totals.set(name, perGeneration)
        }

        const control = totals.get('no-ratchet') ?? []
        for (const name of ['always-coach', 'always-combine', 'coach-then-combine'] as const) {
            const climbed = totals.get(name) ?? []
            expect(climbed[GENERATIONS - 1]).toBeGreaterThan(control[GENERATIONS - 1] ?? 0)
        }
    })
})

/** Every action `policy` takes over one life. None is a no-op while the creature is alive. */
function actionsOverALife(policy: Policy, start: State): readonly Action[] {
    const taken: Action[] = []
    let state = start
    while (state.creature.lifespan > 0) {
        const action = policy(state, content)
        const next = reduce(state, action, content)
        expect(next).not.toBe(state)
        taken.push(action)
        state = next
    }
    return taken
}

describe('focus policies', () => {
    const drills = content.drills

    // A focus policy is the `balanced` cadence with the rotation replaced by one
    // drill. Two keywords and three seeds because the point of the policy is to
    // be run against several creatures, and a policy that stalls on one of them
    // is a policy that cannot measure anything.
    it('trains its own drill and nothing else, from every seed and keyword', () => {
        for (const [index, drill] of drills.entries()) {
            const policy = focus(index)
            for (const keyword of ['reference', 'fable']) {
                for (const seed of [1, 2, 3]) {
                    const life = actionsOverALife(policy, freshState(seed, keyword))
                    const trained = life.filter((action) => action.type === 'train')
                    expect(trained.length).toBeGreaterThan(0)
                    for (const action of trained) {
                        expect(action.drill).toBe(drill.id)
                        expect(action.intensity).toBe('normal')
                    }
                }
            }
        }
    })

    it('alternates training and rest over the months the ladder leaves alone', () => {
        const policy = focus(0)
        let state = freshState(4)
        const regimens: string[] = []

        for (let month = 0; month < 12; month += 1) {
            while (state.ledger.regimen === 'none' || !state.ledger.fed) {
                state = reduce(state, policy(state, noLadder), noLadder)
            }
            regimens.push(state.ledger.regimen)
            state = reduce(state, { type: 'advance_month' }, noLadder)
        }

        expect(regimens).toEqual(Array.from({ length: 12 }, (_value, month) => (month % 2 === 0 ? 'train' : 'rest')))
    })

    // A measurement instrument, not a way to play: single mode and the CLI's
    // policy list must not grow four rows because the sweep exists.
    it('is not a registered policy', () => {
        expect(policyNames.some((name) => name.startsWith('focus:'))).toBe(false)
        expect(focusName('stone-haul')).toBe('focus:stone-haul')
    })
})

describe('stance policies', () => {
    // A stance policy is the `balanced` cadence with a fixed entry stance. Two
    // keywords and three seeds for the same reason the focus policies get
    // them: a policy that stalls on one creature cannot measure anything.
    it('fights in its own class, from every seed and keyword', () => {
        for (const className of TECHNIQUE_CLASSES) {
            const policy = stance(className)
            for (const keyword of ['reference', 'fable']) {
                for (const seed of [1, 2, 3]) {
                    const life = actionsOverALife(policy, freshState(seed, keyword))
                    const entered = life.filter((action) => action.type === 'enter_tournament')
                    expect(entered.length).toBeGreaterThan(0)
                    for (const action of entered) {
                        expect(action.stance).toBe(className)
                    }
                }
            }
        }
    })

    // `strike` is the innate class and the one a creature that learned nothing
    // fights in whatever it names, so it is the closest thing to neutral a
    // required payload has -- and it is what the reference cadence enters in.
    it('is the reference policy exactly, in the reference stance', () => {
        const striking = stance(REFERENCE_STANCE)
        for (const seed of [1, 42]) {
            let state = freshState(seed)
            while (state.creature.lifespan > 0) {
                const action = striking(state, content)
                expect(action).toEqual(policies.balanced(JSON.parse(JSON.stringify(state)) as typeof state, content))
                state = reduce(state, action, content)
            }
        }
    })

    // A measurement instrument, not a way to play: single mode and the CLI's
    // policy list must not grow three rows because the sweep exists.
    it('is not a registered policy', () => {
        expect(policyNames.some((name) => name.startsWith('stance:'))).toBe(false)
        expect(stanceName('ward')).toBe('stance:ward')
        expect(TECHNIQUE_CLASSES.map((className) => stanceName(className))).toEqual([
            'stance:strike',
            'stance:feint',
            'stance:ward',
        ])
    })
})

describe('a line keeps its name', () => {
    // Every disposition names `state.creature.origin.keyword`. Naming a literal
    // would make generation 1 a different creature and confound every chained
    // assertion, the control's included.
    it("hands the successor the dead creature's own origin, under every disposition", () => {
        for (const keyword of ['reference', 'fable']) {
            const state = deadFarm(9, 0, 'coach', keyword)
            for (const name of dispositionNames) {
                const action = dispositions[name](state, content)
                expect(action).toMatchObject({ type: 'succeed', keyword: state.creature.origin.keyword })

                const after = reduce(state, action, content)
                expect(after).not.toBe(state)
                expect(after.creature.origin).toEqual(state.creature.origin)
            }
        }
    })
})

/** Every action a policy takes over one whole life. */
function lifeOf(policy: Policy, seed: number, keyword: string): readonly Action[] {
    let state = freshState(seed, keyword)
    const taken: Action[] = []
    while (state.creature.lifespan > 0) {
        const action = policy(state, content)
        const next = reduce(state, action, content)
        if (next === state) {
            throw new Error(`stalled on ${action.type}`)
        }
        taken.push(action)
        state = next
    }
    return taken
}

/** Every answer a policy gives over one life. */
const said = (policy: Policy) =>
    lifeOf(policy, 5, 'fable').flatMap((action) => (action.type === 'respond' ? [action.answer] : []))

describe('answer policies', () => {
    const plan = planFor(content.drills.slice(0, 1))

    it('say what their rule says, and never stall', () => {
        expect(new Set(said(answering(balanced, alwaysPraise)))).toEqual(new Set(['praise']))
        expect(new Set(said(answering(balanced, alwaysScold)))).toEqual(new Set(['scold']))
        expect(new Set(said(answering(balanced, fickle)))).toEqual(new Set(['praise', 'scold']))
        expect(said(answering(balanced, towardPlan(plan))).length).toBeGreaterThan(0)
    })

    it('leave the raising policy alone when they say nothing', () => {
        expect(lifeOf(answering(balanced, silent), 5, 'fable')).toEqual(lifeOf(balanced, 5, 'fable'))
    })

    it('read a habit`s worth off content, the plan, and the creature', () => {
        const even = buildOf(flatStats(100))
        const worths = content.habits.map((habit) => habitWorth(habit, plan, even))
        expect(Math.max(...worths)).toBeGreaterThan(0)
        expect(Math.min(...worths)).toBeLessThan(0)
        // Another plan ranks the same habits differently, which is the point.
        const other = planFor(content.drills.slice(1, 2))
        expect(content.habits.map((habit) => habitWorth(habit, other, even))).not.toEqual(worths)
        // So does another build.
        const strong = buildOf({ ...flatStats(100), might: 400 })
        expect(content.habits.map((habit) => habitWorth(habit, plan, strong))).not.toEqual(worths)
    })
})

describe('pastime policies', () => {
    it('play, and only the pastimes this farm has open', () => {
        const open = new Set(content.pastimes.filter((entry) => entry.opensAt === 0).map((entry) => entry.id))
        for (const policy of [playful, idler]) {
            const played = lifeOf(policy, 5, 'fable').flatMap((action) =>
                action.type === 'play' ? [action.pastime] : [],
            )
            expect(new Set(played)).toEqual(open)
        }
        expect(lifeOf(idler, 5, 'fable').some((action) => action.type === 'train')).toBe(false)
    })
})
