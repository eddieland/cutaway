/**
 * The renderer contract, enforced on the source rather than on a value.
 *
 * The log now has an emitter, so the old "nothing references these types"
 * rule is gone. What replaces it is narrower and stricter: the two narrators
 * are the only things that produce a log, no field of `State` holds one, and
 * no module that emits an event names a presentation concept (ADR 0011).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import type { BattleEvent, BattleLog } from '@sim/index'

const SYSTEMS = join('src', 'sim', 'systems')
const BATTLE = join(SYSTEMS, 'battle.ts')
const TECHNIQUES = join(SYSTEMS, 'techniques.ts')
const TOURNAMENT = join(SYSTEMS, 'tournament.ts')
const STATE = join('src', 'sim', 'state.ts')
const BARREL = join('src', 'sim', 'index.ts')

/** Every module that emits an event or resolves what a beat names. */
const EMITTERS = [BATTLE, TECHNIQUES, TOURNAMENT]

/** The file with its prose removed, so a doc comment cannot pass or fail a check. */
function declarations(path: string): string {
    return readFileSync(path, 'utf8')
        .replaceAll(/\/\*[\s\S]*?\*\//gu, '')
        .replaceAll(/\/\/.*$/gmu, '')
}

/**
 * `camelCase` and `snake_case` broken into words, so the ban catches a field
 * named `durationMs` and not only one named `duration`. A presentation
 * concept smuggled in as half an identifier is still smuggled in.
 */
function split(source: string): string {
    return source.replaceAll(/([a-z0-9])([A-Z])/gu, '$1 $2').replaceAll('_', ' ')
}

/** A module's identifiers, prose stripped and compound names broken up. */
function words(path: string): string {
    return split(declarations(path))
}

/** What may not name anything in a module that emits a beat. */
const BANNED = /\b(?:time|timing|frame|frames|duration|ms|seconds|position|x|y|colour|color|animation|sprite|pixel)\b/iu

describe('the battle event log', () => {
    it('is declared beside its only emitter', () => {
        const source = declarations(BATTLE)
        expect(source).toMatch(/export type BattleEvent/u)
        expect(source).toMatch(/export interface BattleLog/u)
        expect(source).toMatch(/export function narrateBattle/u)
    })

    it('has exactly two producers, both narrators', () => {
        const producers = [
            ...declarations(BATTLE).matchAll(/export function (narrate\w+)/gu),
            ...declarations(TOURNAMENT).matchAll(/export function (narrate\w+)/gu),
        ].map((match) => match[1])
        expect(producers).toEqual(['narrateBattle', 'narrateTournament'])

        const barrel = declarations(BARREL)
        // Each narrator is exported beside the resolver it cannot disagree with.
        // The tournament line also carries `calendar`, which is a query and not a
        // producer; the match is on the two names, not on the whole line.
        expect(barrel).toMatch(/export \{[^}]*\bnarrateBattle\b[^}]*\bresolveBattle\b[^}]*\}/u)
        expect(barrel).toMatch(/export \{[^}]*\bnarrateTournament\b[^}]*\brunTournament\b[^}]*\}/u)
        expect(barrel).toMatch(/export type \{[\s\S]*\bBattleEvent\b[\s\S]*\bBattleLog\b[\s\S]*\}/u)
    })

    it('is never a field of the state', () => {
        const source = declarations(STATE)
        expect(source).not.toMatch(/\bBattleEvent\b|\bBattleLog\b/u)
        // The ledger records what was fought, not how it went beat by beat.
        expect(source).not.toMatch(/\b(?:log|logs|events|rounds)\b\s*:/u)
    })

    it('names no presentation concept in any emitter', () => {
        for (const path of EMITTERS) {
            expect({ path, matched: BANNED.exec(words(path))?.[0] ?? null }).toEqual({ path, matched: null })
        }
    })

    it('would catch a presentation concept smuggled into an emitter', () => {
        // The ban is on identifiers, not on prose: a comment that says "duration"
        // passes and a field called `durationMs` does not. This is the check that
        // the stripping does not defeat the check.
        for (const path of EMITTERS) {
            expect(BANNED.test(split(`${declarations(path)}\nconst durationMs = 1;\n`))).toBe(true)
        }
    })

    it('covers exactly the six beats, and a log knows who won', () => {
        const beats: BattleEvent['beat'][] = ['wind_up', 'impact', 'reaction', 'fatigue', 'corner', 'answer']
        expect(new Set(beats).size).toBe(6)

        // Compiles iff the union has the shape the spec fixes.
        const log: BattleLog = {
            version: 1,
            winner: 'self',
            events: [
                { beat: 'wind_up', side: 'self', technique: 'placeholder' },
                { beat: 'impact', side: 'self', technique: 'placeholder', outcome: 'clean', magnitude: 3 },
                { beat: 'reaction', side: 'opponent', outcome: 'staggered', magnitude: 2 },
                { beat: 'fatigue', side: 'opponent', magnitude: 1 },
                { beat: 'corner', side: 'opponent', lead: 'ward' },
                { beat: 'answer', side: 'self', lead: 'feint', heeded: true, edge: 'ahead' },
            ],
        }
        expect(log.events.map((event) => event.beat)).toEqual(beats)
        expect(log.winner).toBe('self')
    })
})
