import assert from 'node:assert/strict'
import { test } from 'node:test'

import { boxBrush, buildCourse } from './course.ts'
import type { CourseSpec } from './course.ts'
import { horizontalSpeed, stepsFromRadians, vec } from './math.ts'
import { createMover, createStepper, FORWARD, JUMP, LEFT, RIGHT } from './move.ts'
import type { Input, Mover } from './move.ts'
import { clonePreset, steppingOf } from './settings.ts'
import type { PresetId, Settings } from './settings.ts'

const input = (yaw: number, keys: number): Input => ({ yaw: stepsFromRadians(yaw), keys })
const degrees = (n: number): number => (n * Math.PI) / 180

/** One long level ramp, ridden on its right face, so the ridge is on the left. */
const LEVEL: CourseSpec = {
    id: 'level',
    title: '',
    about: '',
    startHint: '',
    startDrop: 230,
    pieces: [
        {
            kind: 'ramp',
            name: 'level',
            length: 20_000,
            side: 'right',
            pitchDeg: 0,
            turnDeg: 0,
            width: 400,
            faceDeg: 54,
        },
    ],
}

const onLevelRamp = (settings: Settings, speed: number): { mover: Mover; step: (mover: Mover, i: Input) => void } => {
    const course = buildCourse(LEVEL, settings.difficulty)
    const start = course.line[4]
    assert.ok(start)
    const mover = createMover(vec(start.at.x, start.at.y + 0.1, start.at.z))
    mover.velocity.z = -speed
    return { mover, step: createStepper(course, settings) }
}

const inTheAir = (settings: Settings, speed: number): { mover: Mover; step: (mover: Mover, i: Input) => void } => {
    const mover = createMover(vec(0, 0, 0))
    mover.velocity.z = -speed
    return { mover, step: createStepper({ brushes: [] }, settings) }
}

const steps = (settings: Settings, seconds: number): number =>
    Math.round((seconds * 1000) / steppingOf(settings).wallMs)

for (const preset of ['cs16', 'source', 'easy'] satisfies PresetId[]) {
    test(`${preset}: holding the key into the ramp keeps speed and height`, () => {
        const settings = clonePreset(preset)
        const { mover, step } = onLevelRamp(settings, 1000)
        const from = mover.position.y
        for (let i = 0; i < steps(settings, 3); i += 1) {
            step(mover, input(0, LEFT))
        }
        assert.ok(horizontalSpeed(mover.velocity) > 950, `kept ${horizontalSpeed(mover.velocity)}`)
        assert.ok(mover.position.y > from - 120, `height ${mover.position.y - from}`)
        assert.ok(mover.position.z < -2500, 'went along the ramp')
    })

    test(`${preset}: the ramp carries you exactly as far as your speed says`, () => {
        // Rounding once froze the hull against the face while the speed read 1000.
        const settings = clonePreset(preset)
        const { mover, step } = onLevelRamp(settings, 1000)
        const from = mover.position.z
        let expected = 0
        for (let i = 0; i < steps(settings, 3); i += 1) {
            step(mover, input(0, LEFT))
            expected += (-mover.velocity.z * steppingOf(settings).stepMs) / 1000
        }
        assert.ok(Math.abs(from - mover.position.z - expected) < 10, `${from - mover.position.z} of ${expected}`)
    })

    test(`${preset}: with no keys, the ramp drops you`, () => {
        const settings = clonePreset(preset)
        const { mover, step } = onLevelRamp(settings, 1000)
        const from = mover.position.y
        for (let i = 0; i < steps(settings, 2); i += 1) {
            step(mover, input(0, 0))
        }
        assert.ok(mover.position.y < from - 700)
    })
}

test('pressing forward on the ramp drops you, alone and with the strafe key', () => {
    for (const preset of ['cs16', 'source'] satisfies PresetId[]) {
        for (const keys of [FORWARD, FORWARD | LEFT]) {
            const settings = clonePreset(preset)
            const { mover, step } = onLevelRamp(settings, 1000)
            const from = mover.position.y
            for (let i = 0; i < steps(settings, 2); i += 1) {
                step(mover, input(0, keys))
            }
            assert.ok(mover.position.y < from - 700, `${preset} ${keys}: ${mover.position.y - from}`)
        }
    }
})

