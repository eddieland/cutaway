import assert from 'node:assert/strict'
import { test } from 'node:test'

import { FORWARD, JET, JUMP, LEFT, RIGHT, SKI } from '../core/move.ts'
import { makeCourse } from '../core/play.ts'
import { createRun, createRunner } from '../core/run.ts'
import type { Run } from '../core/run.ts'
import { clonePreset } from '../core/settings.ts'
import { createPad, layoutPad } from './pad.ts'
import type { Button, ButtonId, Pad, PadOptions, Screen } from './pad.ts'
import { createHands } from './steer.ts'

const NOTCH = { top: 0, right: 59, bottom: 21, left: 59 }
const NONE = { top: 0, right: 0, bottom: 0, left: 0 }
const SCREENS: Record<string, Screen> = {
    'small iPhone': { width: 375, height: 553, safe: NONE },
    'small iPhone, sideways': { width: 667, height: 331, safe: NONE },
    'large iPhone': { width: 440, height: 780, safe: { top: 0, right: 0, bottom: 34, left: 0 } },
    'large iPhone, sideways': { width: 956, height: 390, safe: NOTCH },
    Android: { width: 360, height: 660, safe: NONE },
    'Android, sideways': { width: 800, height: 310, safe: NONE },
}
const OPTIONS: PadOptions[] = [0.7, 1, 1.5].flatMap((size) =>
    [false, true].flatMap((skiing) => [false, true].map((oneThumb) => ({ size, skiing, oneThumb }))),
)
const SURF: PadOptions = { size: 1, skiing: false, oneThumb: false }
const SKIS: PadOptions = { size: 1, skiing: true, oneThumb: false }
const SIDEWAYS: Screen = { width: 844, height: 390, safe: NONE }

test('on every phone, size and mode, the buttons are on the glass, clear of the notch and of each other', () => {
    for (const [name, screen] of Object.entries(SCREENS)) {
        for (const options of OPTIONS) {
            const buttons = layoutPad(screen, options)
            const label = `${name} ${JSON.stringify(options)}`
            for (const { id, x, y, r } of buttons) {
                assert.ok(x - r >= screen.safe.left && x + r <= screen.width - screen.safe.right, `${label} ${id} x`)
                assert.ok(y - r >= screen.safe.top && y + r <= screen.height - screen.safe.bottom, `${label} ${id} y`)
                assert.ok(r >= 18, `${label} ${id} is ${r} small`)
            }
            for (const [i, a] of buttons.entries()) {
                for (const b of buttons.slice(i + 1)) {
                    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r, `${label}: ${a.id} over ${b.id}`)
                }
            }
        }
    }
})

test('each mode has the buttons it needs and no others', () => {
    const ids = (options: PadOptions): ButtonId[] => layoutPad(SIDEWAYS, options).map(({ id }) => id)
    assert.deepEqual(ids(SURF), ['menu', 'restart', 'left', 'right', 'jump'])
    assert.deepEqual(ids({ ...SURF, oneThumb: true }), ['menu', 'restart', 'jump'])
    assert.deepEqual(ids(SKIS), ['menu', 'restart', 'ski', 'jet', 'left', 'right'])
    assert.deepEqual(ids({ ...SKIS, oneThumb: true }), ['menu', 'restart', 'jet'])
})

const padWith = (options: PadOptions): { pad: Pad; at: (id: ButtonId) => Button } => {
    const buttons = layoutPad(SIDEWAYS, options)
    const pad = createPad()
    pad.setButtons(buttons)
    return {
        pad,
        at(id) {
            const button = buttons.find((one) => one.id === id)
            assert.ok(button)
            return button
        },
    }
}

test('a held button stays held while other fingers come, drag and go', () => {
    const { pad, at } = padWith(SURF)
    pad.down(1, at('left').x, at('left').y)
    pad.down(2, 600, 150)
    pad.move(2, 640, 160)
    assert.equal(pad.keys(), LEFT)
    assert.deepEqual(pad.takeDrag(), { x: 40, y: 10 })
    pad.down(3, at('jump').x, at('jump').y)
    assert.equal(pad.keys(), LEFT | JUMP)
    pad.up(2)
    pad.up(3)
    assert.equal(pad.keys(), LEFT)
    assert.deepEqual(pad.takeDrag(), { x: 0, y: 0 })
    pad.up(1)
    assert.equal(pad.keys(), 0)
})

