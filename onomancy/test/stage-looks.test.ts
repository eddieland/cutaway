import { expect, test } from 'vitest'

import type { Looks } from '@stage/looks/looks.ts'
import { PLANS, completeLooks, temperamentName } from '@stage/looks/looks.ts'
import { looksFromWord, soundOf } from '@stage/looks/words.ts'

test('the same input always gives the same animal, and it is plain JSON', () => {
    const looks = completeLooks({ seed: 7 })
    expect(looks).toStrictEqual(completeLooks({ seed: 7 }))
    expect(looks).toStrictEqual(JSON.parse(JSON.stringify(looks)))
    expect(looks).not.toStrictEqual(completeLooks({ seed: 8 }))
})

test('what was asked for is kept, and the rest is filled in', () => {
    const palette = { id: 'own', belly: '#ffffff', mark: '#000000', accent: '#ff0000', eye: '#00ff00', base: '#123456' }
    const looks: Looks = completeLooks({ seed: 3, plan: 'drift', palette, horns: 'antler', shape: { size: 1.2 } })
    expect(looks.plan).toBe('drift')
    expect(looks.horns).toBe('antler')
    expect(looks.shape.size).toBe(1.2)
    expect(looks.palette).toStrictEqual(palette)
    expect(looks.shape.bulk >= 0 && looks.voice.motif.length >= 3).toBe(true)
    expect(completeLooks({ seed: 3, palette: 'jam' }).palette.id).toBe('jam')
})

test('two creatures of one palette have each a shade of its own', () => {
    const shades = Array.from({ length: 40 }, (_, seed) => completeLooks({ seed, palette: 'dusk', rare: 'none' }))
    expect(new Set(shades.map((looks) => looks.palette.base)).size).toBe(shades.length)
    expect(shades.every((looks) => looks.palette.id === 'dusk')).toBe(true)
})

test('any word works: nothing, emoji, other scripts, very long text', () => {
    for (const word of ['', ' ', '🐙🐙', 'かいじゅう', '12', 'x'.repeat(500)]) {
        expect(looksFromWord(word).voice.pitchHz >= 95).toBe(true)
    }
    expect(soundOf('bubbaloo').sharp < 0.3).toBe(true)
    expect(soundOf('kikitex').sharp > 0.7).toBe(true)
})

test('every plan, and a spread of temperaments, turns up', () => {
    const plans = new Map<string, number>()
    const minds = new Set<string>()
    for (let seed = 0; seed < 2000; seed++) {
        const looks = completeLooks({ seed })
        plans.set(looks.plan, (plans.get(looks.plan) ?? 0) + 1)
        minds.add(temperamentName(looks.temperament))
    }
    for (const plan of PLANS) {
        expect(plans.get(plan) ?? 0).toBeGreaterThan((2000 / PLANS.length) * 0.75)
    }
    expect(minds.size >= 9).toBe(true)
})
