import assert from 'node:assert/strict'
import { test } from 'node:test'

import { SH_FLOATS, shAddSample, shIrradiance, sphereDirections } from './sh.ts'

const RAYS = 4096
const directions = sphereDirections(RAYS)

/** Project a light, given as a colour per direction, into twelve floats. */
function project(light: (x: number, y: number, z: number) => [number, number, number]): Float32Array {
    const sh = new Float32Array(SH_FLOATS)
    for (let i = 0; i < RAYS; i++) {
        const x = directions[i * 3] ?? 0
        const y = directions[i * 3 + 1] ?? 0
        const z = directions[i * 3 + 2] ?? 0
        const [r, g, b] = light(x, y, z)
        shAddSample(sh, 0, x, y, z, r, g, b, (4 * Math.PI) / RAYS)
    }
    return sh
}

/** The reference answer: add up the light over the hemisphere a normal faces, by brute force. Red only. */
function irradianceByHand(
    light: (x: number, y: number, z: number) => [number, number, number],
    nx: number,
    ny: number,
    nz: number,
): number {
    let sum = 0
    for (let i = 0; i < RAYS; i++) {
        const x = directions[i * 3] ?? 0
        const y = directions[i * 3 + 1] ?? 0
        const z = directions[i * 3 + 2] ?? 0
        sum += light(x, y, z)[0] * Math.max(0, x * nx + y * ny + z * nz)
    }
    return (sum * 4 * Math.PI) / RAYS
}

const NORMALS: [number, number, number][] = [
    [0, 1, 0],
    [0, -1, 0],
    [1, 0, 0],
    [0, 0, -1],
    [0.6, 0.64, 0.48],
    [-0.36, 0.48, -0.8],
]

/** Bright above, dark below, and leaning along x in green only: all of it is in the first two bands. */
function sky(x: number, y: number): [number, number, number] {
    return [0.5 + 0.5 * y, 0.5 + 0.3 * x, 0.2]
}

/**
 * A lamp overhead whose brightness falls off with the cosine: half the sphere lit, half black. Two bands cannot hold
 * the hard edge between the halves.
 */
function lamp(_x: number, y: number): [number, number, number] {
    return [Math.max(0, y), 0, 0]
}

test('the directions are unit vectors spread evenly: they sum to nothing', () => {
    const sum = [0, 0, 0]
    for (let i = 0; i < RAYS; i++) {
        const x = directions[i * 3] ?? 0
        const y = directions[i * 3 + 1] ?? 0
        const z = directions[i * 3 + 2] ?? 0
        assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-5)
        sum[0] = (sum[0] ?? 0) + x
        sum[1] = (sum[1] ?? 0) + y
        sum[2] = (sum[2] ?? 0) + z
    }
    for (const axis of sum) {
        assert.ok(Math.abs(axis) / RAYS < 1e-3)
    }
})

test('an even white sky gives pi on every normal, in every channel', () => {
    const sh = project(() => [1, 0.5, 0.25])
    const out = new Float32Array(3)
    for (const [nx, ny, nz] of NORMALS) {
        shIrradiance(sh, 0, nx, ny, nz, out)
        assert.ok(Math.abs((out[0] ?? 0) - Math.PI) < 1e-3)
        assert.ok(Math.abs((out[1] ?? 0) - Math.PI * 0.5) < 1e-3)
        assert.ok(Math.abs((out[2] ?? 0) - Math.PI * 0.25) < 1e-3)
    }
})

test('a sky that brightens steadily towards one side is reconstructed exactly', () => {
    const sh = project(sky)
    const out = new Float32Array(3)
    for (const [nx, ny, nz] of NORMALS) {
        shIrradiance(sh, 0, nx, ny, nz, out)
        // By hand: the constant part gives pi times it, the leaning part two thirds of pi times its slope.
        assert.ok(Math.abs((out[0] ?? 0) - (Math.PI * 0.5 + ((2 * Math.PI) / 3) * 0.5 * ny)) < 2e-3)
        assert.ok(Math.abs((out[1] ?? 0) - (Math.PI * 0.5 + ((2 * Math.PI) / 3) * 0.3 * nx)) < 2e-3)
        assert.ok(Math.abs((out[2] ?? 0) - Math.PI * 0.2) < 2e-3)
        assert.ok(Math.abs((out[0] ?? 0) - irradianceByHand(sky, nx, ny, nz)) < 5e-3)
    }
})

test('a broad lamp comes back within an eighth of its peak, and never negative', () => {
    const sh = project(lamp)
    const out = new Float32Array(3)
    const peak = irradianceByHand(lamp, 0, 1, 0)
    assert.ok(Math.abs(peak - (2 * Math.PI) / 3) < 1e-2)
    let worst = 0
    for (let i = 0; i < RAYS; i += 37) {
        const nx = directions[i * 3] ?? 0
        const ny = directions[i * 3 + 1] ?? 0
        const nz = directions[i * 3 + 2] ?? 0
        shIrradiance(sh, 0, nx, ny, nz, out)
        assert.ok((out[0] ?? 0) >= 0)
        worst = Math.max(worst, Math.abs((out[0] ?? 0) - irradianceByHand(lamp, nx, ny, nz)))
    }
    assert.ok(worst / peak < 0.13, `worst error ${(worst / peak).toFixed(3)} of the peak`)
    // And it is a real error, not a rounding one: the test would notice a third band arriving.
    assert.ok(worst / peak > 0.05)
})
