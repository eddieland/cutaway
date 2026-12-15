import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    DISTANCE_STEPS,
    HILL_PITCH_RAD,
    MIN_PITCH_RAD,
    NEAR_DISTANCE_M,
    OBSERVER_PITCH_RAD,
    OBSERVER_STAND_MAX_M,
    distanceAtStep,
    farDistanceM,
    farPlaneM,
    hillDistanceM,
    observerStand,
    stepAtDistance,
    wholeIslandDistanceM,
} from './pose.ts'
import type { ObserverStand } from './pose.ts'

const PHONE = 390 / 844
const DESKTOP = 960 / 540
/** The baked island's side. */
const SIZE_M = 153.6
/** Phones upright and on their side, the capture's desktop, a laptop and two monitors, one of them on its side. */
const SCREENS = [
    [390, 844],
    [440, 766],
    [844, 390],
    [960, 540],
    [1440, 900],
    [1920, 1080],
    [2560, 1440],
    [1080, 1920],
] as const
const degrees = (radians: number): number => (radians * 180) / Math.PI

test('the hill is 25 m off in landscape and 54 m off on a phone held upright, at 15 degrees on both', () => {
    assert.equal(hillDistanceM(DESKTOP), 25)
    assert.equal(hillDistanceM(PHONE), 54)
    // The reference phone's canvas, 440 by 766, is a phone held upright too.
    assert.equal(hillDistanceM(440 / 766), 54)
    assert.ok(Math.abs(degrees(HILL_PITCH_RAD) - 15) < 0.1)
    // A screen wider than it is tall is all one case: the distance does not shrink with more width.
    assert.equal(hillDistanceM(3), 25)
    assert.equal(hillDistanceM(1), 25)
    // Between a square and three by five, in proportion.
    assert.ok(Math.abs(hillDistanceM(0.8) - 39.5) < 1e-9)
})

test('the hill is inside the limits: no lower than the lowest pitch, no nearer than the nearest distance', () => {
    assert.equal(Math.max(HILL_PITCH_RAD, MIN_PITCH_RAD), HILL_PITCH_RAD)
    for (const aspect of [0.4, PHONE, 0.75, 1, DESKTOP, 2.4]) {
        assert.ok(hillDistanceM(aspect) >= NEAR_DISTANCE_M, `distance at ${aspect}`)
        // On the shortest canvas there is: the far end only grows with its height.
        assert.ok(hillDistanceM(aspect) < farDistanceM(SIZE_M, aspect, 1), `far end at ${aspect}`)
    }
})

test('the whole island is in view from its half side over the sine of the narrower half angle', () => {
    // Landscape: the narrower angle is the vertical one, 25 degrees.
    assert.ok(Math.abs(wholeIslandDistanceM(SIZE_M, DESKTOP) - 181.7) < 0.1)
    // A phone held upright: 12.2 degrees to either side.
    assert.ok(Math.abs(wholeIslandDistanceM(SIZE_M, PHONE) - 364.6) < 0.1)
})

test('the far end is 0.7 m a pixel of height, and never nearer than half again past the whole island in view', () => {
    // The three canvases the counts in NOTES.md were made on: their height decides.
    assert.ok(Math.abs(farDistanceM(SIZE_M, DESKTOP, 540) - 378) < 1e-9)
    assert.ok(Math.abs(farDistanceM(SIZE_M, PHONE, 844) - 590.8) < 1e-9)
    assert.ok(Math.abs(farDistanceM(SIZE_M, 440 / 766, 766) - 536.2) < 1e-9)
    // The same shape, taller: an error covers a pixel from further off, so the far end is further off.
    assert.ok(Math.abs(farDistanceM(SIZE_M, DESKTOP, 1080) - 756) < 1e-9)
    assert.ok(Math.abs(farDistanceM(SIZE_M, DESKTOP, 1440) - 1008) < 1e-9)
    // A narrow phone held upright, and a small one on its side: the island has to fit, so the shape decides.
    assert.ok(Math.abs(farDistanceM(SIZE_M, 360 / 740, 740) - wholeIslandDistanceM(SIZE_M, 360 / 740) * 1.5) < 1e-9)
    assert.ok(Math.abs(farDistanceM(SIZE_M, 667 / 375, 375) - 272.6) < 0.1)
    for (const [widthPx, heightPx] of SCREENS) {
        const farM = farDistanceM(SIZE_M, widthPx / heightPx, heightPx)
        assert.ok(farM >= heightPx * 0.7, `${widthPx} by ${heightPx}`)
        assert.ok(farM >= wholeIslandDistanceM(SIZE_M, widthPx / heightPx) * 1.5, `${widthPx} by ${heightPx}`)
    }
})

