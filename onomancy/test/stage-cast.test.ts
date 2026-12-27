/** `src/ranch/cast.json` speaks for every id in content, and names only things that the stage has. */
import { describe, expect, it } from 'vitest'

import { INTENSITIES, STAT_IDS, TECHNIQUE_CLASSES, TEMPER_IDS } from '@content/schema/index'
import { PALETTES, PLANS, coatsOf, completeLooks, KEEPSAKES, patternsOf, suitsPlan } from '@stage/looks/looks'
import { PLACES } from '@stage/world/terrain'

import { looksOf, looksOfRival } from '../src/ranch/animal.ts'
import { cast } from '../src/ranch/cast.ts'
import { centreOrigin, content } from './helpers.ts'

const ids = (list: readonly { readonly id: string }[]): string[] => list.map((entry) => entry.id).toSorted()

describe('the cast', () => {
    it('has a part for each id, and no part for an id that is gone', () => {
        expect(Object.keys(cast.breeds).toSorted()).toEqual(ids(content.breeds))
        expect(Object.keys(cast.drills).toSorted()).toEqual(ids(content.drills))
        expect(Object.keys(cast.pastimes).toSorted()).toEqual(ids(content.pastimes))
        expect(Object.keys(cast.habits).toSorted()).toEqual(ids(content.habits))
        expect(Object.keys(cast.foods).toSorted()).toEqual(ids(content.foods))
        expect(Object.keys(cast.stats)).toEqual([...STAT_IDS])
        expect(Object.keys(cast.tempers)).toEqual([...TEMPER_IDS])
        expect(Object.keys(cast.classes).toSorted()).toEqual([...TECHNIQUE_CLASSES].toSorted())
        expect(Object.keys(cast.intensities).toSorted()).toEqual([...INTENSITIES].toSorted())
    })

    it('has words for each kind of effect that a habit uses', () => {
        for (const effect of content.habits.flatMap((habit) => habit.effects)) {
            expect(cast.effects).toHaveProperty(effect.kind)
        }
    })

    it('gives a coat of stars to a word, and never to a rival', () => {
        const rare = Array.from({ length: 2000 }, (_, n) => looksOfRival(`rival-${n}`, 'Nobody', 0).rare)
        expect(new Set(rare)).toEqual(new Set(['none']))
    })

    it('names only places, bodies, coats, and colors that the stage has', () => {
        for (const doing of [...Object.values(cast.drills), ...Object.values(cast.pastimes)]) {
            expect(PLACES).toHaveProperty(doing.place)
            expect(doing.lines.length).toBeGreaterThan(1)
        }
        for (const habit of Object.values(cast.habits)) {
            expect([...Object.keys(PLACES), 'lens']).toContain(habit.place)
            expect(habit.seen.length).toBeGreaterThan(1)
        }
        for (const breed of Object.values(cast.breeds)) {
            expect(PLANS).toEqual(expect.arrayContaining(breed.plans))
            for (const plan of breed.plans) {
                expect(coatsOf(plan)).toEqual(expect.arrayContaining(breed.coats))
            }
            expect(PALETTES.map((palette) => palette.id)).toEqual(expect.arrayContaining(breed.palettes))
        }
    })
})

/** The widest that a temper gets here. All of these creatures have a temper of 0. */
const LIMIT = 100

describe('an offspring', () => {
    const parents = PLANS.map((plan, n) => completeLooks({ seed: 11 + n, plan }))
    const children = content.breeds.map((breed) => ({ ...centreOrigin(breed), keyword: 'pebble' }))

    it('has only parts that its own body can have, whoever its parent is', () => {
        for (const origin of children) {
            for (const parent of parents) {
                const looks = looksOf(origin, LIMIT, parent)
                expect(suitsPlan(looks.plan, 'tail', looks.tail)).toBe(true)
                expect(suitsPlan(looks.plan, 'back', looks.back)).toBe(true)
                expect(patternsOf(looks.plan)).toContain(looks.pattern)
            }
        }
    })

    it('shows both of them: the coat of one, the marks of the other, and a sign of its parent', () => {
        const whose = new Set<string>()
        for (const parent of parents) {
            for (const origin of children) {
                const own = looksOf(origin, LIMIT)
                const looks = looksOf(origin, LIMIT, parent)
                expect(looks.plan).toBe(own.plan)
                const [coat, marks] = looks.palette.base === parent.palette.base ? [parent, own] : [own, parent]
                whose.add(coat === parent ? 'parent' : 'own')
                expect(looks.palette).toMatchObject({ base: coat.palette.base, accent: marks.palette.accent })
                expect(looks.pattern).not.toBe('plain')
                expect(looks.voice.motif).toEqual(parent.voice.motif)
                if (parent.plan !== looks.plan) {
                    expect(looks.odd).toBe(KEEPSAKES[parent.plan])
                }
                for (const what of ['ears', 'horns', 'tail', 'back'] as const) {
                    if (parent[what] !== 'none' && suitsPlan(looks.plan, what, parent[what])) {
                        expect(looks[what]).toBe(parent[what])
                    }
                }
            }
        }
        expect([...whose].toSorted()).toEqual(['own', 'parent'])
    })

    it('is the same child every time, and is rare more often when its parent is', () => {
        const [origin] = children
        const rare = completeLooks({ seed: 5, plan: 'loom', rare: 'starry' })
        if (!origin) {
            throw new Error('no breed')
        }
        expect(looksOf(origin, LIMIT, rare)).toEqual(looksOf(origin, LIMIT, rare))
        const words = Array.from({ length: 400 }, (_, i) => ({ ...origin, keyword: `word ${String(i)}` }))
        const starry = words.filter((child) => looksOf(child, LIMIT, rare).rare === 'starry').length
        expect(starry).toBeGreaterThan(70)
        expect(starry).toBeLessThan(135)
    })
})

describe('luck', () => {
    const [origin] = content.breeds.map((breed) => centreOrigin(breed))
    const many = Array.from({ length: 6000 }, (_, i) => {
        if (!origin) {
            throw new Error('no breed')
        }
        return looksOf({ ...origin, keyword: `word ${String(i)}` }, LIMIT)
    })

    it('gives about one word in seven something odd, and never what its own breed is known by', () => {
        const odd = many.filter((looks) => looks.odd !== 'none')
        expect(odd.length / many.length).toBeGreaterThan(1 / 8)
        expect(odd.length / many.length).toBeLessThan(1 / 5)
        expect(odd.every((looks) => looks.odd !== KEEPSAKES[looks.plan])).toBe(true)
    })

    it('gives about one word in three hundred a coat of stars', () => {
        const starry = many.filter((looks) => looks.rare === 'starry').length
        expect(starry).toBeGreaterThan(8)
        expect(starry).toBeLessThan(35)
    })
})
