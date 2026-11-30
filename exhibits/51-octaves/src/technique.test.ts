import assert from 'node:assert/strict'
import { test } from 'node:test'

import { fractalNoise2 } from '@cutaway/core'

import {
    BASE_AMPLITUDE_M,
    BASE_WAVELENGTH_M,
    BUILDING,
    BUSH,
    MAX_OCTAVES,
    NOTHING,
    fillOctave,
    meanSlope,
    octaveAmplitudeM,
    octaveWavelengthM,
    slopeAt,
    sumOctaves,
    whatFits,
} from './technique.ts'

const SIDE = 65
const SPACING_M = 2

function layers(seed: number, roughness: number, smooth: boolean): Float32Array[] {
    return Array.from({ length: MAX_OCTAVES }, (_, octave) => {
        const layer = new Float32Array(SIDE * SIDE)
        fillOctave(layer, SIDE, SPACING_M, seed, octave, roughness, smooth)
        return layer
    })
}

function terrain(seed: number, octaves: number, smooth = true): Float32Array {
    const out = new Float32Array(SIDE * SIDE)
    sumOctaves(layers(seed, 0.5, smooth), octaves, out)
    return out
}

test('each octave is half as wide and, at roughness 0.5, half as tall', () => {
    for (let o = 1; o < MAX_OCTAVES; o++) {
        assert.equal(octaveWavelengthM(o), octaveWavelengthM(o - 1) / 2)
        assert.equal(octaveAmplitudeM(o, 0.5), octaveAmplitudeM(o - 1, 0.5) / 2)
    }
    assert.equal(octaveAmplitudeM(0, 0.3), BASE_AMPLITUDE_M)
})

test('an octave stays inside its amplitude, and uses most of it', () => {
    layers(3, 0.5, true).forEach((layer, octave) => {
        const amplitude = octaveAmplitudeM(octave, 0.5)
        let low = Infinity
        let high = -Infinity
        for (const h of layer) {
            low = Math.min(low, h)
            high = Math.max(high, h)
        }
        assert.ok(low >= -amplitude && high <= amplitude, `octave ${octave}: ${low}..${high}`)
        // The widest octave has only two noise squares to work with, so it may not reach its extremes.
        assert.ok(high - low > amplitude * (octave === 0 ? 0.4 : 1.2), `octave ${octave} spans ${high - low}`)
    })
})

test('the terrain is exactly the sum of its layers', () => {
    const parts = layers(9, 0.5, true)
    const whole = new Float32Array(SIDE * SIDE)
    sumOctaves(parts, 4, whole)
    for (let p = 0; p < whole.length; p += 97) {
        const sum = parts[0]![p]! + parts[1]![p]! + parts[2]![p]! + parts[3]![p]!
        assert.ok(Math.abs(whole[p]! - sum) < 1e-5)
    }
})

test('the same seed gives the same terrain; another seed gives another', () => {
    assert.deepEqual(terrain(4, 6), terrain(4, 6))
    const a = terrain(4, 6)
    const b = terrain(5, 6)
    let close = 0
    for (let p = 0; p < a.length; p++) {
        close += Math.abs(a[p]! - b[p]!) < 0.05 ? 1 : 0
    }
    assert.ok(close < a.length * 0.05, `${close} of ${a.length} points agree`)
})

test('every added octave makes the ground rougher: steepness climbs with the count', () => {
    let previous = 0
    for (let octaves = 1; octaves <= MAX_OCTAVES; octaves++) {
        const slope = meanSlope(terrain(6, octaves), SIDE, SPACING_M)
        assert.ok(slope > previous, `${octaves} octaves: slope ${slope} after ${previous}`)
        previous = slope
    }
})

test('break it: one octave is half as steep as six, and unsmoothed hash is several times steeper', () => {
    const one = meanSlope(terrain(6, 1), SIDE, SPACING_M)
    const six = meanSlope(terrain(6, 6), SIDE, SPACING_M)
    const raw = meanSlope(terrain(6, 6, false), SIDE, SPACING_M)
    // Every octave is as steep as the others, so six together are about the square root of six times one.
    assert.ok(six > one * 2, `one octave ${one}, six ${six}`)
    assert.ok(raw > six * 3, `six octaves ${six}, unsmoothed ${raw}`)
})

test('slope is rise over run', () => {
    const side = 5
    const ramp = new Float32Array(side * side)
    for (let j = 0; j < side; j++) {
        for (let i = 0; i < side; i++) {
            ramp[j * side + i] = i * 3
        }
    }
    // 3 m up for every 2 m along x, flat along z; the same at the edges, where only one neighbour exists.
    assert.equal(slopeAt(ramp, side, 2, 2, 2), 1.5)
    assert.equal(slopeAt(ramp, side, 2, 0, 0), 1.5)
    assert.equal(slopeAt(ramp, side, 2, 4, 4), 1.5)
})

/** How many grid points allow nothing, a building, or a bush. */
function countFits(heights: Float32Array): number[] {
    const counts = [0, 0, 0]
    for (let j = 0; j < SIDE; j++) {
        for (let i = 0; i < SIDE; i++) {
            counts[whatFits(heights[j * SIDE + i]!, 0, slopeAt(heights, SIDE, SPACING_M, i, j))]! += 1
        }
    }
    return counts
}

test('the town follows the field: buildings on dry flat ground, bushes on slopes, nothing in the sea', () => {
    assert.equal(whatFits(-1, 0, 0), NOTHING)
    assert.equal(whatFits(0.2, 0, 0), NOTHING, 'the beach stays clear')
    assert.equal(whatFits(3, 0, 0.1), BUILDING)
    assert.equal(whatFits(3, 0, 0.5), BUSH)
    assert.equal(whatFits(3, 0, 2), NOTHING)

    const natural = countFits(terrain(6, 6))
    const blobs = countFits(terrain(6, 1))
    const noise = countFits(terrain(6, 6, false))
    assert.ok(natural[BUILDING]! > 100 && natural[BUSH]! > 100, `natural terrain: ${natural.join(', ')}`)
    assert.ok(blobs[BUILDING]! > natural[BUILDING]!, 'one octave is all building land')
    assert.ok(noise[BUILDING]! < natural[BUILDING]! * 0.1, `static has nowhere to build: ${noise.join(', ')}`)
})

test("the layers add up to core's fractalNoise2, which is how E52 asks for the same terrain a point at a time", () => {
    const whole = terrain(11, 6)
    for (let j = 0; j < SIDE; j += 7) {
        for (let i = 0; i < SIDE; i += 5) {
            const x = (i * SPACING_M) / BASE_WAVELENGTH_M
            const z = (j * SPACING_M) / BASE_WAVELENGTH_M
            const point = BASE_AMPLITUDE_M * fractalNoise2(11, x, z, 6, 0.5)
            assert.ok(
                Math.abs(whole[j * SIDE + i]! - point) < 1e-4,
                `(${i}, ${j}): ${whole[j * SIDE + i]} and ${point}`,
            )
        }
    }
})
