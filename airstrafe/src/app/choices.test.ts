import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'

import { clonePreset } from '../core/settings.ts'
import { loadChoices, modeOf, saveChoices, settingsOf } from './choices.ts'
import type { TouchChoices } from './store.ts'

const KEY = 'airstrafe/choices/1'
const TOUCH: TouchChoices = { oneThumb: true, dragSpeed: 1, size: 1, opacity: 0.6 }
const kept = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
        getItem: (key: string) => kept.get(key) ?? null,
        setItem: (key: string, value: string) => kept.set(key, value),
    },
})
beforeEach(() => kept.clear())

test('a first visit plays First Light on Easy, and rubbish that was saved does too', () => {
    for (const saved of [null, 'not json', '7', '{"course":"gone","surf":"gone","against":"gone","fovDeg":9000}']) {
        if (saved !== null) {
            kept.set(KEY, saved)
        }
        const choices = loadChoices(TOUCH)
        assert.equal(choices.course, 'first-light')
        assert.deepEqual(choices.surf, clonePreset('easy'))
        assert.deepEqual([choices.mode, choices.against, choices.fovDeg], [null, 'best', 95])
    }
})

test('what was chosen comes back, a preset by its name and moved sliders as they were', () => {
    const choices = loadChoices(TOUCH)
    Object.assign(choices, { course: 'long-water', mode: 'dare', against: 'vex', surf: clonePreset('source') })
    saveChoices(choices)
    assert.equal(JSON.parse(kept.get(KEY) ?? '').surf, 'source')
    assert.deepEqual(loadChoices(TOUCH), choices)

    choices.surf.difficulty.gravity += 50
    saveChoices(choices)
    assert.deepEqual(loadChoices(TOUCH), choices)
})

test('settings of another version, or skis on the ramps, are not loaded', () => {
    const { difficulty: _difficulty, ...without } = clonePreset('source')
    for (const surf of [without, 'ski', { ...clonePreset('easy'), difficulty: { gravity: '800' } }]) {
        kept.set(KEY, JSON.stringify({ surf }))
        assert.deepEqual(loadChoices(TOUCH).surf, clonePreset('easy'))
    }
})

test('a visit to the hills keeps the physics and the mode of the ramps', () => {
    const choices = loadChoices(TOUCH)
    Object.assign(choices, { mode: 'flow', surf: clonePreset('cs16'), course: 'open-hills' })
    assert.equal(settingsOf(choices).preset, 'ski')
    assert.equal(modeOf(choices), null)
    choices.course = 'long-water'
    assert.equal(settingsOf(choices).preset, 'cs16')
    assert.equal(modeOf(choices), 'flow')
})
