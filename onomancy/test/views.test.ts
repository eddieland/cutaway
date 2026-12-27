/**
 * Views are pure arrangements of sim facts.
 *
 * Each test here asks one of two questions: does the view hold anything the
 * sim did not produce, and does it hold anything presentational. The first is
 * checked against the sim query the view arranges; the second is the
 * vocabulary ban that already covers the log's emitters, extended to the
 * module that arranges their output.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { STAT_IDS } from '@content/schema/index'
import { calendarView, kitView, meetView, monthView, rosterView, successionView } from '@portal/index.ts'
import type { EnterTournamentAction, State } from '@sim/index'
import {
    calendar,
    coachBonus,
    consultShrine,
    contribution,
    creatureAge,
    narrateTournament,
    offspringStats,
    replay,
    techniqueProspects,
} from '@sim/index'

import { actionSequenceArbitrary, deadFarmArbitrary, keywordArbitrary, seedArbitrary } from './arbitraries.ts'
import { content, deadFarm, freshState, tuning, withFarm } from './helpers.ts'

const stateArbitrary: fc.Arbitrary<State> = fc.oneof(
    fc
        .tuple(seedArbitrary, keywordArbitrary, actionSequenceArbitrary(content))
        .map(([seed, keyword, actions]) => replay(seed, keyword, actions, content)),
    deadFarmArbitrary(content),
)

/** Every view of a state, by name, so a property can walk all of them. */
function allViews(state: State, keyword: string) {
    return {
        month: monthView(state, content),
        kit: kitView(state, content),
        calendar: calendarView(state, content),
        roster: rosterView(state, content),
        succession: successionView(state, content, keyword),
    }
}

describe('a view survives a round trip', () => {
    it('is deeply equal taken before and after JSON', () => {
        fc.assert(
            fc.property(stateArbitrary, keywordArbitrary, (state, keyword) => {
                const parsed = JSON.parse(JSON.stringify(state)) as State
                expect(allViews(parsed, keyword)).toEqual(allViews(state, keyword))
            }),
            { numRuns: 200 },
        )
    })

    it('is itself plain data: a view survives its own JSON round trip', () => {
        fc.assert(
            fc.property(stateArbitrary, keywordArbitrary, (state, keyword) => {
                const views = allViews(state, keyword)
                expect(JSON.parse(JSON.stringify(views))).toEqual(views)
            }),
            { numRuns: 100 },
        )
    })
})

describe('the month view is the state, arranged', () => {
    it('reads its ages, meters, and bonus off the sim and nowhere else', () => {
        fc.assert(
            fc.property(stateArbitrary, (state) => {
                const view = monthView(state, content)
                expect(view.month).toBe(state.month)
                expect(view.age).toBe(creatureAge(state))
                expect(view.monthOfYear).toBe(state.month % tuning.calendar.monthsPerYear)
                expect(view.lifespan).toBe(state.creature.lifespan)
                expect(view.money).toBe(state.money)
                expect(view.alive).toBe(state.creature.lifespan > 0)

                const bonus = coachBonus(state.coaches, tuning)
                for (const [index, stat] of STAT_IDS.entries()) {
                    expect(view.stats[index]).toEqual({
                        id: stat,
                        value: state.creature.stats[stat],
                        cap: tuning.stats.cap,
                        bonus: bonus[stat],
                    })
                }
            }),
            { numRuns: 200 },
        )
    })

    it('dates the creature from its arrival, not from the farm clock', () => {
        const second = deadFarm(42, 1)
        expect(second.month).toBeGreaterThan(0)
        expect(monthView(second, content).age).toBe(second.month - second.arrival)
        expect(monthView(second, content).age).not.toBe(second.month)
    })
})

describe('prospects come from the sim', () => {
    it('are `techniqueProspects`, joined to the drill name and nothing more', () => {
        fc.assert(
            fc.property(stateArbitrary, (state) => {
                const view = kitView(state, content)
                const sim = techniqueProspects(state.creature, content)
                expect(view.prospects).toHaveLength(sim.length)

                for (const [index, prospect] of sim.entries()) {
                    const arranged = view.prospects[index]
                    expect(arranged?.technique).toBe(prospect.technique.id)
                    expect(arranged?.name).toBe(prospect.technique.name)
                    expect(arranged?.class).toBe(prospect.technique.class)
                    expect(arranged?.drill).toBe(prospect.drill)
                    expect(arranged?.drillName).toBe(content.drills.find((drill) => drill.id === prospect.drill)?.name)
                    expect(arranged?.shortfall).toEqual(
                        STAT_IDS.map((stat) => ({ id: stat, value: prospect.shortfall[stat] })),
                    )
                }
            }),
            { numRuns: 200 },
        )
    })

    it('lists what the creature knows, in the order it came to know it', () => {
        fc.assert(
            fc.property(stateArbitrary, (state) => {
                const known = kitView(state, content).known.map((entry) => entry.technique)
                expect(known).toEqual(
                    state.creature.techniques.filter((id) =>
                        content.techniques.some((technique) => technique.id === id),
                    ),
                )
            }),
            { numRuns: 100 },
        )
    })
})

describe('the calendar view is the calendar', () => {
    it('is `calendar`, with the ladder comparison the sim already orders', () => {
        fc.assert(
            fc.property(stateArbitrary, (state) => {
                const view = calendarView(state, content)
                const sim = calendar(state, content)
                expect(view.meets.map((meet) => meet.tournament)).toEqual(sim.map((entry) => entry.tournament.id))
                for (const [index, entry] of sim.entries()) {
                    expect(view.meets[index]?.monthsUntil).toBe(entry.monthsUntil)
                    expect(view.meets[index]?.fee).toBe(entry.tournament.entryFee)
                    expect(view.meets[index]?.prize).toBe(entry.tournament.prize)
                    expect(view.meets[index]?.rounds).toBe(entry.tournament.opponents.length)
                }
            }),
            { numRuns: 200 },
        )
    })
})

