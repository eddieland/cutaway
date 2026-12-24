import assert from 'node:assert/strict'
import test from 'node:test'

import { betterDrive } from '../../../apps/lab/src/one-corner/better.ts'
import { createCar, placeCar, stepCar } from '../../../apps/lab/src/one-corner/car.ts'
import { coachNow } from '../../../apps/lab/src/one-corner/coach.ts'
import { longPedal, longPedalHeight } from '../../../apps/lab/src/one-corner/controls.ts'
import { layCorner } from '../../../apps/lab/src/one-corner/corner.ts'
import { CORNERS } from '../../../apps/lab/src/one-corner/corners.ts'
import { Recorder, drivePlan, isOff } from '../../../apps/lab/src/one-corner/driver.ts'
import { Help } from '../../../apps/lab/src/one-corner/help.ts'
import { createRng } from '../../../packages/core/src/rng.ts'
import { BETTER, clumsyDrive, mend } from './bot.ts'
import type { Faults } from './bot.ts'
import { AFTER, BEFORE, HELPED, shareOnRoad, unsteady } from './newcomer.ts'

const FLAT = layCorner({
    id: 'flat',
    name: 'Flat',
    pieces: [[900, 0, 0]],
    startSpeed: 30,
    startN: 0,
    turnInM: 300,
    turnOutM: 600,
})

/** How hard the car turns after a second, in m/s2, with this pedal. */
function turnsWith(pedal: number): number {
    const car = createCar()
    placeCar(car, FLAT)
    for (let i = 0; i < 160; i++) {
        stepCar(car, FLAT, i > 60 ? 0.6 : 0, pedal)
    }
    return car.lean
}

test('a car with a little brake left turns better than one on the gas, and a locked one hardly turns', () => {
    assert.ok(turnsWith(-0.3) > turnsWith(0.8))
    assert.ok(turnsWith(-1) < turnsWith(-0.3) * 0.4)
})

test('braking moves the nose down and lets it come back up past level', () => {
    const car = createCar()
    placeCar(car, FLAT)
    let highest = 0
    for (let i = 0; i < 480; i++) {
        stepCar(car, FLAT, 0, i < 200 ? -0.7 : 0)
        if (i === 199) {
            assert.ok(car.dive < -7)
        }
        highest = Math.max(highest, car.dive)
    }
    assert.ok(highest > 0.3)
})

test('the better driver stays on every road and drives the time in the file', () => {
    for (const spec of CORNERS) {
        const drive = betterDrive(BETTER, layCorner(spec))
        assert.ok(!isOff(drive), spec.id)
        assert.ok(Math.abs(drive.timeS - (BETTER[spec.id]?.timeS ?? 0)) < 0.02, spec.id)
    }
})

test('the same plan drives the same drive', () => {
    const corner = layCorner(CORNERS[0] ?? FLAT.spec)
    const better = betterDrive(BETTER, corner)
    const again = drivePlan(corner, better.plan)
    assert.ok(again !== null && Math.abs(again.timeS - better.timeS) < 0.001)
})

test('a bot that only listens to the coach gets faster on every corner', () => {
    for (const spec of CORNERS) {
        const corner = layCorner(spec)
        const better = betterDrive(BETTER, corner)
        const rng = createRng(3).fork(spec.id)
        let faults: Faults = { earlyM: 16, drop: 1, gasM: 9, middle: 0.8, shake: 0.35, caution: 0.22 }
        let first = 0
        let best = Infinity
        for (let i = 0; i < 8; i++) {
            const drive = clumsyDrive(corner, better, faults, rng)
            const hint = coachNow(corner, drive, better)
            assert.ok(isOff(drive) || hint.worthS <= drive.timeS - better.timeS + 0.05, `${spec.id}: ${hint.text}`)
            first = i === 0 ? drive.timeS : first
            best = isOff(drive) ? best : Math.min(best, drive.timeS)
            faults = mend(faults, hint)
        }
        assert.ok(best < first - 0.5, `${spec.id}: ${first} to ${best}`)
        assert.ok(best > better.timeS, `${spec.id}: the clumsy bot beats the better driver`)
    }
})

test('a car that leaves the road hears what its own thumbs did', () => {
    for (const spec of CORNERS) {
        const corner = layCorner(spec)
        const better = betterDrive(BETTER, corner)
        // Flat out along the better line: only the brake is missing.
        const flatOut = drivePlan(corner, { n: better.plan.n, pedal: better.plan.pedal.map(() => 1) }, 14)
        if (flatOut !== null) {
            assert.ok(isOff(flatOut), spec.id)
        }
        const car = createCar()
        placeCar(car, corner)
        const recorder = new Recorder(corner)
        for (let i = 0; i < 5000 && Math.abs(car.n) < 12 && !recorder.note(car); i++) {
            stepCar(car, corner, 0, 1)
        }
        const hint = coachNow(corner, recorder.giveUp(), better)
        if (corner.spec.id === 'elbow' || corner.spec.id === 'goat') {
            assert.match(hint.text, /never touched the brake/u, spec.id)
        }
        assert.ok(hint.kind === 'brake' || hint.kind === 'line' || hint.kind === 'gas', `${spec.id}: ${hint.text}`)
    }
})

test('the long pedal says where to stand for every amount, with nothing at the coasting mark', () => {
    for (const amount of [-1, -0.5, 0, 0.3, 1]) {
        assert.ok(Math.abs(longPedal(longPedalHeight(amount)) - amount) < 1e-9, String(amount))
    }
})

test('a shaking thumb is steadier on the new pedal and the new steering than on the old ones', () => {
    for (const amount of [0.5, -0.5]) {
        assert.ok(unsteady(AFTER.pedal, AFTER.pedalPx(amount)) < 0.7 * unsteady(BEFORE.pedal, BEFORE.pedalPx(amount)))
    }
    assert.ok(unsteady(AFTER.steer, 0) < 0.7 * unsteady(BEFORE.steer, 0))
})

test('with the help on, a newcomer with a late and shaking thumb gets round every corner within three tries', () => {
    for (const spec of CORNERS) {
        const share = shareOnRoad(layCorner(spec), HELPED, 12)
        assert.ok(share.onRoad >= 0.85 && share.withinThree === 1, `${spec.id}: ${JSON.stringify(share)}`)
    }
})

test('the help only ever takes gas away: it never gives more than the thumb asks for', () => {
    const corner = layCorner(CORNERS[0] ?? FLAT.spec)
    const help = new Help(corner)
    const car = createCar()
    placeCar(car, corner)
    for (let i = 0; i < 1500; i++) {
        const asked = Math.sin(i / 90)
        const given = help.ease(car, corner, asked)
        assert.ok(given <= Math.max(asked, 0) + 1e-9)
        stepCar(car, corner, 0, given)
    }
})