test('the far plane is past the island from the far end, and from a frozen camera left beyond a new far end', () => {
    // The island's far corner is half its diagonal past its center.
    const cornerM = SIZE_M * Math.SQRT1_2
    for (const [widthPx, heightPx] of SCREENS) {
        const farM = farDistanceM(SIZE_M, widthPx / heightPx, heightPx)
        for (const cameraM of [NEAR_DISTANCE_M, hillDistanceM(widthPx / heightPx), farM]) {
            assert.ok(farPlaneM(SIZE_M, farM, cameraM) >= farM + cornerM, `${widthPx} by ${heightPx}`)
            // Wherever the camera is inside the far end, the far plane is the same: it does not move as the
            // visitor does.
            assert.equal(farPlaneM(SIZE_M, farM, cameraM), farPlaneM(SIZE_M, farM, farM))
        }
    }
    // Never nearer than E2.7's, and 378 m and the island's side are under that.
    assert.equal(farPlaneM(SIZE_M, farDistanceM(SIZE_M, DESKTOP, 540), 25), 600)
    assert.equal(farPlaneM(SIZE_M, farDistanceM(SIZE_M, PHONE, 844), 54), 745)
    // Frozen at the far end of a window 1,080 px tall, which is then made 540 px tall: the far end comes in from
    // 756 m to 378 m and the camera stays. The same for a phone frozen upright at 591 m and turned on its side.
    const shrunkM = farDistanceM(SIZE_M, DESKTOP, 540)
    assert.ok(farPlaneM(SIZE_M, shrunkM, 756) >= 756 + cornerM)
    const turnedM = farDistanceM(SIZE_M, 844 / 390, 390)
    assert.ok(turnedM < 590.8)
    assert.ok(farPlaneM(SIZE_M, turnedM, 590.8) >= 590.8 + cornerM)
})

test("the distance control runs from the nearest distance to the far end, and a step's distance finds the step", () => {
    for (const farM of [farDistanceM(SIZE_M, DESKTOP, 540), farDistanceM(SIZE_M, PHONE, 844), 1080]) {
        assert.equal(distanceAtStep(0, farM), NEAR_DISTANCE_M)
        assert.ok(Math.abs(distanceAtStep(DISTANCE_STEPS, farM) - farM) < 1e-9)
        for (let step = 0; step <= DISTANCE_STEPS; step++) {
            assert.equal(stepAtDistance(distanceAtStep(step, farM), farM), step)
            if (step > 0) {
                // Even in ratio: every step is the same share further out.
                const ratio = distanceAtStep(step, farM) / distanceAtStep(step - 1, farM)
                assert.ok(Math.abs(ratio - (farM / NEAR_DISTANCE_M) ** (1 / DISTANCE_STEPS)) < 1e-9)
            }
        }
        // Beyond either end is the end.
        assert.equal(stepAtDistance(1, farM), 0)
        assert.equal(stepAtDistance(farM * 3, farM), DISTANCE_STEPS)
    }
})

/**
 * Where a point on the ground lands on the screen for an observer at `stand`, in CSS pixels: `alongM` past the
 * island's center along the frozen camera's heading, `acrossM` to its right.
 */
