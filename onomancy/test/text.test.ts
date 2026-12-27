import * as fc from 'fast-check'
/**
 * The text renderer is complete and deterministic.
 *
 * Complete because it is a walk of the views rather than a template of them:
 * the test collects every leaf of every view and looks for that leaf's own
 * line, so a field added to a view that the renderer does not print is a red
 * test rather than a fact nobody notices is missing.
 *
 * Deterministic because two deeply equal states must render byte for byte the
 * same. That is what makes a scene golden worth committing.
 */
import { describe, expect, it } from 'vitest'

import { allMoves, factLine, facts, leaves, renderMeet, renderText } from '@portal/index.ts'
import type { EnterTournamentAction, State } from '@sim/index'
import { narrateTournament, replay } from '@sim/index'

import { actionSequenceArbitrary, keywordArbitrary, seedArbitrary } from './arbitraries.ts'
import { content, deadFarm, freshState, withFarm } from './helpers.ts'

const stateArbitrary: fc.Arbitrary<State> = fc
    .tuple(seedArbitrary, keywordArbitrary, actionSequenceArbitrary(content))
    .map(([seed, keyword, actions]) => replay(seed, keyword, actions, content))

/** A handful of states that are not each other: fresh, played, dead, inherited. */
const STATES: readonly State[] = [
    freshState(),
    replay(
        42,
        'reference',
        [
            { type: 'train', drill: content.drills[0]?.id ?? '', intensity: 'hard' },
            { type: 'feed', food: content.foods[0]?.id ?? '' },
            { type: 'advance_month' },
        ],
        content,
    ),
    deadFarm(42),
    deadFarm(42, 1),
    deadFarm(7, 2, 'offspring'),
]

describe('every fact is on the page', () => {
    it('prints a line for every leaf of every view', () => {
        for (const state of STATES) {
            const page = renderText(state, content)
            for (const fact of facts(state, content)) {
                expect({ path: fact.path, on: page.includes(factLine(fact)) }).toEqual({
                    path: fact.path,
                    on: true,
                })
            }
        }
    })

    it('prints every move with its verdict, and its reason when it refuses', () => {
        for (const state of STATES) {
            const page = renderText(state, content)
            for (const move of allMoves(state, content)) {
                const fields = leaves(move.action)
                    .filter((fact) => fact.path !== 'type')
                    .map((fact) => `${fact.path}=${String(fact.value)}`)
                    .join(' ')
                const verdict = move.applicability.ok ? 'ok' : `refused ${move.applicability.reason}`
                const line = `  ${[move.action.type, fields].filter((part) => part !== '').join(' ')}  ${verdict}`
                expect({ line, on: page.includes(line) }).toEqual({ line, on: true })
            }
        }
    })

    it('holds over any state a log reaches', () => {
        fc.assert(
            fc.property(stateArbitrary, (state) => {
                const page = renderText(state, content)
                for (const fact of facts(state, content)) {
                    expect(page).toContain(factLine(fact))
                }
            }),
            { numRuns: 60 },
        )
    })

    it('goes red when a view gains a field the renderer does not print', () => {
        // The check that the check works. `facts` is what the completeness test
        // looks for; a leaf not in the render is exactly what it would catch.
        const page = renderText(freshState(), content)
        const invented = leaves({ heartbeat: 3 }, 'month')
        expect(invented).toEqual([{ path: 'month.heartbeat', value: 3 }])
        expect(page).not.toContain('  month.heartbeat  3')
    })
})

describe('same state, same page', () => {
    it('is byte-identical on two deeply equal states', () => {
        fc.assert(
            fc.property(stateArbitrary, (state) => {
                const copy = JSON.parse(JSON.stringify(state)) as State
                expect(renderText(copy, content)).toBe(renderText(state, content))
            }),
            { numRuns: 100 },
        )
    })

    it('is byte-identical rendered twice in one process', () => {
        for (const state of STATES) {
            expect(renderText(state, content)).toBe(renderText(state, content))
        }
    })

    it('differs when the state does', () => {
        const pages = new Set(STATES.map((state) => renderText(state, content)))
        expect(pages.size).toBe(STATES.length)
    })

    it('ends in a newline and prints no line but a section and its facts', () => {
        const page = renderText(freshState(), content)
        expect(page.endsWith('\n')).toBe(true)
        for (const line of page.split('\n').slice(0, -1)) {
            // A section header, or an indented fact. Nothing else.
            expect(/^(?:\S.*|\s{2}\S.*)$/u.test(line)).toBe(true)
        }
    })
})

describe('the meet, told', () => {
    const meet = content.tournaments.find((candidate) => candidate.rank === 'E')
    if (meet === undefined) {
        throw new Error('test fixture: content has no rank E meet')
    }
    const action: EnterTournamentAction = { type: 'enter_tournament', tournament: meet.id, stance: 'strike' }
    const state = withFarm({ ...freshState(42), month: meet.monthOfYear }, { money: 500 })

    it('prints every beat of every battle, in order', () => {
        const page = renderMeet(state, action, content)
        const logs = narrateTournament(state, action, content)
        expect(logs.length).toBeGreaterThan(0)

        let cursor = 0
        for (const [round, log] of logs.entries()) {
            for (const [index, event] of log.events.entries()) {
                const line = `  meet.battles.${String(round)}.beats.${String(index)}.beat  ${JSON.stringify(event.beat)}`
                const at = page.indexOf(line, cursor)
                expect({ line, found: at !== -1 }).toEqual({ line, found: true })
                cursor = at
            }
        }
    })

    it('is byte-identical twice, and empty of battles when the sim would refuse', () => {
        expect(renderMeet(state, action, content)).toBe(renderMeet(state, action, content))
        const wrong = { ...state, month: state.month + 1 }
        const page = renderMeet(wrong, action, content)
        expect(page).not.toContain('meet.battles.0')
        expect(page).toContain(`  meet.tournament  ${JSON.stringify(meet.id)}`)
    })
})
