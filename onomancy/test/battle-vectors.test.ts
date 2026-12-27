/**
 * The pinned resolver. `test/fixtures/battle-vectors.json` holds outcomes the
 * resolver produced before techniques existed; this replays every one of them
 * and asserts the same winner and the same draw count.
 *
 * Both sides know only `plain-blow` -- `power` `scale`, `accuracy` 0, `tempo`
 * `scale`, and no ward -- so this is the mechanical half of "a creature that
 * learned nothing fights exactly as it did" (techniques spec, "Innate-only
 * battles are the plain resolver"). A failure here is a change to combat,
 * not a change to a test:
 * regenerate the fixture with `tools/battle-vectors.ts` only in a commit that
 * says it moves battle resolution.
 */
import { describe, expect, it } from 'vitest'

import { resolveBattle } from '@sim/index'
import type { RngState } from '@sim/rng'
import { nextInt, seedRng } from '@sim/rng'

import vectors from './fixtures/battle-vectors.json'
import { combatant, tuning } from './helpers.ts'

const { battle, scale } = tuning

/** Draws between two states, by stepping the first until it matches. */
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

describe('the pinned battle vectors', () => {
    it('covers guard walls, pace mismatches, fatigued challengers, and stalls', () => {
        expect(vectors.vectors.length).toBeGreaterThanOrEqual(40)
        expect(vectors.vectors.some((vector) => vector.opponent.name === 'wall')).toBe(true)
        expect(vectors.vectors.some((vector) => vector.opponent.name === 'sprinter')).toBe(true)
        expect(vectors.vectors.some((vector) => vector.challenger.fatigue > 0)).toBe(true)
        expect(vectors.vectors.some((vector) => vector.draws === battle.maxActions)).toBe(true)
        expect(vectors.vectors.some((vector) => vector.draws === 0)).toBe(true)
    })

    it('replays every entry to the same winner and the same draw count', () => {
        for (const vector of vectors.vectors) {
            const rng = seedRng(vector.seed)
            const outcome = resolveBattle(
                combatant(vector.challenger.stats, { fatigue: vector.challenger.fatigue }),
                combatant(vector.opponent.stats),
                tuning,
                rng,
            )
            const label = `${vector.challenger.name} vs ${vector.opponent.name} @ ${String(vector.seed)}`
            expect(`${label}: ${outcome.winner}`).toBe(`${label}: ${vector.winner}`)
            expect(`${label}: ${String(drawsBetween(rng, outcome.rng))}`).toBe(`${label}: ${String(vector.draws)}`)
        }
    })
})