/** Turn the view one way for a second with a strafe key held, and return the speed after. */
const strafe = (settings: Settings, keys: number, turnDegPerS: number): number => {
    const { mover, step } = inTheAir(settings, 300)
    const n = steps(settings, 1)
    for (let i = 0; i < n; i += 1) {
        step(mover, input(degrees((turnDegPerS * i) / n), keys))
    }
    return horizontalSpeed(mover.velocity)
}

test('a correct strafe gains speed, the wrong key gains none, and a jerk of the view loses it', () => {
    for (const preset of ['cs16', 'source'] satisfies PresetId[]) {
        const settings = clonePreset(preset)
        const right = strafe(settings, LEFT, 90)
        assert.ok(right > 335, `left key, turning left: ${right}`)
        const wrong = strafe(settings, RIGHT, 90)
        assert.ok(wrong < 303, `right key, turning left: ${wrong}`)
        const { mover, step } = inTheAir(settings, 300)
        for (let i = 0; i < 8; i += 1) {
            step(mover, input(degrees(100), LEFT))
        }
        assert.ok(horizontalSpeed(mover.velocity) < 200, `a jerk of the view: ${horizontalSpeed(mover.velocity)}`)
        assert.ok(Math.abs(strafe(settings, FORWARD, 0) - 300) < 1, 'forward adds nothing at speed')
    }
})

test('no strafe beats the bound: 30 squared is added to the square of the speed, once a step', () => {
    const settings = clonePreset('cs16')
    const { mover, step } = inTheAir(settings, 300)
    for (let i = 0; i < 100; i += 1) {
        // The best there is: push exactly across the path.
        const heading = Math.atan2(-mover.velocity.x, -mover.velocity.z)
        step(mover, input(heading, LEFT))
    }
    const best = Math.sqrt(300 * 300 + 100 * 30 * 30)
    assert.ok(Math.abs(horizontalSpeed(mover.velocity) - best) < 0.5, `${horizontalSpeed(mover.velocity)} of ${best}`)
})

const gain = (fps: number, tied: boolean): number => {
    const settings = clonePreset('cs16')
    settings.clientFps = fps
    settings.faults.frameRatePhysics = tied
    settings.faults.wholeMilliseconds = tied
    const { mover, step } = inTheAir(settings, 300)
    for (let i = 0; i < steps(settings, 1); i += 1) {
        step(mover, input(Math.atan2(-mover.velocity.x, -mover.velocity.z), LEFT))
    }
    return horizontalSpeed(mover.velocity)
}

test('1.6: the frame rate is the physics rate, and the fault is a switch', () => {
    assert.ok(gain(100, true) > gain(50, true) + 30, 'twice the frames, more speed')
    assert.equal(gain(100, false), gain(50, false))
})

test('1.6: a step is whole milliseconds, so 144 frames a second plays slow', () => {
    const settings = clonePreset('cs16')
    const fallen = (): number => {
        const { mover, step } = inTheAir(settings, 0)
        for (let i = 0; i < steps(settings, 1); i += 1) {
            step(mover, input(0, 0))
        }
        return -mover.position.y
    }
    assert.ok(Math.abs(fallen() - 400) < 0.5, 'at 100 the clock is right')
    settings.clientFps = 144
    const slow = (144 * 6) / 1000
    assert.ok(Math.abs(fallen() - 400 * slow * slow) < 1, `fell ${fallen()}`)
    settings.faults.wholeMilliseconds = false
    assert.ok(Math.abs(fallen() - 400) < 1)
})

const FLOOR = { brushes: [boxBrush('floor', vec(-500, -10, -500), vec(500, 0, 500))] }

test('1.6: hopping above 300 cuts you to 240, and tires your legs', () => {
    const settings = clonePreset('cs16')
    const step = createStepper(FLOOR, settings)
    const mover = createMover(vec(0, 0, 0))
    step(mover, input(0, 0))
    assert.ok(mover.onGround)
    mover.velocity.z = -500
    step(mover, input(0, JUMP))
    assert.ok(Math.abs(horizontalSpeed(mover.velocity) - 240) < 0.5, `${horizontalSpeed(mover.velocity)}`)
    const first = mover.velocity.y
    mover.position.y = 0
    mover.velocity.y = 0
    mover.onGround = true
    step(mover, input(0, 0))
    step(mover, input(0, JUMP))
    assert.ok(mover.velocity.y < first * 0.8, 'the second jump is lower')

    settings.faults.hopSpeedCut = false
    settings.faults.jumpFatigue = false
    const free = createStepper(FLOOR, settings)
    const other = createMover(vec(0, 0, 0))
    free(other, input(0, 0))
    other.velocity.z = -500
    free(other, input(0, JUMP))
    assert.ok(horizontalSpeed(other.velocity) > 495)
})

