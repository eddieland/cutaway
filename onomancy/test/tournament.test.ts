import { describe, expect, it } from 'vitest'

import type { Content, Opponent, RankId, TechniqueClass, Tournament } from '@content/schema/index'
import { STAT_IDS, TECHNIQUE_CLASSES } from '@content/schema/index'
import type { EnterTournamentAction, State, Stats } from '@sim/index'
import { EMPTY_LEDGER, isApplicable, narrateTournament, reduce, runTournament } from '@sim/index'

import { content, firstDrill, freshState, tuning, withCreature } from './helpers.ts'

function tournamentById(id: string): Tournament {
    const found = content.tournaments.find((tournament) => tournament.id === id)
    if (found === undefined) {
        throw new Error(`test fixture: content has no tournament '${id}'`)
    }
    return found
}

/** The rank E meet: month 1, free to enter, pays 40. */
const paddock = tournamentById('paddock-trials')
/** The rank D meet: month 2, costs 20, pays 100. */
const coppice = tournamentById('coppice-circuit')
/** The rank A meet: month 0, costs 200, pays 800. */
const crown = tournamentById('crown-meet')

function everyStat(value: number): Stats {
    return Object.fromEntries(STAT_IDS.map((stat) => [stat, value])) as unknown as Stats
}

/** Beats anything in content. */
const UNBEATABLE = everyStat(tuning.stats.cap)
/** Never acts, so the stall rule hands the round to the opponent. */
const HOPELESS = everyStat(0)

/** An opponent's style when the test is not about styles: the innate blow. */
const PLAIN: Pick<Opponent, 'techniques' | 'stance'> = { techniques: ['plain-blow'], stance: 'strike' }

function entrant(options: {
    readonly month: number
    readonly rank: RankId
    readonly stats: Stats
    readonly money?: number
}): State {
    const state = withCreature(freshState(1), { stats: options.stats, rank: options.rank })
    return { ...state, month: options.month, money: options.money ?? state.money }
}

function enter(tournament: Tournament, stance: TechniqueClass = 'strike'): EnterTournamentAction {
    return { type: 'enter_tournament', tournament: tournament.id, stance }
}

describe('entering a tournament', () => {
    it('is the identity outside the meet’s month', () => {
        const state = entrant({ month: 0, rank: 'E', stats: UNBEATABLE })
        expect(reduce(state, enter(paddock), content)).toBe(state)
        expect(isApplicable(state, enter(paddock), content)).toBe(false)
    })

    it('is the identity below the meet’s rank', () => {
        const state = entrant({ month: coppice.monthOfYear, rank: 'E', stats: UNBEATABLE })
        expect(reduce(state, enter(coppice), content)).toBe(state)
    })

    it('is the identity without the entry fee', () => {
        const broke = entrant({
            month: coppice.monthOfYear,
            rank: 'D',
            stats: UNBEATABLE,
            money: coppice.entryFee - 1,
        })
        expect(reduce(broke, enter(coppice), content)).toBe(broke)

        const solvent = { ...broke, money: coppice.entryFee }
        expect(reduce(solvent, enter(coppice), content)).not.toBe(solvent)
    })

    it('is the identity once the regimen slot is spent', () => {
        const state = entrant({ month: paddock.monthOfYear, rank: 'E', stats: UNBEATABLE })
        const trained = reduce(state, { type: 'train', drill: firstDrill.id, intensity: 'normal' }, content)
        expect(reduce(trained, enter(paddock), content)).toBe(trained)
    })

    it('is the identity on a tournament content does not have', () => {
        const state = entrant({ month: paddock.monthOfYear, rank: 'E', stats: UNBEATABLE })
        expect(reduce(state, { type: 'enter_tournament', tournament: 'no-such-meet', stance: 'strike' }, content)).toBe(
            state,
        )
    })

    it('comes round again every year', () => {
        const later = entrant({
            month: paddock.monthOfYear + tuning.calendar.monthsPerYear,
            rank: 'E',
            stats: UNBEATABLE,
        })
        expect(isApplicable(later, enter(paddock), content)).toBe(true)
    })
})

