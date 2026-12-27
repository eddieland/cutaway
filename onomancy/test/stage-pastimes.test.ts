import { describe, expect, it } from 'vitest'

import { Rng } from '@stage/core/rng.ts'
import { newPose } from '@stage/creature/pose.ts'
import { Touch } from '@stage/creature/touch.ts'
import type { Temperament } from '@stage/looks/looks.ts'

import type { HabitFacts, HabitId } from '../src/ranch/habits.ts'
import { HABITS, chooseHabit, wish } from '../src/ranch/habits.ts'
import type { PokeFacts } from '../src/ranch/hands.ts'
import { PokeCount, answerPoke, prideOf } from '../src/ranch/hands.ts'
import { PRINT, bytesOf, cropOf } from '../src/ranch/snapshot.ts'
import { Pocket, leftOf, thanksOf } from '../src/ranch/treat.ts'

const EVEN: Temperament = { bold: 0, warm: 0, busy: 0, stubborn: 0 }
const CALM = { joy: 0.2, fear: 0, anger: 0, tired: 0.2 }

const poke = (count: number, temper: Partial<Temperament> = {}, more: Partial<PokeFacts> = {}): string =>
    answerPoke({ count, condition: 'awake', temper: { ...EVEN, ...temper }, feeling: CALM, liking: 0, ...more })

const stroke = (touch: Touch, seconds: number): number => {
    const pose = newPose()
    let purrs = 0
    for (let t = 0; t < seconds; t += 1 / 60) {
        purrs += touch.update(1 / 60, pose, false) ? 1 : 0
    }
    return purrs
}

const facts = (temper: Partial<Temperament>, more: Partial<HabitFacts> = {}): HabitFacts => ({
    temper: { ...EVEN, ...temper },
    tired: 0.2,
    flutter: true,
    leaves: 0.3,
    isHero: true,
    ...more,
})

const tally = (of: HabitFacts): Record<HabitId, number> => {
    const rng = new Rng('habits')
    const seen = Object.fromEntries(HABITS.map((habit) => [habit, 0])) as Record<HabitId, number>
    for (let i = 0; i < 2000; i++) {
        seen[chooseHabit(rng, of, null)]++
    }
    return seen
}

describe('a poke', () => {
    it('gets a look first, whoever it is', () => {
        for (const bold of [-1, 0, 1]) {
            for (const stubborn of [-1, 0, 1]) {
                expect(poke(1, { bold, stubborn })).toBe('look')
            }
        }
    })

    it('is answered by temper after that', () => {
        expect(poke(2, { busy: 0.8, warm: 0.4 })).toBe('giggle')
        expect(poke(2, { bold: -0.8 })).toBe('away')
        expect(poke(2)).toBe('miffed')
        expect(poke(3, { stubborn: 0.8 })).toBe('sit')
        expect(poke(2, {}, { liking: 0.6 })).toBe('nuzzle')
    })

    it('is answered by mood too', () => {
        expect(poke(1, {}, { feeling: { ...CALM, fear: 0.9 } })).toBe('startle')
        expect(poke(1, {}, { feeling: { ...CALM, anger: 0.9 } })).toBe('miffed')
        expect(poke(3, {}, { feeling: { ...CALM, tired: 0.9 } })).toBe('sit')
    })

    it('opens one eye of a sleeper twice, and then has woken it', () => {
        const asleep = { condition: 'asleep' } as const
        expect([1, 2, 3].map((count) => poke(count, {}, asleep))).toEqual(['peek', 'peek', 'getUp'])
    })

    it('does little to one that sulks, and less to a dizzy one', () => {
        expect(poke(1, {}, { condition: 'sulking' })).toBe('turnAway')
        expect(poke(5, {}, { condition: 'dizzy' })).toBe('twitch')
    })

    it('is counted, and forgotten after a while', () => {
        const count = new PokeCount()
        expect([count.poke(), count.poke()]).toEqual([1, 2])
        count.update(PokeCount.FORGETS_S - 1)
        expect(count.poke()).toBe(3)
        count.update(PokeCount.FORGETS_S + 1)
        expect(count.poke()).toBe(1)
    })
})