const outcome = (fault: boolean): { events: Set<string>; caught: number } => {
    const events = new Set<string>()
    let caught = 0
    for (let offset = 0; offset < 60; offset += 1) {
        const settings = clonePreset('source')
        settings.faults.edgeBug = fault
        const step = createStepper(FLOOR, settings)
        const mover = createMover(vec(0, 60, -470 + offset))
        mover.velocity.z = -900
        mover.velocity.y = -900
        for (let i = 0; i < 12; i += 1) {
            step(mover, input(0, 0))
            events.add(mover.event)
            caught += Number(mover.event === 'edgebug' && mover.velocity.y > -20)
        }
    }
    return { events, caught }
}

test('edge bug: catch the last of a floor in a fall, and the fall is gone but you never landed', () => {
    assert.ok(outcome(true).caught > 0, 'some starts catch the edge')
    assert.ok(!outcome(false).events.has('edgebug'))
})

test('landing luck: the same drop onto a slope boosts or not by where the step ends', () => {
    const slope = { ...FLOOR.brushes[0], name: 'slope' }
    const n = vec(0, Math.cos(degrees(30)), -Math.sin(degrees(30)))
    const world = {
        brushes: [
            {
                name: slope.name,
                kind: 'platform' as const,
                min: vec(-9000, -9000, -9000),
                max: vec(9000, 9000, 9000),
                planes: [{ n, d: 0, kind: 'face' as const }],
            },
        ],
    }
    const speeds = (fault: boolean): number[] =>
        Array.from({ length: 60 }, (_, i) => {
            const settings = clonePreset('source')
            settings.faults.landingLuck = fault
            const step = createStepper(world, settings)
            const mover = createMover(vec(0, 200 + i * 0.25, 0))
            while (!mover.onGround && mover.velocity.y > -5000) {
                step(mover, input(0, 0))
                if (mover.event === 'none' && horizontalSpeed(mover.velocity) > 0) {
                    break
                }
            }
            return horizontalSpeed(mover.velocity)
        })
    const lucky = speeds(true)
    assert.ok(Math.min(...lucky) < 1 && Math.max(...lucky) > 100, `${Math.min(...lucky)}..${Math.max(...lucky)}`)
    assert.ok(Math.min(...speeds(false)) > 100, `fixed: ${Math.min(...speeds(false))}`)
})

/** Height gained in 2 seconds, looking straight along a level ramp. */
const climb = (quarter: boolean, airAccelerate: number): number => {
    const settings = clonePreset('source')
    settings.faults.quarterPush = quarter
    settings.faults.rampBug = false
    settings.difficulty.airAccelerate = airAccelerate
    settings.difficulty.tickHz = 64
    const { mover, step } = onLevelRamp(settings, 800)
    const from = mover.position.y
    for (let i = 0; i < 64 * 2; i += 1) {
        step(mover, input(0, LEFT))
    }
    return mover.position.y - from
}

test('the quarter push takes over half the climb at stock air 12, and none of it at 150', () => {
    assert.ok(climb(true, 12) < climb(false, 12) / 2, `with ${climb(true, 12)}, without ${climb(false, 12)}`)
    assert.ok(Math.abs(climb(true, 150) - climb(false, 150)) < 1)
})

test('the quarter push is only for a slow rise', () => {
    const settings = clonePreset('source')
    settings.difficulty.airAccelerate = 12
    settings.difficulty.tickHz = 64
    const gained = (rise: number): number => {
        const { mover, step } = onLevelRamp(settings, 800)
        mover.position.y += 2000
        mover.velocity = vec(0, rise, -800)
        // The first step finds out that it is rising. The second pushes.
        step(mover, input(0, 0))
        step(mover, input(0, LEFT))
        return Math.abs(mover.velocity.x)
    }
    // 12 x 250 / 64 is 47, over the limit of 30. A quarter of it is 11.7.
    assert.ok(Math.abs(gained(100) - 11.7) < 0.1, `${gained(100)}`)
    assert.ok(Math.abs(gained(400) - 30) < 0.1, `${gained(400)}`)
    assert.ok(Math.abs(gained(-100) - 30) < 0.1, `${gained(-100)}`)
})
