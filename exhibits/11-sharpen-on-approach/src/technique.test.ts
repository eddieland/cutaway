import assert from 'node:assert/strict'
import { test } from 'node:test'

import { pixelsPerRadian } from '@cutaway/core'
import { defaultTexturePolicy } from '@cutaway/stream'

import {
    DEVICE_LIMIT_MB,
    PANEL_BOTTOM_M,
    PANEL_M,
    applySettings,
    assess,
    distanceToPanelM,
    panelCentreX,
    wantedLevel,
} from './technique.ts'

const TEXELS = 2048
const LEVELS = 12
const TEXEL_M = PANEL_M / TEXELS
// A phone held upright: about 1,700 device pixels tall, 50 degrees of view.
const PX_PER_RADIAN = pixelsPerRadian(1700, (50 * Math.PI) / 180)

test('level 0 only when a texel is a pixel or bigger on screen', () => {
    // A level-0 texel spans a pixel at about 5.7 m for this phone.
    const oneToOneM = TEXEL_M * PX_PER_RADIAN
    assert.ok(oneToOneM > 5 && oneToOneM < 6.5, `${oneToOneM}`)
    assert.equal(wantedLevel(oneToOneM * 0.9, TEXEL_M, PX_PER_RADIAN, LEVELS), 0)
    // Twice as far: two texels per pixel, so level 1. Four times: level 2.
    assert.equal(wantedLevel(oneToOneM * 2.1, TEXEL_M, PX_PER_RADIAN, LEVELS), 1)
    assert.equal(wantedLevel(oneToOneM * 4.1, TEXEL_M, PX_PER_RADIAN, LEVELS), 2)
    // Never coarser than the last level.
    assert.equal(wantedLevel(1e9, TEXEL_M, PX_PER_RADIAN, LEVELS), LEVELS - 1)
})

test('distance is to the nearest point of the panel, not its centre', () => {
    const cx = panelCentreX(2)
    // In front of the panel: straight distance to the plane.
    assert.equal(distanceToPanelM(2, cx, PANEL_BOTTOM_M + 1, 4), 4)
    // Off its right edge by 3 m, 4 m out: a 3-4-5 triangle.
    assert.equal(distanceToPanelM(2, cx + PANEL_M / 2 + 3, PANEL_BOTTOM_M + 1, 4), 5)
})

test('panels on screen are assessed by distance, panels off screen want their coarsest level', () => {
    // Planes that accept everything to the left of x = 10 (a frustum of one plane is enough for the test).
    const planes = new Float32Array(24)
    for (let p = 0; p < 6; p++) {
        planes[p * 4 + 3] = 1e9
    }
    planes.set([-1, 0, 0, 10], 0)
    const wanted = new Int8Array(8)
    const priority = new Float32Array(8)
    assess({ x: 0, y: 2, z: 3, planes, heightPx: 1700, fovRad: (50 * Math.PI) / 180 }, TEXELS, LEVELS, wanted, priority)
    // Panel 0 is 3 m away: level 0, the most important. Panel 1 (centre 7.5 m) is next. From panel 2 on, the
    // panel's bounding sphere is right of x = 10 + its radius, so off screen.
    assert.equal(wanted[0], 0)
    assert.ok((priority[0] ?? 0) > (priority[1] ?? 0))
    assert.ok((priority[1] ?? 0) > 0)
    assert.equal(wanted[3], LEVELS - 1)
    assert.equal(priority[3], 0)
})

test('streaming off: whole files, no budget, only the device limit', () => {
    const policy = defaultTexturePolicy()
    applySettings(policy, true, 40)
    assert.equal(policy.wholeFiles, false)
    assert.equal(policy.budgetBytes, 40 * 2 ** 20)
    applySettings(policy, false, 40)
    assert.equal(policy.wholeFiles, true)
    assert.equal(policy.budgetBytes, Infinity)
    assert.equal(policy.deviceLimitBytes, DEVICE_LIMIT_MB * 2 ** 20)
})
