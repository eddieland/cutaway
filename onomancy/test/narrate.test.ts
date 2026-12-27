import * as fc from 'fast-check'
/**
 * The renderer contract, as properties.
 *
 * A log is derived from the same loop that resolves the battle, so the two
 * cannot disagree -- and this asserts it anyway, over random combatants. The
 * other three properties are the contract itself: the field set is closed,
 * the beats follow a grammar, and every technique a beat names was in the
 * acting side's list (ADR 0011).
 */
import { describe, expect, it } from 'vitest'

import type { StatId } from '@content/schema/index'
import { STAT_IDS, TECHNIQUE_CLASSES } from '@content/schema/index'
import type { BattleEvent, Combatant, Stats } from '@sim/index'
import { narrateBattle, resolveBattle } from '@sim/index'
import type { RngState } from '@sim/rng'
import { nextInt, seedRng } from '@sim/rng'

import { content, tuning } from './helpers.ts'

const { battle, scale } = tuning

const statArbitrary = fc.record(
    Object.fromEntries(STAT_IDS.map((stat) => [stat, fc.integer({ min: 0, max: tuning.stats.cap })])),
) as fc.Arbitrary<Stats>

const combatantArbitrary: fc.Arbitrary<Combatant> = fc.record({
    stats: statArbitrary,
    fatigue: fc.integer({ min: 0, max: tuning.fatigue.cap }),
    techniques: fc.subarray([...content.techniques], { minLength: 1 }),
    stance: fc.constantFrom(...TECHNIQUE_CLASSES),
})

const seedArbitrary = fc.integer({ min: -100_000, max: 100_000 })

/** Draws between two states. A battle takes at most `maxActions` of them. */
function drawsBetween(start: RngState, end: RngState): number {
    let state = start
    for (let draws = 0; draws <= battle.maxActions; draws += 1) {
        if (JSON.stringify(state) === JSON.stringify(end)) {
            return draws
        }
        state = nextInt(state, 0, scale - 1)[1]
    }
    return -1
}

/** The keys each beat is allowed, and nothing else. */
const ALLOWED: Readonly<Record<BattleEvent['beat'], readonly string[]>> = {
    wind_up: ['beat', 'side', 'technique'],
    impact: ['beat', 'side', 'technique', 'outcome', 'magnitude'],
    reaction: ['beat', 'side', 'outcome', 'magnitude'],
    fatigue: ['beat', 'side', 'magnitude'],
    corner: ['beat', 'side', 'lead'],
    answer: ['beat', 'side', 'lead', 'heeded', 'edge'],
}

const IMPACT_OUTCOMES = ['clean', 'glancing', 'blocked', 'evaded']
const REACTION_OUTCOMES = ['staggered', 'held', 'countered']

describe('narration and resolution are one loop', () => {
    it('agrees on the winner and on the RNG state', () => {
        fc.assert(
            fc.property(combatantArbitrary, combatantArbitrary, seedArbitrary, (challenger, opponent, seed) => {
                const rng = seedRng(seed)
                const resolved = resolveBattle(challenger, opponent, tuning, rng)
                const told = narrateBattle(challenger, opponent, tuning, rng)

                expect(told.winner).toBe(resolved.winner)
                expect(told.rng).toEqual(resolved.rng)
                expect(told.log.winner).toBe(resolved.winner === 'challenger' ? 'self' : 'opponent')
            }),
            { numRuns: 1000 },
        )
    })
})

describe('the log carries nothing but semantic beats', () => {
    it('closes the field set, the sides, the outcomes, and the magnitudes', () => {
        fc.assert(
            fc.property(combatantArbitrary, combatantArbitrary, seedArbitrary, (challenger, opponent, seed) => {
                const { log } = narrateBattle(challenger, opponent, tuning, seedRng(seed))
                expect(log.version).toBe(1)
                expect(['self', 'opponent']).toContain(log.winner)

                for (const event of log.events) {
                    expect(Object.keys(event).toSorted()).toEqual([...ALLOWED[event.beat]].toSorted())
                    expect(['self', 'opponent']).toContain(event.side)
                    if (event.beat === 'impact') {
                        expect(IMPACT_OUTCOMES).toContain(event.outcome)
                    }
                    if (event.beat === 'reaction') {
                        expect(REACTION_OUTCOMES).toContain(event.outcome)
                    }
                    if ('magnitude' in event) {
                        expect(Number.isSafeInteger(event.magnitude)).toBe(true)
                        expect(event.magnitude).toBeGreaterThanOrEqual(0)
                        expect(event.magnitude).toBeLessThanOrEqual(scale)
                    }
                }
            }),
            { numRuns: 1000 },
        )
    })

    it('names only techniques the acting side knows', () => {
        fc.assert(
            fc.property(combatantArbitrary, combatantArbitrary, seedArbitrary, (challenger, opponent, seed) => {
                const { log } = narrateBattle(challenger, opponent, tuning, seedRng(seed))
                const known = {
                    self: new Set(challenger.techniques.map((technique) => technique.id)),
                    opponent: new Set(opponent.techniques.map((technique) => technique.id)),
                }
                for (const event of log.events) {
                    if (event.beat !== 'wind_up' && event.beat !== 'impact') {
                        continue
                    }
                    expect(known[event.side].has(event.technique)).toBe(true)
                }
            }),
            { numRuns: 1000 },
        )
    })
})

