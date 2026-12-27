import assert from 'node:assert/strict'
import { test } from 'node:test'

import { verticalFov } from './lens.ts'
import { createPace, LEAST } from './pace.ts'

/** Play a phone whose frame takes `fixedMs` plus time for its pixels, and never less than its screen's own beat. */
const phone = (seconds: number, fixedMs: number, pixelMs: (t: number) => number, beatMs = 1000 / 60): number[] => {
    const pace = createPace()
    const shares = [1]
    for (let t = 0; t < seconds * 1000; ) {
        const share = shares.at(-1) ?? 1
        const work = fixedMs + pixelMs(t / 1000) * share * share
        const ms = Math.max(1, Math.ceil(work / beatMs)) * beatMs
        t += ms
        const next = pace.frame(ms)
        if (next !== null) {
            shares.push(next)
        }
    }
    return shares
}

test('a fast phone stays sharp', () => {
    assert.deepEqual(phone(60, 4, () => 9), [1])
})

test('a slow phone settles at fewer pixels, and does not keep changing', () => {
    const shares = phone(120, 4, () => 19)
    const last = shares.at(-1) ?? 1
    assert.ok(last < 1 && last > LEAST * 0.99)
    assert.ok(shares.length <= 12, shares.join(' '))
})

test('a phone that was only hot for a while gets its sharpness back', () => {
    const shares = phone(180, 4, (t) => (t < 20 ? 24 : 8))
    assert.ok(Math.min(...shares) < 1)
    assert.equal(shares.at(-1), 1)
})

test('where the pixels are not what is slow, it stays sharp', () => {
    assert.equal(phone(120, 4, () => 5, 1000 / 30).at(-1), 1, 'low power mode')
    assert.equal(phone(120, 40, () => 1).at(-1), 1, 'a slow processor')
})

test('a phone far too slow for the game still gets all the help there is', () => {
    assert.equal(phone(240, 10, () => 400).at(-1)?.toFixed(3), LEAST.toFixed(3))
})

test('on any phone and any screen it ends about as quick as it can be, and never blurry for nothing', () => {
    for (const hz of [60, 90, 120]) {
        const beat = 1000 / hz
        const shown = (work: number): number => Math.ceil(work / beat - 1e-9) * beat
        for (let work = 14; work <= 70; work += 2) {
            const last = phone(90, 4, () => work - 4, beat).at(-1) ?? 1
            const now = shown(4 + (work - 4) * last * last)
            const least = shown(4 + (work - 4) * LEAST * LEAST)
            assert.ok(now <= Math.max(21, least * 1.08), `${hz} Hz, ${work} ms: ${now} at ${last}`)
            const sharp = shown(work)
            assert.ok(last === 1 || now < sharp, `${hz} Hz, ${work} ms: blurry for nothing`)
        }
    }
})

test('a phone that settled for slow frames gets help when it heats up', () => {
    const shares = phone(120, 4, (t) => (t < 40 ? 5 : 56), 1000 / 30)
    assert.ok((shares.at(-1) ?? 1) < 1)
})

test('a pause is not a slow frame', () => {
    const pace = createPace()
    for (let i = 0; i < 500; i += 1) {
        assert.equal(pace.frame(i % 10 === 0 ? 4000 : 16), null)
    }
})

const sideToSide = (vertical: number, aspect: number): number =>
    (Math.atan(Math.tan((vertical * Math.PI) / 360) * aspect) * 360) / Math.PI

test('the field of view fits a phone both ways up, and a monitor sees what it always did', () => {
    const upright = 440 / 796
    const sideways = 956 / 390
    assert.ok(sideToSide(verticalFov(95, upright, true), upright) >= 60)
    assert.ok(sideToSide(verticalFov(95, sideways, true), sideways) <= 118.01)
    for (const aspect of [upright, sideways]) {
        assert.ok(verticalFov(119, aspect, true) <= 112.01)
        assert.ok(verticalFov(110, aspect, true) > verticalFov(95, aspect, true) + 5, 'the slider widens')
    }
    assert.ok(Math.abs(sideToSide(verticalFov(95, 4 / 3, false), 4 / 3) - 95) < 1e-9)
})