describe('the roster view is the roster', () => {
    it('gives each coach its contribution and counts the free seats', () => {
        const dead = deadFarm(42, 1)
        const view = rosterView(dead, content)
        expect(view.slots).toBe(tuning.coach.slots)
        expect(view.free).toBe(tuning.coach.slots - dead.coaches.length)
        expect(view.coaches).toHaveLength(dead.coaches.length)

        for (const [slot, coach] of dead.coaches.entries()) {
            const per = contribution(coach, tuning)
            expect(view.coaches[slot]?.slot).toBe(slot)
            expect(view.coaches[slot]?.contribution).toEqual(STAT_IDS.map((stat) => ({ id: stat, value: per[stat] })))
        }
    })

    it('reports every seat free on a farm that has retired nobody', () => {
        const view = rosterView(freshState(), content)
        expect(view.coaches).toEqual([])
        expect(view.free).toBe(tuning.coach.slots)
    })
})

/** A state standing on the day of the free rank E meet, with the fee in hand. */
function onMeetDay(): { state: State; action: EnterTournamentAction } {
    const meet = content.tournaments.find((candidate) => candidate.rank === 'E')
    if (meet === undefined) {
        throw new Error('test fixture: content has no rank E meet')
    }
    const state = withFarm({ ...freshState(42), month: meet.monthOfYear }, { money: 500 })
    return { state, action: { type: 'enter_tournament', tournament: meet.id, stance: 'strike' } }
}

describe('the meet view is the narration', () => {
    it('is one battle per log, each battle the log`s events in order', () => {
        const { state, action } = onMeetDay()
        const logs = narrateTournament(state, action, content)
        expect(logs.length).toBeGreaterThan(0)

        const view = meetView(state, action, content)
        expect(view.battles).toHaveLength(logs.length)
        for (const [round, log] of logs.entries()) {
            expect(view.battles[round]?.beats).toEqual(log.events)
            expect(view.battles[round]?.winner).toBe(log.winner)
            expect(view.battles[round]?.round).toBe(round)
        }
    })

    it('names the opponent each round was fought against', () => {
        const { state, action } = onMeetDay()
        const meet = content.tournaments.find((candidate) => candidate.id === action.tournament)
        const view = meetView(state, action, content)
        for (const battle of view.battles) {
            expect(battle.opponent).toBe(meet?.opponents[battle.round]?.id)
            expect(battle.opponentName).toBe(meet?.opponents[battle.round]?.name)
        }
    })

    it('leaves the state untouched, and narrates nothing the sim would refuse', () => {
        const { state, action } = onMeetDay()
        const before = JSON.stringify(state)
        meetView(state, action, content)
        expect(JSON.stringify(state)).toBe(before)

        // The wrong month: no battles, and the entry still names itself.
        const wrong = { ...state, month: state.month + 1 }
        const refused = meetView(wrong, action, content)
        expect(refused.battles).toEqual([])
        expect(refused.tournament).toBe(action.tournament)
    })
})

describe('the succession view is the three futures', () => {
    it('is the shrine, the contribution, and the offspring, each from the sim', () => {
        fc.assert(
            fc.property(stateArbitrary, keywordArbitrary, (state, keyword) => {
                const view = successionView(state, content, keyword)
                const successor = consultShrine(keyword, content)
                expect(view.origin.breed).toBe(successor.breed)
                expect(view.origin.lifespan).toBe(successor.lifespanMonths)
                expect(view.origin.base).toEqual(STAT_IDS.map((stat) => ({ id: stat, value: successor.base[stat] })))

                const asCoach = contribution(
                    { breed: state.creature.origin.breed, stats: state.creature.stats },
                    tuning,
                )
                expect(view.asCoach).toEqual(STAT_IDS.map((stat) => ({ id: stat, value: asCoach[stat] })))

                const heir = offspringStats(state.creature.stats, state.creature.origin, successor, tuning)
                expect(view.offspring).toEqual(STAT_IDS.map((stat) => ({ id: stat, value: heir[stat] })))
            }),
            { numRuns: 200 },
        )
    })
})

function declarations(path: string): string {
    return readFileSync(path, 'utf8')
        .replaceAll(/\/\*[\s\S]*?\*\//gu, '')
        .replaceAll(/\/\/.*$/gmu, '')
}

function split(source: string): string {
    return source.replaceAll(/([a-z0-9])([A-Z])/gu, '$1 $2').replaceAll('_', ' ')
}

describe('no view names a presentation concept', () => {
    const VIEWS = join('src', 'portal', 'views.ts')

    const BANNED =
        /\b(?:time|timing|frame|frames|duration|ms|seconds|position|x|y|colour|color|animation|sprite|pixel|layout|width|height)\b/iu

    it('names none of them in any identifier', () => {
        expect(BANNED.exec(split(declarations(VIEWS)))?.[0] ?? null).toBeNull()
    })

    it('would catch one smuggled in as half an identifier', () => {
        expect(BANNED.test(split(`${declarations(VIEWS)}\nconst revealDurationMs = 1;\n`))).toBe(true)
    })

    it('holds no value that names one either', () => {
        const sample = allViews(deadFarm(42, 1), 'heir')
        const values = JSON.stringify(sample).match(/"[^"]*"/gu) ?? []
        for (const value of values) {
            expect(BANNED.test(split(value))).toBe(false)
        }
    })
})
