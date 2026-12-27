import { describe, expect, it } from 'vitest'

import { CALLS, callEvery } from '@stage/audio/ambience.ts'
import type { CallId, Scene } from '@stage/audio/ambience.ts'
import { loudness, peakOf } from '@stage/audio/dsp.ts'
import { EFFECTS, GROUNDS, TEXTURES, renderEffect } from '@stage/audio/effects.ts'
import type { EffectId } from '@stage/audio/effects.ts'
import { measure } from '@stage/audio/measure.ts'
import { CROOKED_FAIR, FENCES, HOLLOW, LANTERN, STAREDOWN } from '@stage/audio/tunes.ts'
import { VOICE_KINDS, renderBabble, renderVoice } from '@stage/audio/voice.ts'
import { Rng } from '@stage/core/rng.ts'
import { looksFromWord } from '@stage/looks/words.ts'

const WORDS = ['marmalade', 'thunder', 'pip']
const RATE = 32_000

function expectSound(data: Float32Array, name: string): void {
    expect(
        data.every((x) => Number.isFinite(x)),
        `${name} is finite`,
    ).toBe(true)
    expect(peakOf(new Float32Array(data)), `${name} fits`).toBeLessThan(0.9)
    expect(loudness(new Float32Array(data)), `${name} can be heard`).toBeGreaterThan(-45)
    expect(Math.abs(data.reduce((sum, x) => sum + x, 0) / data.length), `${name} has no DC`).toBeLessThan(0.002)
}

describe('voices', () => {
    it('says every kind at every age without breaking', () => {
        for (const word of WORDS) {
            for (const kind of VOICE_KINDS) {
                for (const age of [0, 0.6, 1]) {
                    expectSound(renderVoice(looksFromWord(word).voice, kind, { age }), `${word} ${kind} ${age}`)
                }
            }
        }
    })

    it('says the same thing the same way for the same take, and another way for another', () => {
        const { voice } = looksFromWord('pip')
        expect(renderVoice(voice, 'ask', {}, 1)).toEqual(renderVoice(voice, 'ask', {}, 1))
        expect(renderVoice(voice, 'ask', {}, 1)).not.toEqual(renderVoice(voice, 'ask', {}, 2))
    })

    it('sings its own motif to say hello', () => {
        const voice = { ...looksFromWord('marmalade').voice, motif: [0, 12], clip: 0.8 }
        const data = renderVoice(voice, 'hello')
        const { m } = measure(data, data, RATE)
        expect(12 * Math.log2(m.highHz / m.lowHz)).toBeGreaterThan(10)
        expect(12 * Math.log2(m.highHz / m.lowHz)).toBeLessThan(15)
    })

    it('squeaks when it is new', () => {
        const { voice } = looksFromWord('thunder')
        const pitch = (age: number): number => {
            const data = renderVoice(voice, 'ask', { age })
            return measure(data, data, RATE).m.pitchHz
        }
        expect(pitch(0)).toBeGreaterThan(pitch(0.6) * 1.8)
    })

    it('babbles for longer the more there is to say, and manages with nothing', () => {
        const { voice } = looksFromWord('pip')
        const long = renderBabble(voice, 'There is a goose in the turnips.')
        expect(long.length).toBeGreaterThan(renderBabble(voice, 'Goose.').length * 1.5)
        expect(renderBabble(voice, '').length).toBeGreaterThan(0)
    })
})

describe('effects', () => {
    it('renders every one', () => {
        for (const id of Object.keys(EFFECTS) as EffectId[]) {
            expectSound(renderEffect(id, { weight: 1 }), id)
        }
        for (const ground of GROUNDS) {
            expectSound(renderEffect('step', { ground, weight: 0 }), ground)
        }
        for (const texture of TEXTURES) {
            expectSound(renderEffect('munch', { texture }), texture)
        }
    })

    it('makes heavy feet louder than light ones', () => {
        const heavy = loudness(renderEffect('step', { weight: 1 }))
        expect(heavy).toBeGreaterThan(loudness(renderEffect('step', { weight: 0 })) + 5)
    })
})

describe('ambience', () => {
    const scene: Scene = { hour: 12, season: 'summer', weather: 'clear', place: 'hollow' }

    it('renders every call', () => {
        for (const id of Object.keys(CALLS) as CallId[]) {
            expectSound(CALLS[id].render(new Rng(id)), id)
        }
    })

    it('keeps owls for the night, frogs out of the snow, and thunder for storms', () => {
        expect(callEvery('owl', scene)).toBe(0)
        expect(callEvery('owl', { ...scene, hour: 23 })).toBeGreaterThan(0)
        expect(callEvery('songbird', { ...scene, hour: 2 })).toBe(0)
        expect(callEvery('frog', { ...scene, hour: 22, season: 'winter' })).toBe(0)
        expect(callEvery('thunder', scene)).toBe(0)
        expect(callEvery('thunder', { ...scene, weather: 'storm' })).toBeGreaterThan(0)
    })
})

describe('tunes', () => {
    it('fills every bar, and stays within a voice', () => {
        for (const tune of [HOLLOW, FENCES, LANTERN, CROOKED_FAIR, STAREDOWN]) {
            for (const bar of Object.values(tune.parts).flat()) {
                const last = bar.notes.at(-1) ?? { beat: 0, beats: 0 }
                expect(last.beat + last.beats).toBeGreaterThanOrEqual(tune.beatsPerBar - 1)
                expect(last.beat + last.beats).toBeLessThanOrEqual(tune.beatsPerBar)
                expect(bar.chords.length).toBeGreaterThan(0)
                for (const { pitch } of bar.notes) {
                    expect(pitch).toBeGreaterThanOrEqual(60)
                    expect(pitch).toBeLessThanOrEqual(83)
                }
            }
        }
    })
})