test('a thumb slides from one strafe button to the other, turns nothing, and drifting off lets go of nothing', () => {
    const { pad, at } = padWith(SURF)
    pad.down(1, at('left').x, at('left').y)
    pad.move(1, at('right').x, at('right').y)
    assert.equal(pad.keys(), RIGHT)
    pad.move(1, at('right').x + 90, at('right').y - 90)
    assert.equal(pad.keys(), RIGHT)
    assert.deepEqual(pad.takeDrag(), { x: 0, y: 0 })
})

test('with a finger on each strafe button, the later one counts, and the first counts again after it', () => {
    const { pad, at } = padWith(SURF)
    pad.down(1, at('left').x, at('left').y)
    pad.down(2, at('right').x, at('right').y)
    assert.equal(pad.keys(), RIGHT)
    pad.up(2)
    assert.equal(pad.keys(), LEFT)
})

test('a drag that begins on the jump button jumps and turns', () => {
    const { pad, at } = padWith(SURF)
    pad.down(1, at('jump').x, at('jump').y)
    pad.move(1, at('jump').x - 200, at('jump').y)
    assert.equal(pad.keys(), JUMP)
    assert.deepEqual(pad.takeDrag(), { x: -200, y: 0 })
})

test('sliding from ski to jet never takes the skis off', () => {
    const { pad, at } = padWith(SKIS)
    pad.down(1, at('ski').x, at('ski').y)
    assert.equal(pad.keys(), SKI)
    pad.move(1, at('jet').x, at('jet').y)
    assert.equal(pad.keys(), SKI | JET)
})

test('a resting thumb between two buttons does not flicker, and one that lands just beside a button has it', () => {
    const { pad, at } = padWith(SURF)
    const { x, y, r } = at('left')
    pad.down(1, x, y - r * 1.2)
    assert.equal(pad.keys(), LEFT)
    pad.move(1, (x + at('right').x) / 2 + 2, (y + at('right').y) / 2)
    assert.equal(pad.keys(), LEFT)
    pad.down(2, x, y - r * 1.5)
    pad.move(2, x + 30, y - r * 1.5)
    assert.deepEqual(pad.takeDrag(), { x: 30, y: 0 }, 'further out, it turns the view')
})

test('a finger on the menu or restart button is not playing', () => {
    const { pad, at } = padWith({ ...SURF, oneThumb: true })
    pad.down(1, at('restart').x, at('restart').y)
    assert.equal(pad.touching(), false)
    pad.down(2, 400, 200)
    assert.equal(pad.touching(), true)
})

test('restart acts when let go on it, and not when the finger slid off', () => {
    const { pad, at } = padWith(SURF)
    pad.down(1, at('restart').x, at('restart').y)
    assert.equal(pad.keys(), 0)
    assert.equal(pad.up(1), 'restart')
    pad.down(1, at('restart').x, at('restart').y)
    pad.move(1, at('restart').x - 200, at('restart').y)
    assert.equal(pad.up(1), null)
    assert.equal(pad.up(1), null, 'a finger that is not there')
})

test('a lost lift is forgotten, and a button that goes away lets go', () => {
    const { pad, at } = padWith(SURF)
    pad.down(1, at('left').x, at('left').y)
    pad.down(2, 500, 100)
    pad.keepOnly(new Set([1]))
    pad.move(2, 700, 100)
    assert.deepEqual(pad.takeDrag(), { x: 0, y: 0 })
    assert.equal(pad.keys(), LEFT)
    pad.setButtons(layoutPad({ width: 390, height: 844, safe: NONE }, SURF))
    assert.equal(pad.keys(), LEFT, 'the phone turned')
    pad.setButtons([])
    assert.equal(pad.keys(), 0, 'a controller came')
})

/** Only touch: walk off, hold what the course asks for (or let the game pick it), and look along the ramp. */
const thumbs = (oneThumb: boolean): Run => {
    const settings = clonePreset('easy')
    const course = makeCourse('first-light', settings)
    const run = createRun(course, settings)
    const step = createRunner(course, settings)
    const hands = createHands()
    for (let i = 0; i < 60 * 128 && run.phase !== 'finished' && run.falls === 0; i += 1) {
        const beside = course.line[run.lineIndex]
        const side = course.line.slice(run.lineIndex).find((point) => point.side !== 0)?.side ?? 1
        const held = { keys: oneThumb ? 0 : side === 1 ? LEFT : RIGHT, touching: i < 10 }
        const yaw = Math.round((((beside?.heading ?? 0) - (side * 2 * Math.PI) / 180) / (2 * Math.PI)) * 65_536)
        step(run, { yaw: (yaw + 65_536) % 65_536, keys: hands.keysFor(run, held, oneThumb, 0) })
    }
    return run
}