function onScreen(stand: ObserverStand, widthPx: number, heightPx: number, alongM: number, acrossM: number) {
    const sin = Math.sin(OBSERVER_PITCH_RAD)
    const cos = Math.cos(OBSERVER_PITCH_RAD)
    const focalPx = heightPx / 2 / Math.tan((50 * Math.PI) / 360)
    const a = alongM - stand.aheadM
    const depthM = a * cos + stand.distanceM
    return {
        x: widthPx / 2 + ((acrossM - stand.asideM) / depthM) * focalPx,
        y: heightPx / 2 - ((a * sin) / depthM) * focalPx,
    }
}

test('on a phone the observer puts the wedge under the counters, left of the inset and above the caption', () => {
    const stand: ObserverStand = { distanceM: 0, aheadM: 0, asideM: 0 }
    const behindM = hillDistanceM(PHONE) * Math.cos(HILL_PITCH_RAD)
    for (const yawRad of [0, 0.6, Math.PI / 4, 2]) {
        observerStand(390, 844, behindM, yawRad, SIZE_M, stand)
        const reachM = (SIZE_M / 2) * (Math.abs(Math.sin(yawRad)) + Math.abs(Math.cos(yawRad)))
        const tip = onScreen(stand, 390, 844, -behindM, 0)
        const far = onScreen(stand, 390, 844, reachM, 0)
        assert.ok(Math.abs(far.y - 290) < 1, `far shore's row at yaw ${yawRad}: ${far.y}`)
        assert.ok(Math.abs(tip.y - (844 - 194)) < 1, `camera's row at yaw ${yawRad}: ${tip.y}`)
        // The wedge at the far shore: 12.2 degrees to either side of the heading, seen from the camera.
        const halfM = (behindM + reachM) * Math.tan((50 * Math.PI) / 360) * PHONE
        const right = onScreen(stand, 390, 844, reachM, halfM)
        const left = onScreen(stand, 390, 844, reachM, -halfM)
        // The inset starts at x = 240 on this screen.
        assert.ok(right.x < 232, `right edge at yaw ${yawRad}: ${right.x}`)
        assert.ok(left.x > 16, `left edge at yaw ${yawRad}: ${left.x}`)
    }
})

test('on a wide screen the wedge is between the inset and the docked controls, over the caption', () => {
    const stand: ObserverStand = { distanceM: 0, aheadM: 0, asideM: 0 }
    for (const [widthPx, heightPx] of [
        [960, 540],
        [1440, 900],
        [1920, 1080],
    ] as const) {
        const aspect = widthPx / heightPx
        const behindM = hillDistanceM(aspect) * Math.cos(HILL_PITCH_RAD)
        // kit's inset on a wide screen: 20 px from the left, a share of the width that grows with the height.
        const insetRightPx = 20 + Math.round(widthPx * Math.max(0.24, Math.min(0.4, (heightPx - 450) / heightPx)))
        for (const yawRad of [0, 0.6, Math.PI / 4]) {
            observerStand(widthPx, heightPx, behindM, yawRad, SIZE_M, stand)
            const at = `${widthPx} by ${heightPx} at yaw ${yawRad}`
            const reachM = (SIZE_M / 2) * (Math.abs(Math.sin(yawRad)) + Math.abs(Math.cos(yawRad)))
            const halfM = Math.min(reachM, (behindM + reachM) * Math.tan((50 * Math.PI) / 360) * aspect)
            const left = onScreen(stand, widthPx, heightPx, reachM, -halfM)
            const right = onScreen(stand, widthPx, heightPx, reachM, halfM)
            assert.ok(Math.abs(left.y - 150) < 1, `${at}: far shore's row ${left.y}`)
            // The sheet of controls is docked 16 px from the right edge and is 316 px wide.
            assert.ok(left.x > insetRightPx && right.x < widthPx - 332, `${at}: ${left.x} to ${right.x}`)
            const tip = onScreen(stand, widthPx, heightPx, -behindM, 0)
            assert.ok(tip.y > left.y + 100 && tip.y < heightPx - 164, `${at}: camera's row ${tip.y}`)
        }
    }
})

