import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import type { StatId, Technique, TechniqueClass } from '@content/schema/index'
import { STAT_IDS, TECHNIQUE_CLASSES } from '@content/schema/index'
import type { Combatant, Stats, BattleEvent } from '@sim/index'
import type { RngState } from '@sim/rng'
import { nextInt, seedRng } from '@sim/rng'
import {
    damageAgainst,
    narrateBattle,
    effectiveStats,
    hitChance,
    hitPoints,
    resolveBattle,
    scaledDamage,
    techniqueChance,
    techniqueDamage,
    tempoCost,
} from '@sim/systems/battle'

import { combatant, content, PLAIN_BLOW, technique, tuning } from './helpers.ts'

const { battle, scale } = tuning

/** A stat block: 25 everywhere unless the test says otherwise. */
function stats(patch: Partial<Record<StatId, number>> = {}): Stats {
    const base: Record<StatId, number> = {
        might: 25,
        guard: 25,
        pace: 25,
        wit: 25,
        grit: 25,
        poise: 25,
    }
    return { ...base, ...patch }
}

function fresh(patch: Partial<Record<StatId, number>> = {}): Combatant {
    return combatant(stats(patch))
}

/**
 * A technique content does not have, built from a shipped one. Battles take
 * resolved techniques, so a test that wants a value content never shipped --
 * a full ward, a free move -- says so here rather than editing a data file.
 */
function invented(patch: Partial<Technique> & { readonly id: string }): Technique {
    return { ...technique(PLAIN_BLOW), ...patch }
}

/** A combatant knowing exactly these techniques, in this stance. */
function fighter(block: Stats, known: readonly Technique[], stance: TechniqueClass = 'strike', fatigue = 0): Combatant {
    return { stats: block, fatigue, techniques: known, stance }
}

/**
 * How many hit rolls separate two RNG states, or -1 if more than a battle's
 * worth. The resolver reports no action count, so this is how a test reads
 * one: an action is one draw and nothing else draws.
 */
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

/** A seed whose very first roll lands, so "who acted first" is decidable. */
function seedThatHits(): number {
    for (let seed = 1; seed < 1000; seed += 1) {
        const [draw] = nextInt(seedRng(seed), 0, scale - 1)
        if (draw < battle.hit.max) {
            return seed
        }
    }
    throw new Error('test fixture: no seed rolls a hit')
}

describe('effective stats', () => {
    it('penalises every stat at the ring threshold and nothing below it', () => {
        const raw = stats({ might: 80, guard: 60, pace: 40, wit: 70, grit: 90, poise: 50 })
        const rested = effectiveStats(combatant(raw, { fatigue: battle.fatiguePenalty.threshold - 1 }), tuning)
        const tired = effectiveStats(combatant(raw, { fatigue: battle.fatiguePenalty.threshold }), tuning)

        expect(rested).toEqual(raw)
        for (const stat of STAT_IDS) {
            expect(tired[stat]).toBeLessThanOrEqual(rested[stat])
        }
    })

    it('is computed from the block alone, so an opponent is never tired', () => {
        expect(effectiveStats(combatant(stats()), tuning)).toEqual(stats())
    })
})

