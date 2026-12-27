import assert from 'node:assert/strict'
import { test } from 'node:test'

import { clonePreset } from '../src/core/settings.ts'
import { obey } from './obedient.ts'

test('somebody who does only what the help says falls much less with the light than without', () => {
    const settings = clonePreset('easy')
    settings.difficulty.strafeAssist = 0.3
    const falls = (lights: boolean): number =>
        Array.from({ length: 12 }, (_, seed) => obey('first-light', settings, seed + 1, { lights }).falls).reduce((a, b) => a + b, 0)
    const [without, withLight] = [falls(false), falls(true)]
    assert.ok(withLight < without / 2, `${withLight} falls against ${without}`)
})