describe('running a tournament', () => {
    it('charges the fee and stops at the first loss', () => {
        const state = entrant({ month: coppice.monthOfYear, rank: 'D', stats: HOPELESS })
        const after = reduce(state, enter(coppice), content)

        expect(after.money).toBe(state.money - coppice.entryFee)
        expect(after.ledger.tournament).toEqual({ id: coppice.id, stance: 'strike', roundsWon: 0, won: false })
        expect(after.ledger.regimen).toBe('compete')
        expect(after.creature.rank).toBe('D')
        expect(after.creature.fatigue).toBe(tuning.battle.cost.fatigue)
        expect(after.creature.stress).toBe(tuning.battle.cost.stress)
    })

    it('charges one battle per round fought', () => {
        // Two pushovers and a wall: the bracket ends in the third round.
        const pushover = { might: 0, guard: 0, pace: 1, wit: 0, grit: 0, poise: 0 }
        const bracket: Tournament = {
            ...paddock,
            opponents: [
                { id: 'first-heat', name: 'First Heat', stats: pushover, ...PLAIN },
                { id: 'second-heat', name: 'Second Heat', stats: pushover, ...PLAIN },
                { id: 'the-wall', name: 'The Wall', stats: everyStat(tuning.stats.cap), ...PLAIN },
            ],
        }

        const state = entrant({ month: paddock.monthOfYear, rank: 'E', stats: everyStat(60) })
        const after = runTournament(state, bracket, 'strike', content)

        expect(after.ledger.tournament).toEqual({ id: bracket.id, stance: 'strike', roundsWon: 2, won: false })
        expect(after.creature.fatigue).toBe(3 * tuning.battle.cost.fatigue)
        expect(after.creature.stress).toBe(3 * tuning.battle.cost.stress)
    })

    it('clamps the meter costs at their caps', () => {
        const state = withCreature(entrant({ month: paddock.monthOfYear, rank: 'E', stats: HOPELESS }), {
            fatigue: tuning.fatigue.cap,
            stress: tuning.stress.cap,
        })
        const after = reduce(state, enter(paddock), content)

        expect(after.creature.fatigue).toBe(tuning.fatigue.cap)
        expect(after.creature.stress).toBe(tuning.stress.cap)
    })

    it('writes meters and never stats, techniques, condition, lifespan, or the month', () => {
        const state = entrant({ month: paddock.monthOfYear, rank: 'E', stats: UNBEATABLE })

        // Techniques never leave the ring: they read stats and write nothing, in
        // any stance, whether or not the creature knows one of that class.
        for (const stance of TECHNIQUE_CLASSES) {
            const after = reduce(state, enter(paddock, stance), content)
            expect(after).not.toBe(state)
            expect(after.creature.stats).toEqual(state.creature.stats)
            expect(after.creature.techniques).toEqual(state.creature.techniques)
            expect(after.creature.lifespan).toBe(state.creature.lifespan)
            expect(after.creature.fullness).toBe(state.creature.fullness)
            expect(after.creature.weight).toBe(state.creature.weight)
            expect(after.month).toBe(state.month)
            expect(after.ledger.tournament?.stance).toBe(stance)
        }
    })
})

describe('the stance', () => {
    it('is recorded in the ledger, whichever class it names', () => {
        for (const stance of TECHNIQUE_CLASSES) {
            const state = entrant({ month: coppice.monthOfYear, rank: 'D', stats: HOPELESS })
            const after = reduce(state, enter(coppice, stance), content)
            expect(after.ledger.tournament).toEqual({
                id: coppice.id,
                stance,
                roundsWon: 0,
                won: false,
            })
        }
    })

    it('decides the fight: two stances from one state may differ', () => {
        // A creature that knows a feint and a strike, in a bracket it can lose:
        // the two entries are the same state and the same seed, so any
        // difference between them is the stance and nothing else.
        const state = withCreature(entrant({ month: coppice.monthOfYear, rank: 'D', stats: everyStat(45) }), {
            techniques: ['plain-blow', 'flicker'],
        })

        const results = TECHNIQUE_CLASSES.map((stance) => {
            const after = reduce(state, enter(coppice, stance), content)
            return { stance, rounds: after.ledger.tournament?.roundsWon, rng: JSON.stringify(after.rng) }
        })

        // Every entry was fought, each in its own stance.
        for (const result of results) {
            expect(result.rounds).toBeGreaterThanOrEqual(0)
        }
        // The feint stance uses `flicker`, which is cheaper and more accurate, so
        // it does not spend the same draws the strike stance does.
        expect(results[1]?.rng).not.toBe(results[0]?.rng)
    })

    it('is admissible even for a class the creature knows nothing of', () => {
        const state = entrant({ month: paddock.monthOfYear, rank: 'E', stats: UNBEATABLE })
        // A newborn knows one strike and nothing else; entering in `ward` falls
        // through to it rather than making the action the identity.
        expect(state.creature.techniques).toEqual(['plain-blow'])
        const after = reduce(state, enter(paddock, 'ward'), content)
        expect(after).not.toBe(state)
        expect(after.ledger.tournament?.won).toBe(true)
    })

    it('lets an opponent fight in its own style', () => {
        // `stormharrow` lists a feint and fights in `feint`; every technique it
        // names in a narrated meet is one of its own.
        const meet = tournamentById('crown-meet')
        const state = entrant({
            month: meet.monthOfYear,
            rank: 'A',
            stats: everyStat(60),
            money: meet.entryFee,
        })
        const logs = narrateTournament(state, enter(meet), content)
        expect(logs.length).toBeGreaterThan(0)

        const first = meet.opponents[0]
        if (first === undefined) {
            throw new Error('test fixture: the meet has no opponents')
        }
        const named = new Set(
            (logs[0]?.events ?? [])
                .filter((event) => event.side === 'opponent' && event.beat === 'wind_up')
                .map((event) => (event.beat === 'wind_up' ? event.technique : '')),
        )
        expect(named.size).toBeGreaterThan(0)
        for (const id of named) {
            expect(first.techniques).toContain(id)
        }
    })
})