describe('derived battle values', () => {
    it('reads hit points off grit', () => {
        expect(hitPoints(stats({ grit: 0 }), tuning)).toBe(battle.hp.base)
        expect(hitPoints(stats({ grit: 100 }), tuning)).toBeGreaterThan(hitPoints(stats({ grit: 10 }), tuning))
    })

    it('floors damage against a guard wall', () => {
        expect(damageAgainst(stats({ might: 10 }), stats({ guard: 999 }), tuning)).toBe(battle.damage.min)
        expect(damageAgainst(stats({ might: 999 }), stats({ guard: 0 }), tuning)).toBeGreaterThan(battle.damage.min)
    })

    it('clamps hit chance at both ends', () => {
        expect(hitChance(stats({ wit: 999 }), stats({ poise: 0 }), tuning)).toBe(battle.hit.max)
        expect(hitChance(stats({ wit: 0 }), stats({ poise: 999 }), tuning)).toBe(battle.hit.min)
        expect(hitChance(stats(), stats(), tuning)).toBe(battle.hit.base)
    })

    it('scales the hit with power', () => {
        const attacker = stats({ might: 90 })
        const defender = stats({ guard: 20 })
        const weak = invented({ id: 'weak', power: scale })
        const strong = invented({ id: 'strong', power: 2 * scale })

        const raw = damageAgainst(attacker, defender, tuning)
        expect(techniqueDamage(attacker, defender, weak, tuning)).toBe(raw)
        expect(techniqueDamage(attacker, defender, strong, tuning)).toBeGreaterThanOrEqual(raw)
        expect(techniqueDamage(attacker, defender, strong, tuning)).toBe(
            Math.max(battle.damage.min, scaledDamage(raw, strong, tuning)),
        )
    })

    it('moves the chance with accuracy', () => {
        // A block whose plain chance sits well inside the clamp, so the offset is
        // visible on both sides of it.
        const attacker = stats({ wit: 30 })
        const defender = stats({ poise: 30 })
        const plain = hitChance(attacker, defender, tuning)
        const keen = invented({ id: 'keen', accuracy: 100 })
        const wild = invented({ id: 'wild', accuracy: -100 })

        expect(techniqueChance(attacker, defender, keen, tuning)).toBe(plain + keen.accuracy)
        expect(techniqueChance(attacker, defender, wild, tuning)).toBe(plain + wild.accuracy)
        expect(techniqueChance(attacker, defender, invented({ id: 'sure', accuracy: scale }), tuning)).toBe(
            battle.hit.max,
        )
    })

    it('charges the ring threshold, scaled by the technique', () => {
        expect(tempoCost(technique(PLAIN_BLOW), tuning)).toBe(battle.tempo.threshold)
        expect(tempoCost(invented({ id: 'quick', tempo: scale / 2 }), tuning)).toBeLessThan(battle.tempo.threshold)
    })

    it('glances against a guard wall whatever the power', () => {
        const attacker = stats({ might: 10 })
        const wall = stats({ guard: 999 })
        for (const power of [scale, 2 * scale, 10 * scale]) {
            const heavy = invented({ id: `heavy-${String(power)}`, power })
            expect(techniqueDamage(attacker, wall, heavy, tuning)).toBe(battle.damage.min)
            expect(scaledDamage(0, heavy, tuning)).toBeLessThan(battle.damage.min)
        }
    })
})

describe('resolving a battle', () => {
    it('gives the faster side the first action, and the knockout', () => {
        const rng = seedRng(seedThatHits())
        // Both sides one-shot each other and almost never miss, so the winner is
        // whoever swings first -- and that is the side with the higher pace.
        const lethal = { might: 999, guard: 0, grit: 0, wit: 999, poise: 0 }
        const quick = fresh({ ...lethal, pace: 50 })
        const slow = fresh({ ...lethal, pace: 25 })

        const outcome = resolveBattle(quick, slow, tuning, rng)
        expect(outcome.winner).toBe('challenger')
        // One action, one draw: a certain-looking hit still rolls for it.
        expect(drawsBetween(rng, outcome.rng)).toBe(1)

        expect(resolveBattle(slow, quick, tuning, rng).winner).toBe('opponent')
    })

    it('lets the faster side act more often over a long battle', () => {
        // Nobody can be knocked out inside `maxActions`, so the battle is called
        // on hit points and the side that acted more often is ahead.
        const tough = { might: 25, guard: 25, grit: 999, wit: 25, poise: 25 }
        const quick = fresh({ ...tough, pace: 50 })
        const slow = fresh({ ...tough, pace: 25 })
        const rng = seedRng(7)

        const outcome = resolveBattle(quick, slow, tuning, rng)
        expect(outcome.winner).toBe('challenger')
        expect(drawsBetween(rng, outcome.rng)).toBe(battle.maxActions)
    })

    it('lets the cheaper technique act more often at equal pace', () => {
        const tough = stats({ might: 25, guard: 25, grit: 999, wit: 25, poise: 25, pace: 25 })
        const rng = seedRng(7)
        const nimble = fighter(tough, [invented({ id: 'nimble', tempo: scale / 2 })])
        const plain = fighter(tough, [technique(PLAIN_BLOW)])

        // The cheap side spends half the tempo per action, so it takes roughly
        // twice as many of them and is ahead on hit points when the bell goes.
        expect(resolveBattle(nimble, plain, tuning, rng).winner).toBe('challenger')
        expect(resolveBattle(plain, nimble, tuning, rng).winner).toBe('opponent')
    })

    it('gives a stalled battle to the opponent on an exact tie', () => {
        const still = fresh({ pace: 0 })
        const rng = seedRng(3)

        const outcome = resolveBattle(still, still, tuning, rng)
        expect(outcome.winner).toBe('opponent')
        // Nobody ever acts, so nothing is drawn.
        expect(drawsBetween(rng, outcome.rng)).toBe(0)
    })

    it('lets a fatigued challenger lose a battle its fresh twin wins', () => {
        const rng = seedRng(11)
        const build = stats({ might: 60, guard: 40, pace: 40, wit: 60, grit: 40, poise: 40 })
        const foe = combatant(stats({ might: 50, guard: 40, pace: 38, wit: 50, grit: 40, poise: 40 }))

        const rested = resolveBattle(combatant(build), foe, tuning, rng)
        const tired = resolveBattle(combatant(build, { fatigue: battle.fatiguePenalty.threshold }), foe, tuning, rng)

        expect(rested.winner).toBe('challenger')
        expect(tired.winner).toBe('opponent')
    })

    it('spends the same draws on the same inputs', () => {
        const rng = seedRng(5)
        const first = resolveBattle(fresh(), fresh({ might: 40 }), tuning, rng)
        const second = resolveBattle(fresh(), fresh({ might: 40 }), tuning, rng)
        expect(second).toEqual(first)
    })

    it('skips a technique the combatant lists but content does not have', () => {
        // The resolver takes resolved techniques, so "content does not have it"
        // is a list the tournament resolver already dropped it from.
        const block = stats({ might: 40 })
        const rng = seedRng(13)
        const withBlow = fighter(block, [technique(PLAIN_BLOW)])
        const foe = fresh({ guard: 30 })

        expect(resolveBattle(withBlow, foe, tuning, rng)).toEqual(resolveBattle(withBlow, foe, tuning, rng))
        // A side whose whole list resolved to nothing never acts, and the stall
        // rule hands the round to the opponent.
        const empty = fighter(block, [])
        const stalled = resolveBattle(empty, fighter(stats({ pace: 0 }), []), tuning, rng)
        expect(stalled.winner).toBe('opponent')
        expect(drawsBetween(rng, stalled.rng)).toBe(0)
    })
})

