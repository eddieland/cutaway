import { describe, expect, it } from 'vitest'

import { dispatch, meetView, parseSave, startSession, toSave, withCalls } from '@portal/index.ts'
import type { EnterTournamentAction, TechniqueClass } from '@sim/index.ts'
import { TECHNIQUE_CLASSES, edgeOf, narrateTournament, reduce } from '@sim/index.ts'
import { seedRng } from '@sim/rng.ts'

import { content } from './helpers.ts'

/** A farm that has reached a month with an open meet, and the entry. */
function atMeet(seed: number): { session: ReturnType<typeof startSession>; entry: EnterTournamentAction } {
    let session = startSession(seed, 'thunder', content)
    for (let month = 0; month < 12; month++) {
        for (const tournament of content.tournaments) {
            const entry: EnterTournamentAction = {
                type: 'enter_tournament',
                tournament: tournament.id,
                stance: 'strike',
            }
            if (reduce(session.state, entry, content) !== session.state) {
                return { session, entry }
            }
        }
        session = dispatch(session, { type: 'advance_month' })
    }
    throw new Error('no meet in a year')
}

/** Plays a meet one corner at a time, as a client does. */
function call(
    { session, entry }: ReturnType<typeof atMeet>,
    pick: (lead: TechniqueClass) => TechniqueClass,
): EnterTournamentAction {
    const calls: TechniqueClass[][] = []
    for (;;) {
        const { battles } = meetView(session.state, withCalls(entry, calls), content)
        const open = battles.findIndex((battle) => {
            const asked = battle.beats.filter((beat) => beat.beat === 'corner').length
            return asked > (calls[battle.round]?.length ?? 0)
        })
        const battle = battles[open]
        if (battle === undefined) {
            return withCalls(entry, calls)
        }
        const mine = (calls[open] ??= [])
        const corners = battle.beats.flatMap((beat) => (beat.beat === 'corner' ? [beat.lead] : []))
        const lead = corners[mine.length]
        if (lead === undefined) {
            throw new Error('a corner without a lead')
        }
        mine.push(pick(lead))
    }
}

const beater = (lead: TechniqueClass): TechniqueClass =>
    TECHNIQUE_CLASSES.find((candidate) => edgeOf(candidate, lead) === 'ahead') ?? lead
const loser = (lead: TechniqueClass): TechniqueClass =>
    TECHNIQUE_CLASSES.find((candidate) => edgeOf(candidate, lead) === 'behind') ?? lead

describe('the corner', () => {
    it('has one class that beats each class, and one that loses to it', () => {
        for (const lead of TECHNIQUE_CLASSES) {
            expect(edgeOf(lead, lead)).toBe('even')
            expect(edgeOf(beater(lead), lead)).toBe('ahead')
            expect(edgeOf(lead, beater(lead))).toBe('behind')
        }
    })

    it('is absent from an entry without calls', () => {
        const { session, entry } = atMeet(3)
        const beats = narrateTournament(session.state, entry, content).flatMap((log) => log.events)
        expect(beats.some((beat) => beat.beat === 'corner' || beat.beat === 'answer')).toBe(false)
    })

    it('leaves what was already seen alone when one more call is made', () => {
        for (let seed = 1; seed <= 40; seed++) {
            const meet = atMeet(seed)
            const full = call(meet, beater)
            const told = meetView(meet.session.state, full, content).battles[0]?.beats ?? []
            const first = full.calls?.[0]?.slice(0, 1) ?? []
            const partial = meetView(meet.session.state, withCalls(meet.entry, [first]), content).battles[0]?.beats
            const second = (beats: typeof told): number => {
                const at = beats.findIndex((beat, index) => index > 1 && beat.beat === 'corner')
                return at === -1 ? beats.length : at + 1
            }
            expect(partial?.slice(0, second(partial))).toEqual(told.slice(0, second(told)))
        }
    })

    it('agrees with the ledger, and survives a save', () => {
        for (let seed = 1; seed <= 40; seed++) {
            const meet = atMeet(seed)
            const action = call(meet, beater)
            const next = dispatch(meet.session, action)
            const { battles } = meetView(meet.session.state, action, content)
            const won = battles.filter((battle) => battle.winner === 'self').length
            expect(next.state.ledger.tournament?.roundsWon).toBe(won)
            expect(parseSave(JSON.parse(JSON.stringify(toSave(next))))).toEqual(toSave(next))
        }
    })

    it('is worth reading: the class that beats the tell wins more rounds than the class that loses', () => {
        const meet = atMeet(1)
        const { creature } = meet.session.state
        const rounds = (pick: typeof beater): number => {
            let won = 0
            for (let seed = 1; seed <= 60; seed++) {
                for (const tournament of content.tournaments) {
                    // As good as the first opponent, so that the calls are what decides.
                    const stats = tournament.opponents[0]?.stats ?? creature.stats
                    const state = {
                        ...meet.session.state,
                        rng: seedRng(seed),
                        month: tournament.monthOfYear,
                        money: tournament.entryFee,
                        creature: { ...creature, stats, bond: 60, rank: tournament.rank },
                    }
                    const session = { ...meet.session, state }
                    const entry = { ...meet.entry, tournament: tournament.id }
                    won += dispatch(session, call({ session, entry }, pick)).state.ledger.tournament?.roundsWon ?? 0
                }
            }
            return won
        }
        expect(rounds(beater)).toBeGreaterThan(rounds(loser))
    })
})