describe('narrating a meet', () => {
    it('reads the ledger: one log per battle fought, agreeing with the result', () => {
        const state = entrant({ month: paddock.monthOfYear, rank: 'E', stats: everyStat(35) })
        const action = enter(paddock)

        const logs = narrateTournament(state, action, content)
        const after = reduce(state, action, content)
        const result = after.ledger.tournament

        const fought = result?.won === true ? result.roundsWon : (result?.roundsWon ?? 0) + 1
        expect(logs).toHaveLength(fought)
        // The winners agree with the bracket: every round but a lost last one.
        const won = logs.filter((log) => log.winner === 'self').length
        expect(won).toBe(result?.roundsWon)
        expect(logs.at(-1)?.winner).toBe(result?.won === true ? 'self' : 'opponent')
    })

    it('changes nothing: narrating and reducing agree, and neither sees the other', () => {
        const state = entrant({ month: paddock.monthOfYear, rank: 'E', stats: everyStat(35) })
        const action = enter(paddock)

        const withoutNarrating = reduce(state, action, content)
        narrateTournament(state, action, content)
        const afterNarrating = reduce(state, action, content)

        expect(afterNarrating).toEqual(withoutNarrating)
    })

    it('narrates nothing for an entry the reducer would ignore', () => {
        // Wrong month, wrong rank, no money, slot already spent, unknown meet.
        const wrongMonth = entrant({ month: paddock.monthOfYear + 1, rank: 'E', stats: UNBEATABLE })
        const wrongRank = entrant({ month: coppice.monthOfYear, rank: 'E', stats: UNBEATABLE })
        const broke = entrant({ month: coppice.monthOfYear, rank: 'D', stats: UNBEATABLE, money: 0 })
        const spent = { ...wrongRank, ledger: { ...wrongRank.ledger, regimen: 'rest' as const } }

        expect(narrateTournament(wrongMonth, enter(paddock), content)).toEqual([])
        expect(narrateTournament(wrongRank, enter(coppice), content)).toEqual([])
        expect(narrateTournament(broke, enter(coppice), content)).toEqual([])
        expect(narrateTournament(spent, enter(paddock), content)).toEqual([])
        expect(
            narrateTournament(
                wrongMonth,
                { type: 'enter_tournament', tournament: 'no-such-meet', stance: 'strike' },
                content,
            ),
        ).toEqual([])
    })
})

describe('prize and promotion', () => {
    it('promotes a winner at its own rank', () => {
        const state = entrant({ month: paddock.monthOfYear, rank: 'E', stats: UNBEATABLE })
        const after = reduce(state, enter(paddock), content)

        expect(after.ledger.tournament?.won).toBe(true)
        expect(after.ledger.tournament?.roundsWon).toBe(paddock.opponents.length)
        expect(after.creature.rank).toBe('D')
        expect(after.money - state.money).toBe(paddock.prize - paddock.entryFee)
    })

    it('pays but does not promote below the creature’s rank', () => {
        const state = entrant({ month: paddock.monthOfYear, rank: 'C', stats: UNBEATABLE })
        const after = reduce(state, enter(paddock), content)

        expect(after.creature.rank).toBe('C')
        expect(after.money - state.money).toBe(paddock.prize - paddock.entryFee)
    })

    it('stops at rank A', () => {
        const state = entrant({
            month: crown.monthOfYear,
            rank: 'A',
            stats: UNBEATABLE,
            money: crown.entryFee,
        })
        const after = reduce(state, enter(crown), content)

        expect(after.creature.rank).toBe('A')
        expect(after.money - state.money).toBe(crown.prize - crown.entryFee)
    })
})

describe('the tournament result is transient', () => {
    it('clears with the rest of the ledger, leaving rank and money behind', () => {
        const state = entrant({ month: paddock.monthOfYear, rank: 'E', stats: UNBEATABLE })
        const competed = reduce(state, enter(paddock), content)
        const next = reduce(competed, { type: 'advance_month' }, content)

        expect(next.ledger).toEqual(EMPTY_LEDGER)
        expect(next.creature.rank).toBe(competed.creature.rank)
        expect(next.money).toBe(competed.money)
    })
})

describe('the shipped calendar', () => {
    it('gives every month of the year exactly one meet', () => {
        const byMonth = new Map<number, Content['tournaments'][number]>()
        for (const tournament of content.tournaments) {
            expect(byMonth.has(tournament.monthOfYear)).toBe(false)
            byMonth.set(tournament.monthOfYear, tournament)
        }
        expect(byMonth.size).toBe(tuning.calendar.monthsPerYear)
    })

    it('keeps the first month of a creature’s life out of reach', () => {
        // Invariant 4 is exact at month 0: a purse that grew before a month had
        // passed would break `money <= initial + month * boundPerMonth`.
        const opening = content.tournaments.filter((t) => t.monthOfYear === 0)
        for (const tournament of opening) {
            expect(tournament.rank).not.toBe('E')
        }
    })
})