/**
 * `fatigue* (wind_up (impact reaction{0,2})?)*`, walked. Returns the number
 * of `wind_up` beats, which must equal the draws the battle consumed.
 */
function walk(events: readonly BattleEvent[]): number {
    let at = 0
    while (events[at]?.beat === 'fatigue') {
        at += 1
    }

    let windUps = 0
    while (at < events.length) {
        const windUp = events[at]
        expect(windUp?.beat).toBe('wind_up')
        windUps += 1
        at += 1

        const impact = events[at]
        if (impact === undefined || impact.beat === 'wind_up') {
            continue
        }
        expect(impact.beat).toBe('impact')
        at += 1
        if (impact.beat !== 'impact') {
            continue
        }

        const reactions: BattleEvent[] = []
        while (events[at]?.beat === 'reaction') {
            const reaction = events[at]
            if (reaction !== undefined) {
                reactions.push(reaction)
            }
            at += 1
        }
        expect(reactions.length).toBeLessThanOrEqual(2)

        const outcomes = reactions.map((event) => (event.beat === 'reaction' ? event.outcome : ''))
        if (impact.outcome === 'evaded') {
            expect(outcomes).toEqual([])
        }
        if (impact.outcome === 'clean' || impact.outcome === 'glancing') {
            expect(outcomes).toEqual(['staggered'])
            // A clean hit's reaction repeats its impact.
            const staggered = reactions[0]
            expect(staggered?.beat === 'reaction' ? staggered.magnitude : -1).toBe(impact.magnitude)
        }
        if (impact.outcome === 'blocked') {
            expect(outcomes[0]).toBe('held')
            if (outcomes.length === 2) {
                expect(outcomes[1]).toBe('countered')
            }
        }
        // Every reaction is the defender's, and the impact is the attacker's.
        for (const reaction of reactions) {
            expect(reaction.side).not.toBe(impact.side)
        }
    }
    return windUps
}

describe('the beats follow a grammar', () => {
    it('holds over arbitrary battles, with one wind-up per draw', () => {
        fc.assert(
            fc.property(combatantArbitrary, combatantArbitrary, seedArbitrary, (challenger, opponent, seed) => {
                const rng = seedRng(seed)
                const told = narrateBattle(challenger, opponent, tuning, rng)
                expect(walk(told.log.events)).toBe(drawsBetween(rng, told.rng))
            }),
            { numRuns: 1000 },
        )
    })

    it('puts a fatigue beat before any wind-up, self first, at the penalty', () => {
        const worn = scale - battle.fatiguePenalty.multiplier
        const tired = (stats: Stats): Combatant => ({
            stats,
            fatigue: battle.fatiguePenalty.threshold,
            techniques: content.techniques.filter((technique) => technique.id === 'plain-blow'),
            stance: 'strike',
        })
        const block = Object.fromEntries(STAT_IDS.map((stat) => [stat, 25])) as Record<StatId, number>
        const { log } = narrateBattle(tired(block), tired(block), tuning, seedRng(1))

        expect(log.events.slice(0, 2)).toEqual([
            { beat: 'fatigue', side: 'self', magnitude: worn },
            { beat: 'fatigue', side: 'opponent', magnitude: worn },
        ])
        expect(log.events.slice(2).some((event) => event.beat === 'fatigue')).toBe(false)
    })

    it('emits no fatigue beat for a side below the ring threshold', () => {
        const block = Object.fromEntries(STAT_IDS.map((stat) => [stat, 25])) as Record<StatId, number>
        const rested: Combatant = {
            stats: block,
            fatigue: battle.fatiguePenalty.threshold - 1,
            techniques: content.techniques.filter((technique) => technique.id === 'plain-blow'),
            stance: 'strike',
        }
        const { log } = narrateBattle(rested, rested, tuning, seedRng(1))
        expect(log.events.some((event) => event.beat === 'fatigue')).toBe(false)
    })
})
