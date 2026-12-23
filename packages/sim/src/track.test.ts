import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    HALF_ROAD_M,
    LINE_POINTS,
    OPENING_CORNERS,
    alongAt,
    cornersFromStroke,
    decodeCorners,
    encodeCorners,
    layTrack,
    roomAt,
} from './track.ts'

const track = layTrack(OPENING_CORNERS)

test('the middle of the road has room on both sides, and the land beyond it none', () => {
    for (let i = 0; i < LINE_POINTS; i++) {
        const room = roomAt(track, track.line[i * 2] ?? 0, track.line[i * 2 + 1] ?? 0)
        assert.ok(room > HALF_ROAD_M - 0.8 && room <= HALF_ROAD_M + 0.01, `point ${i}: ${room}`)
    }
    assert.ok(roomAt(track, 0, 60) < 0)
})

test('the way round goes up by about as much as you move, once round', () => {
    let gained = 0
    for (let i = 0; i < LINE_POINTS; i++) {
        const j = (i + 1) % LINE_POINTS
        const here = alongAt(track, track.line[i * 2] ?? 0, track.line[i * 2 + 1] ?? 0)
        const next = alongAt(track, track.line[j * 2] ?? 0, track.line[j * 2 + 1] ?? 0)
        let step = next - here
        step -= Math.round(step / track.lengthM) * track.lengthM
        assert.ok(Math.abs(step) < 6, `point ${i}: ${step}`)
        gained += step
    }
    assert.ok(Math.abs(gained - track.lengthM) < 1)
})

test('a finger’s loop becomes a road; a scribble does not', () => {
    const loop: number[] = []
    for (let i = 0; i < 80; i++) {
        loop.push(Math.cos((i / 80) * Math.PI * 2) * 45, Math.sin((i / 80) * Math.PI * 2) * 28)
    }
    const corners = cornersFromStroke(loop)
    assert.ok(corners !== null)
    assert.ok(layTrack(corners).lengthM > 180)
    assert.equal(cornersFromStroke([0, 0, 1, 1, 2, 2]), null)
    assert.equal(cornersFromStroke(loop.map((v) => v * 0.1)), null)
})

test('a road survives being put in a link', () => {
    const back = decodeCorners(encodeCorners(OPENING_CORNERS))
    assert.ok(back !== null)
    assert.equal(back.length, OPENING_CORNERS.length)
    for (const [i, value] of back.entries()) {
        assert.ok(Math.abs(value - (OPENING_CORNERS[i] ?? 0)) < 0.2)
    }
    assert.equal(decodeCorners('no road at all!'), null)
    assert.equal(decodeCorners(''), null)
})