test('from the far end of the distance the island still fits, and the observer stays within its own reach', () => {
    const stand: ObserverStand = { distanceM: 0, aheadM: 0, asideM: 0 }
    for (const [widthPx, heightPx] of SCREENS) {
        const aspect = widthPx / heightPx
        const behindM = farDistanceM(SIZE_M, aspect, heightPx)
        for (const yawRad of [0, Math.PI / 4]) {
            observerStand(widthPx, heightPx, behindM, yawRad, SIZE_M, stand)
            const at = `${widthPx} by ${heightPx} at yaw ${yawRad}`
            // index.ts lets the observer pull back half again from its stand, and gfx's observer sees 2,000 m.
            assert.ok(stand.distanceM > 0 && stand.distanceM <= OBSERVER_STAND_MAX_M, `${at}: ${stand.distanceM}`)
            assert.ok(OBSERVER_STAND_MAX_M * 1.5 + SIZE_M < 2000)
            // The camera sees the whole island from there, so the wedge is the island: all four of its corners
            // are on the screen, the near ones too, which are nearest the observer and so furthest apart.
            for (const [x, z] of [
                [-1, -1],
                [1, -1],
                [1, 1],
                [-1, 1],
            ] as const) {
                // The heading is (-sin, -cos) of the yaw, and its right is (cos, -sin).
                const alongM = (SIZE_M / 2) * (-x * Math.sin(yawRad) - z * Math.cos(yawRad))
                const acrossM = (SIZE_M / 2) * (x * Math.cos(yawRad) - z * Math.sin(yawRad))
                const corner = onScreen(stand, widthPx, heightPx, alongM, acrossM)
                assert.ok(corner.x > 0 && corner.x < widthPx, `${at}: corner at x = ${corner.x}`)
                assert.ok(corner.y > 0 && corner.y < heightPx, `${at}: corner at y = ${corner.y}`)
            }
        }
    }
})

test('on a phone on its side the wedge fills the gap between the counters and the inset, over the caption', () => {
    const stand: ObserverStand = { distanceM: 0, aheadM: 0, asideM: 0 }
    const aspect = 844 / 390
    // kit's inset on a screen this short: 32% of the width, 10 px from the right edge.
    const insetLeftPx = 844 - Math.round(844 * 0.32) - 10
    for (const behindM of [hillDistanceM(aspect) * Math.cos(HILL_PITCH_RAD), farDistanceM(SIZE_M, aspect, 390)]) {
        for (const yawRad of [0, 0.6, Math.PI / 4, 2]) {
            observerStand(844, 390, behindM, yawRad, SIZE_M, stand)
            const at = `${behindM.toFixed(0)} m behind at yaw ${yawRad}`
            const reachM = (SIZE_M / 2) * (Math.abs(Math.sin(yawRad)) + Math.abs(Math.cos(yawRad)))
            // That camera sees more than 90 degrees across: at the far shore its wedge is as wide as the island.
            const left = onScreen(stand, 844, 390, reachM, -reachM)
            const right = onScreen(stand, 844, 390, reachM, reachM)
            // The counters end at x = 263 on this screen, and the title bar at y = 52.
            assert.ok(left.x > 263 && right.x < insetLeftPx, `${at}: ${left.x} to ${right.x}`)
            assert.ok(Math.abs(left.y - 64) < 1, `${at}: far shore's row ${left.y}`)
            // The camera, or the near shore if the camera is further back than the island is wide: over the
            // caption, which starts at y = 252.
            const nearM = Math.min(behindM, SIZE_M)
            const tip = onScreen(stand, 844, 390, -nearM, 0)
            assert.ok(tip.y > left.y + 60 && tip.y < 252, `${at}: tip's row ${tip.y}`)
            // The wedge fills the gap one way or the other, not a corner of it: across, or down to the caption.
            const acrossPx = Math.max(right.x - left.x, 2 * (onScreen(stand, 844, 390, -nearM, reachM).x - tip.x))
            const fillsAcross = acrossPx > (insetLeftPx - 272) * 0.9
            const fillsDown = Math.abs(tip.y - (390 - 150)) < 1
            assert.ok(fillsAcross || fillsDown, `${at}: ${acrossPx} px across, down to ${tip.y}`)
        }
    }
})