test('holding the strafe button walks off the start and surfs the lesson, with no button for walking', () => {
    const run = thumbs(false)
    assert.equal(run.phase, 'finished')
    assert.equal(run.falls, 0)
})

test('with one thumb, a single tap starts, and the game holds the right key on every ramp', () => {
    const run = thumbs(true)
    assert.equal(run.phase, 'finished')
    assert.equal(run.falls, 0)
})

test('on the far face the game holds the other key, and on the crest of a ramp it does not start to walk', () => {
    const settings = clonePreset('easy')
    const course = makeCourse('first-light', settings)
    const run = createRun(course, settings)
    const hands = createHands()
    run.phase = 'running'
    run.placed = null
    run.lineIndex = 5
    const beside = course.line[5]
    assert.equal(beside?.side, 1)
    run.mover.onRamp = true
    run.mover.rampPiece = course.brushes[1] ?? null
    run.mover.rampNormal = { x: 0.8, y: 0.6, z: 0 }
    assert.equal(hands.keysFor(run, { keys: 0, touching: false }, true, 0), LEFT)
    run.mover.rampNormal = { x: -0.8, y: 0.6, z: 0 }
    assert.equal(hands.keysFor(run, { keys: 0, touching: false }, true, 0), RIGHT)
    run.mover.onRamp = false
    run.mover.onGround = true
    assert.equal(hands.keysFor(run, { keys: LEFT, touching: true }, false, 0), LEFT)
    assert.equal(hands.keysFor(run, { keys: 0, touching: false }, true, 0), LEFT)
})

test('after a fall back to the start, nothing moves until a finger is down again', () => {
    const settings = clonePreset('easy')
    const run = createRun(makeCourse('first-light', settings), settings)
    const hands = createHands()
    run.placed = null
    assert.equal(hands.keysFor(run, { keys: 0, touching: true }, true, 0), FORWARD)
    assert.equal(hands.keysFor(run, { keys: 0, touching: false }, true, 0), FORWARD, 'one tap is enough')
    assert.equal(hands.keysFor(run, { keys: JUMP, touching: true }, true, 0), FORWARD | JUMP)
    run.placed = 0
    assert.equal(hands.keysFor(run, { keys: 0, touching: false }, true, 0), 0)
    assert.equal(hands.keysFor(run, { keys: LEFT, touching: true }, false, 0), FORWARD)
})

test('nothing moves before the first touch, and skis go forward while a button is held', () => {
    const settings = clonePreset('easy')
    const run = createRun(makeCourse('first-light', settings), settings)
    assert.equal(createHands().keysFor(run, { keys: 0, touching: false }, true, 0), 0)
    assert.equal(createHands().keysFor(run, { keys: 0, touching: true }, false, 0), 0, 'only looking around')
    const ski = clonePreset('ski')
    const hills = createRun(makeCourse('open-hills', ski), ski)
    assert.equal(createHands().keysFor(hills, { keys: SKI, touching: true }, false, 0), SKI | FORWARD)
    const hands = createHands()
    hills.phase = 'running'
    assert.equal(hands.keysFor(hills, { keys: 0, touching: false }, true, 0), 0, 'slid over the line untouched')
    assert.equal(hands.keysFor(hills, { keys: 0, touching: true }, true, 0), SKI | FORWARD)
    hills.mover.velocity.z = -500
    const leaning = hands.keysFor(hills, { keys: 0, touching: true }, true, 0.3)
    assert.equal(leaning, SKI | FORWARD | LEFT, 'leans to the look')
    hills.placed = 0
    assert.equal(hands.keysFor(hills, { keys: 0, touching: false }, true, 0), SKI | FORWARD, 'back at a checkpoint')
})

test('Play walks off the start once, and after a fall nobody walks without a finger', () => {
    const run = createRun(makeCourse('first-light', clonePreset('easy')), clonePreset('easy'))
    const hands = createHands()
    const none = { keys: 0, touching: false }
    assert.equal(hands.keysFor(run, none, true, 0), 0)
    hands.go()
    assert.equal(hands.keysFor(run, none, true, 0), FORWARD)
    Object.assign(run, { phase: 'running', placed: null })
    hands.keysFor(run, none, true, 0)
    assert.ok(!hands.goes())
    Object.assign(run, { phase: 'ready', placed: 0 })
    assert.equal(hands.keysFor(run, none, true, 0), 0)
})