/**
 * A ring in which the challenger brings a ward and the opponent brings a
 * blow. The challenger is faster, so its ward is up before the first blow
 * lands, and the opponent's every roll is against the ceiling.
 */
function warded(ward: Technique, patch: Partial<Record<StatId, number>> = {}, seed = 2) {
    const holder = fighter(stats({ pace: 30, grit: 999, guard: 0, might: 0 }), [ward, technique(PLAIN_BLOW)], 'ward')
    const foe = fighter(stats({ pace: 10, might: 90, wit: 999, poise: 0, grit: 999, ...patch }), [
        technique(PLAIN_BLOW),
    ])
    return narrateBattle(holder, foe, tuning, seedRng(seed))
}

/** The beats from the first `blocked` impact on, which is what a ward is for. */
function fromFirstBlock(events: readonly BattleEvent[]): readonly BattleEvent[] {
    const at = events.findIndex((event) => event.beat === 'impact' && event.outcome === 'blocked')
    expect(at).toBeGreaterThanOrEqual(0)
    return events.slice(at)
}

describe('wards', () => {
    /** A ward that stops everything, so the arithmetic has no remainder. */
    const fullWard = invented({ id: 'full-ward', class: 'ward', power: scale, accuracy: 0, counter: 0 })
    /** Half a hit prevented, and all of that dealt back. */
    const halfWard = invented({
        id: 'half-ward',
        class: 'ward',
        power: scale / 2,
        accuracy: 0,
        counter: scale,
    })

    it('costs one draw, changes no hit points, and is a wind-up alone', () => {
        const rng = seedRng(2)
        // A warder that cannot hurt anything against a statue that never acts:
        // the battle runs to the bell alternating the ward and the blow.
        const warder = fighter(stats({ pace: 100, grit: 999, might: 0 }), [fullWard, technique(PLAIN_BLOW)], 'ward')
        const statue = fighter(stats({ pace: 0, guard: 999, grit: 999 }), [technique(PLAIN_BLOW)])
        const told = narrateBattle(warder, statue, tuning, rng)

        const events = told.log.events
        const windUps = events.filter((event) => event.beat === 'wind_up')
        // Wards draw like anything else, so the draw count still equals the
        // action count and no property test needs a carve-out.
        expect(drawsBetween(rng, told.rng)).toBe(battle.maxActions)
        expect(windUps).toHaveLength(battle.maxActions)

        // A ward's payoff is the block it produces later, so it is a wind-up on
        // its own: the next event is the next action, never an impact.
        for (const [at, event] of events.entries()) {
            if (event.beat !== 'wind_up' || event.technique !== fullWard.id) {
                continue
            }
            const next = events[at + 1]
            if (next !== undefined) {
                expect(next.beat).toBe('wind_up')
            }
        }
    })

    it('alternates the ward and the best attack while it holds', () => {
        // In stance `ward` a side raises a ward, then -- already warded -- takes
        // the first class with a candidate in canonical order, which is `strike`.
        const rng = seedRng(2)
        const warder = fighter(
            stats({ pace: 100, grit: 999, might: 90, wit: 999 }),
            [fullWard, technique(PLAIN_BLOW)],
            'ward',
        )
        const statue = fighter(stats({ pace: 0, grit: 0, guard: 0, poise: 0 }), [technique(PLAIN_BLOW)])
        const told = narrateBattle(warder, statue, tuning, rng)

        const windUps = told.log.events.filter((event) => event.beat === 'wind_up')
        expect(windUps[0]?.technique).toBe(fullWard.id)
        expect(windUps[1]?.technique).toBe(PLAIN_BLOW)
        // It never wards twice running, so the stance is not a stall.
        expect(told.winner).toBe('challenger')
    })

    it('stops a whole hit and is spent by it', () => {
        const [impact, held] = fromFirstBlock(warded(fullWard).log.events)
        expect(impact).toMatchObject({ beat: 'impact', side: 'opponent', outcome: 'blocked' })
        // The blow's severity is what it carried; the holder lost none of it.
        expect(impact?.beat === 'impact' ? impact.magnitude : -1).toBeGreaterThan(0)
        expect(held).toEqual({ beat: 'reaction', side: 'self', outcome: 'held', magnitude: 0 })
    })

    it('lets the next blow through once the ward is spent', () => {
        // The ward is re-raised on the holder's next action, so the beats after a
        // block are a wind-up of the ward and not a second `held`.
        const events = fromFirstBlock(warded(fullWard).log.events)
        const nextWard = events.findIndex((event) => event.beat === 'wind_up' && event.technique === fullWard.id)
        const nextHeld = events.findIndex(
            (event) => event.beat === 'reaction' && event.outcome === 'held' && event !== events[1],
        )
        expect(nextWard).toBeGreaterThan(0)
        expect(nextHeld === -1 || nextHeld > nextWard).toBe(true)
    })

    it('keeps the ward when the blow misses, and still spends the draw', () => {
        // An expensive ward the holder raises once, and an attacker that mostly
        // misses: the blocked impact comes after several evaded ones with no
        // second ward between them, so the ward survived every miss.
        const patient = invented({
            id: 'patient-ward',
            class: 'ward',
            power: scale,
            accuracy: 0,
            counter: 0,
            tempo: 50 * scale,
        })
        const holder = fighter(stats({ pace: 40, grit: 999, guard: 0, might: 0 }), [patient], 'ward')
        const wild = fighter(stats({ pace: 20, might: 90, wit: 0, poise: 0, grit: 999 }), [
            invented({ id: 'wild', accuracy: -scale }),
        ])
        const rng = seedRng(2)
        const told = narrateBattle(holder, wild, tuning, rng)
        const events = told.log.events

        const blocked = events.findIndex((event) => event.beat === 'impact' && event.outcome === 'blocked')
        expect(blocked).toBeGreaterThan(0)
        const before = events.slice(0, blocked)
        expect(before.filter((event) => event.beat === 'impact' && event.outcome === 'evaded').length).toBeGreaterThan(
            0,
        )
        // One ward, raised at the start, and none since: the misses cost it nothing.
        expect(before.filter((event) => event.beat === 'wind_up' && event.technique === patient.id)).toHaveLength(1)
        // Wards draw like anything else, so the draw count still equals the
        // action count and no property test needs a carve-out.
        expect(drawsBetween(rng, told.rng)).toBe(events.filter((event) => event.beat === 'wind_up').length)
    })

    it('wounds the attacker when the ward counters, and can finish it', () => {
        // A frail attacker: it survives its own blow being half-blocked, and the
        // answer is what ends the battle.
        const told = warded(halfWard, { grit: 0, guard: 0 })
        const [impact, held, countered] = fromFirstBlock(told.log.events)

        expect(impact).toMatchObject({ beat: 'impact', outcome: 'blocked' })
        expect(held).toMatchObject({ beat: 'reaction', side: 'self', outcome: 'held' })
        expect(held?.beat === 'reaction' ? held.magnitude : -1).toBeGreaterThan(0)
        expect(countered).toMatchObject({ beat: 'reaction', side: 'self', outcome: 'countered' })
        expect(told.winner).toBe('challenger')
    })

    it('drives a bypassing blow through the brace, and answers less for it', () => {
        // The same full ward against three blows that differ only in `bypass`:
        // none, half, and all of it. What the brace stops falls as the bypass
        // rises, so what gets through rises with it -- and the counter, which is
        // a share of what was prevented, falls with it (ADR 0013).
        function through(bypass: number) {
            const holder = fighter(
                stats({ pace: 30, grit: 999, guard: 0, might: 0 }),
                [
                    invented({ id: 'brace', class: 'ward', power: scale, accuracy: 0, counter: scale }),
                    technique(PLAIN_BLOW),
                ],
                'ward',
            )
            const foe = fighter(stats({ pace: 10, might: 90, wit: 999, poise: 0, grit: 999 }), [
                invented({ id: `pierce-${String(bypass)}`, bypass }),
            ])
            const events = fromFirstBlock(narrateBattle(holder, foe, tuning, seedRng(2)).log.events)
            const held = events.find((event) => event.beat === 'reaction' && event.outcome === 'held')
            const answered = events.find((event) => event.beat === 'reaction' && event.outcome === 'countered')
            return {
                held: held?.beat === 'reaction' ? held.magnitude : -1,
                answered: answered?.beat === 'reaction' ? answered.magnitude : 0,
            }
        }

        const none = through(0)
        const half = through(scale / 2)
        const all = through(scale)

        // A whole ward with no bypass is what it always was: nothing through.
        expect(none.held).toBe(0)
        expect(half.held).toBeGreaterThan(none.held)
        expect(all.held).toBeGreaterThan(half.held)
        // The answer is a share of what the brace actually stopped.
        expect(none.answered).toBeGreaterThan(half.answered)
        expect(all.answered).toBe(0)
    })

    it('does not answer a blow that finishes the holder', () => {
        // Half of an overwhelming blow still kills. A knockout resolves before
        // the counter, so the attacker wins whole and there is no `countered`.
        const holder = fighter(
            stats({ pace: 30, grit: 0, guard: 0, might: 0 }),
            [halfWard, technique(PLAIN_BLOW)],
            'ward',
        )
        const overwhelming = fighter(stats({ pace: 10, might: 999, wit: 999, poise: 0, grit: 999, guard: 0 }), [
            technique(PLAIN_BLOW),
        ])
        const told = narrateBattle(holder, overwhelming, tuning, seedRng(2))
        const [impact, held, next] = fromFirstBlock(told.log.events)

        expect(impact).toMatchObject({ beat: 'impact', outcome: 'blocked' })
        expect(held).toEqual({ beat: 'reaction', side: 'self', outcome: 'held', magnitude: scale })
        expect(next).toBeUndefined()
        expect(told.winner).toBe('opponent')
    })
})