/** The frames a film's observer stands for: the card's, and a larger one with as little over it. */
const BARE = [
    [640, 360],
    [960, 540],
] as const
/** As the page opens, where the card's film freezes after turning for a while, and square to the island twice. */
const FILM_YAWS_RAD = [0.6, 0.9, 0, Math.PI / 2]

test('with no interface the wedge has the frame, between the label of a film and its number', () => {
    const stand: ObserverStand = { distanceM: 0, aheadM: 0, asideM: 0 }
    for (const [widthPx, heightPx] of BARE) {
        const aspect = widthPx / heightPx
        const behindM = hillDistanceM(aspect) * Math.cos(HILL_PITCH_RAD)
        for (const yawRad of FILM_YAWS_RAD) {
            observerStand(widthPx, heightPx, behindM, yawRad, SIZE_M, stand, true)
            const at = `${widthPx} by ${heightPx} at yaw ${yawRad}`
            const reachM = (SIZE_M / 2) * (Math.abs(Math.sin(yawRad)) + Math.abs(Math.cos(yawRad)))
            const halfM = Math.min(reachM, (behindM + reachM) * Math.tan((50 * Math.PI) / 360) * aspect)
            const left = onScreen(stand, widthPx, heightPx, reachM, -halfM)
            const right = onScreen(stand, widthPx, heightPx, reachM, halfM)
            const tip = onScreen(stand, widthPx, heightPx, -behindM, 0)
            // The page that encodes a film draws its label down to y = 52, and its number's digits from 72 px
            // above the bottom edge: the far shore is 12 px under the one, the camera 12 px over the other.
            assert.ok(Math.abs(left.y - 64) < 1, `${at}: far shore's row ${left.y}`)
            assert.ok(Math.abs(tip.y - (heightPx - 84)) < 1, `${at}: camera's row ${tip.y}`)
            // Nothing stands to either side, so the wedge is in the middle and clear of both edges.
            assert.ok(Math.abs(tip.x - widthPx / 2) < 1, `${at}: camera at x = ${tip.x}`)
            assert.ok(left.x > 20 && right.x < widthPx - 20, `${at}: ${left.x} to ${right.x}`)
        }
    }
})

test('with no interface the island is at least twice as wide on the screen as with one', () => {
    const stand: ObserverStand = { distanceM: 0, aheadM: 0, asideM: 0 }
    /** From the island's leftmost corner on the screen to its rightmost, in CSS pixels. */
    const islandPx = (widthPx: number, heightPx: number, yawRad: number): number => {
        let leftPx = Infinity
        let rightPx = -Infinity
        for (const [x, z] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
        ] as const) {
            // The heading is (-sin, -cos) of the yaw, and its right is (cos, -sin).
            const alongM = (SIZE_M / 2) * (-x * Math.sin(yawRad) - z * Math.cos(yawRad))
            const acrossM = (SIZE_M / 2) * (x * Math.cos(yawRad) - z * Math.sin(yawRad))
            const corner = onScreen(stand, widthPx, heightPx, alongM, acrossM)
            leftPx = Math.min(leftPx, corner.x)
            rightPx = Math.max(rightPx, corner.x)
        }
        return rightPx - leftPx
    }
    for (const [widthPx, heightPx] of BARE) {
        const behindM = hillDistanceM(widthPx / heightPx) * Math.cos(HILL_PITCH_RAD)
        for (const yawRad of FILM_YAWS_RAD) {
            // The same canvas as a page: 640 by 360 is a phone on its side to kit, 960 by 540 a wide screen.
            observerStand(widthPx, heightPx, behindM, yawRad, SIZE_M, stand)
            const pagePx = islandPx(widthPx, heightPx, yawRad)
            observerStand(widthPx, heightPx, behindM, yawRad, SIZE_M, stand, true)
            const barePx = islandPx(widthPx, heightPx, yawRad)
            assert.ok(barePx >= pagePx * 2, `${widthPx} by ${heightPx} at yaw ${yawRad}: ${pagePx} to ${barePx}`)
        }
    }
})