describe('a pat', () => {
    it('shuts its eyes slowly, and purrs for as long as it lasts', () => {
        const touch = new Touch()
        touch.patted = true
        expect(stroke(touch, 0.5)).toBe(0)
        expect(touch.bliss).toBeLessThan(0.5)
        expect(stroke(touch, 6)).toBeGreaterThan(2)
        touch.patted = false
        expect(stroke(touch, 3)).toBe(0)
        expect(touch.bliss).toBeLessThan(0.01)
    })

    it('takes longer with one that sulks', () => {
        const calm = { anger: 0, fear: 0 }
        expect(prideOf('awake', EVEN, calm)).toBe(0)
        const pride = prideOf('sulking', EVEN, calm)
        expect(pride).toBeGreaterThan(1)
        const touch = new Touch()
        touch.patted = true
        touch.pride = pride
        stroke(touch, pride - 0.2)
        expect(touch.bliss).toBe(0)
        stroke(touch, 2)
        expect(touch.bliss).toBeGreaterThan(0.5)
    })
})

describe('habits', () => {
    it('differ with the temper', () => {
        const shy = tally(facts({ bold: -0.9 }))
        const lazy = tally(facts({ busy: -0.9 }))
        const busy = tally(facts({ busy: 0.9, warm: 0.6 }))
        expect(shy.hide).toBeGreaterThan(200)
        expect(busy.hide).toBe(0)
        expect(lazy.nap).toBeGreaterThan(busy.nap * 3)
        expect(busy.butterfly).toBeGreaterThan(lazy.butterfly * 2)
        expect(busy.fetch).toBeGreaterThan(lazy.fetch)
    })

    it('never come twice in a row', () => {
        const rng = new Rng('again')
        let last: HabitId | null = null
        for (let i = 0; i < 500; i++) {
            const next = chooseHabit(rng, facts({}), last)
            expect(next).not.toBe(last)
            last = next
        }
    })

    it('need what they are about', () => {
        expect(wish('butterfly', facts({ busy: 1 }, { flutter: false }))).toBe(0)
        expect(wish('hat', facts({}, { leaves: 0 }))).toBe(0)
        // The old ones leave the spoon and the sock to the young one.
        const elder = tally(facts({ warm: 1, bold: 0.5 }, { isHero: false }))
        expect(elder.fetch + elder['shake-out'] + elder.visit).toBe(0)
        expect(elder.nap).toBeGreaterThan(0)
    })
})

describe('the treat', () => {
    it('is one for each month', () => {
        const pocket = new Pocket()
        expect(pocket.has('1/0')).toBe(true)
        expect(pocket.take('1/0')).toBe(true)
        expect(pocket.has('1/0')).toBe(false)
        expect(pocket.take('1/0')).toBe(false)
        expect(pocket.take('1/1')).toBe(true)
    })

    it('goes in three bites', () => {
        const left = [0, 0.35, 0.45, 0.55, 1].map((u) => leftOf(u))
        expect(left).toEqual(left.toSorted((a, b) => b - a))
        expect(new Set(left).size).toBe(4)
        expect(left.at(-1)).toBe(0)
    })

    it('is thanked for by temper', () => {
        expect(thanksOf({ ...EVEN, warm: 0.8 })).toBe('nuzzle')
        expect(thanksOf({ ...EVEN, stubborn: 0.8 })).toBe('miffed')
        expect(thanksOf({ ...EVEN, bold: -0.8 })).toBe('notice')
    })
})

describe('a print', () => {
    it('stays on the page, and shows no more than it is asked for', () => {
        const page = { width: 390, height: 844 }
        for (const focus of [
            { x: 200, y: 300 },
            { x: -50, y: 900 },
        ]) {
            const crop = cropOf(page, focus, 300)
            expect(crop.x).toBeGreaterThanOrEqual(0)
            expect(crop.x + crop.width).toBeLessThanOrEqual(page.width + 1e-6)
            expect(crop.y).toBeGreaterThanOrEqual(0)
            expect(crop.y + crop.height).toBeLessThanOrEqual(844 + 1e-6)
            expect(crop.height).toBe(300)
        }
    })

    it('knows its size', () => {
        expect(bytesOf(`data:image/jpeg;base64,${btoa('twelve bytes')}`)).toBe(12)
        expect(PRINT.height / PRINT.width).toBe(1.25)
    })
})