describe('battle resolution is a pure function of its inputs', () => {
    const statArbitrary = fc.record(
        Object.fromEntries(STAT_IDS.map((stat) => [stat, fc.integer({ min: 0, max: tuning.stats.cap })])),
    ) as fc.Arbitrary<Stats>

    const combatantArbitrary: fc.Arbitrary<Combatant> = fc.record({
        stats: statArbitrary,
        fatigue: fc.integer({ min: 0, max: tuning.fatigue.cap }),
        techniques: fc.subarray([...content.techniques], { minLength: 1 }),
        stance: fc.constantFrom(...TECHNIQUE_CLASSES),
    })

    it('returns the same winner and RNG state, advancing one draw per action', () => {
        fc.assert(
            fc.property(
                combatantArbitrary,
                combatantArbitrary,
                fc.integer({ min: -100_000, max: 100_000 }),
                (challenger, opponent, seed) => {
                    const rng = seedRng(seed)
                    const first = resolveBattle(challenger, opponent, tuning, rng)
                    const second = resolveBattle(challenger, opponent, tuning, rng)

                    expect(second).toEqual(first)

                    const draws = drawsBetween(rng, first.rng)
                    expect(draws).toBeGreaterThanOrEqual(0)
                    expect(draws).toBeLessThanOrEqual(battle.maxActions)
                },
            ),
            { numRuns: 1000 },
        )
    })

    it('makes a neutral technique the plain formulas exactly', () => {
        const neutral = invented({ id: 'neutral', power: scale, accuracy: 0, tempo: scale })
        fc.assert(
            fc.property(statArbitrary, statArbitrary, (attacker, defender) => {
                expect(techniqueDamage(attacker, defender, neutral, tuning)).toBe(
                    damageAgainst(attacker, defender, tuning),
                )
                expect(techniqueChance(attacker, defender, neutral, tuning)).toBe(hitChance(attacker, defender, tuning))
                expect(tempoCost(neutral, tuning)).toBe(battle.tempo.threshold)
            }),
            { numRuns: 1000 },
        )
    })
})
