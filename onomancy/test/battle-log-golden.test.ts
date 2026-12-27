/**
 * The golden log: one fixed battle, told, pinned.
 *
 * The fixture's combatants are hand-fixed, so it moves only when combat moves
 * -- not when training, the shrine, or a keyword does. That makes a combat
 * change a readable diff: the beats that moved are the diff.
 *
 * A failure here is not a test to fix. Regenerate with
 * `tools/battle-log-golden.ts`, read the diff, and say in the commit message
 * that it moves the golden log (battle-event-log spec, "The golden log").
 */
import { describe, expect, it } from 'vitest'

import type { BattleEvent, Combatant, Stats, TechniqueClass } from '@sim/index'
import { narrateBattle } from '@sim/index'
import { seedRng } from '@sim/rng'

import golden from './fixtures/battle-log-golden.json'
import { content, technique, tuning } from './helpers.ts'

interface Corner {
    readonly stats: Stats
    readonly fatigue: number
    readonly techniques: readonly string[]
    readonly stance: string
}

function combatantOf(corner: Corner): Combatant {
    return {
        stats: corner.stats,
        fatigue: corner.fatigue,
        techniques: corner.techniques.map(technique),
        stance: corner.stance as TechniqueClass,
    }
}

const BEATS: readonly BattleEvent['beat'][] = ['wind_up', 'impact', 'reaction', 'fatigue']
const OUTCOMES = ['clean', 'glancing', 'blocked', 'evaded', 'staggered', 'held', 'countered']

describe('the golden log', () => {
    const told = narrateBattle(
        combatantOf(golden.challenger),
        combatantOf(golden.opponent),
        tuning,
        seedRng(golden.seed),
    )

    it('is the log the committed sim, content, and tuning produce', () => {
        expect(told.log).toEqual(golden.log)
    })

    it('was told on the tuning it was pinned against', () => {
        expect(golden.tuningVersion).toBe(content.tuning.version)
    })

    it('shows every beat and every outcome at least once', () => {
        // Asserted here as well as in the generator, so a later edit cannot
        // quietly narrow what the fixture guards.
        const beats = new Set(golden.log.events.map((event) => event.beat))
        const outcomes = new Set(golden.log.events.flatMap((event) => ('outcome' in event ? [event.outcome] : [])))
        for (const beat of BEATS) {
            expect([...beats]).toContain(beat)
        }
        for (const outcome of OUTCOMES) {
            expect([...outcomes]).toContain(outcome)
        }
    })

    it('names only techniques the fixture brought into the ring', () => {
        const known = {
            self: new Set(golden.challenger.techniques),
            opponent: new Set(golden.opponent.techniques),
        }
        for (const event of golden.log.events) {
            if (!('technique' in event)) {
                continue
            }
            expect(known[event.side as 'self' | 'opponent'].has(event.technique)).toBe(true)
        }
    })
})
