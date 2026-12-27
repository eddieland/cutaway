import assert from 'node:assert/strict'
import test from 'node:test'

import { createRider, dropIn, paceAt, stepRider } from '../src/core/rider.ts'
import type { Rider } from '../src/core/rider.ts'
import {
    ACROSS,
    Curve,
    DROPS,
    FACE,
    FINISH_M,
    GAPS,
    ROWS,
    SHAPES,
    createSlice,
    headingAt,
    sliceAt,
} from '../src/core/wave.ts'
import { MINDS, nearly, ride } from './bot.ts'

const mind = (name: string) => {
    const found = MINDS[name]
    assert.ok(found !== undefined, name)
    return found
}

test('holding on and looking ahead is enough to reach the end without a fall', () => {
    for (const name of ['holds the key, looks where it goes', 'keeps to the middle']) {
        const { home, falls, timeS } = ride(mind(name))
        assert.ok(home && falls.length === 0, `${name}: ${falls.join(', ')}`)
        assert.ok(timeS > 55 && timeS < 90, `${name}: ${timeS}`)
    }
})

test('nor does it hang on a hair: of a crowd with slightly different eyes, nearly all get home clean', () => {
    let clean = 0
    for (let person = 0; person < 16; person++) {
        const { home, falls } = ride(nearly(mind('keeps to the middle'), person))
        assert.ok(home, `person ${person}`)
        clean += falls.length === 0 ? 1 : 0
    }
    assert.ok(clean >= 13, `${clean} of 16`)
})

test('clumsy hands get home too, with a fall or more on the way', () => {
    const clumsy = mind('clumsy: late eyes, lets go now and then')
    let fallen = 0
    for (let person = 0; person < 12; person++) {
        const { home, falls } = ride((rider, hands, i) => clumsy(rider, hands, i + person * 37))
        assert.ok(home, `person ${person}`)
        fallen += falls.length
    }
    assert.ok(fallen >= 12, `${fallen} falls in 12 rides`)
})

test('hands off the keys, the wave wins', () => {
    assert.ok(!ride(mind('does nothing')).home)
})

test('the same hands ride the same wave twice', () => {
    const keeps = mind('keeps to the middle')
    assert.equal(ride(keeps).timeS, ride(keeps).timeS)
})

test('the rider never sinks into the wall and never flies off to nowhere', () => {
    const curve = new Curve()
    const slice = createSlice()
    ride(mind('keeps to the middle'), (rider) => {
        assert.ok(Number.isFinite(rider.x + rider.y + rider.z + rider.vx + rider.vy + rider.vz))
        assert.ok(rider.y > -1 && rider.y < 130)
        if (rider.contact === 1) {
            sliceAt(rider.x, rider.breakX, slice)
            curve.set(slice)
            const k = curve.nearest(rider.z, rider.y)
            const gap = Math.hypot(curve.zAt(k) - rider.z, curve.yAt(k) - rider.y)
            assert.ok(gap < 1.2 || rider.y < 1.2, `${gap} m off the water at ${rider.x}`)
        }
    })
})

/** Does the outside of the wave come through its inside? */
function crosses(curve: Curve): boolean {
    const side = (a: number, b: number, c: number): number =>
        ((curve.z[b] ?? 0) - (curve.z[a] ?? 0)) * ((curve.y[c] ?? 0) - (curve.y[a] ?? 0)) -
        ((curve.y[b] ?? 0) - (curve.y[a] ?? 0)) * ((curve.z[c] ?? 0) - (curve.z[a] ?? 0))
    for (let i = FACE; i < ACROSS - 1; i++) {
        for (let k = 0; k < FACE - 1; k++) {
            if (side(i, i + 1, k) * side(i, i + 1, k + 1) < 0 && side(k, k + 1, i) * side(k, k + 1, i + 1) < 0) {
                return true
            }
        }
    }
    return false
}

test('nowhere on the course does the roof pass through itself, whole or falling', () => {
    const slice = createSlice()
    const curve = new Curve()
    for (const ahead of [400, 60, 0, -20, -40, -60, -100]) {
        for (let x = 0; x <= FINISH_M; x += 10) {
            sliceAt(x, x - ahead, slice)
            curve.set(slice)
            assert.ok(!crosses(curve), `at ${x}, ${ahead} m ahead of the break`)
        }
    }
})

test('the break gains nothing where the wall runs across', () => {
    for (let x = 0; x < FINISH_M; x += 50) {
        const along = paceAt(x) * Math.hypot(1, headingAt(x))
        assert.ok(along > 47 && along < 59, `${along} m/s along the wall at ${x}`)
    }
})

test('whoever holds the key and looks along the wall stays on this side of it', () => {
    for (let person = 0; person < 12; person++) {
        assert.deepEqual(ride(nearly(mind('holds the key, looks where it goes'), person)).falls, [])
    }
})

test('whoever falls in again lands on the face, not on the back, also with eyes that look too far in', () => {
    const rider = createRider()
    for (const x of DROPS) {
        for (const off of [-0.2, 0, 0.1, 0.2, 0.35]) {
            dropIn(rider, x)
            let highest = 0
            for (let i = 0; i < 120 * 4; i++) {
                // The eyes find their way along the wall within two seconds.
                const yaw = 0.08 + headingAt(rider.x) + off * Math.max(0, 1 - i / 240)
                stepRider(rider, { side: 1, ahead: 0, yaw })
                if (i < 240 && rider.contact === 1) {
                    highest = Math.max(highest, rider.up)
                }
                assert.equal(rider.state, 'riding', `dropped at ${x}, eyes ${off} off, at ${rider.x}`)
            }
            assert.ok(highest < 1, `dropped at ${x}, eyes ${off} off: ${highest} of the way up`)
        }
    }
})

test('a fall puts the rider back in the air over water', () => {
    const rider = createRider()
    for (const x of DROPS) {
        dropIn(rider, x)
        assert.equal(rider.state, 'riding')
        for (let i = 0; i < 120 * 4 && rider.contact < 1; i++) {
            stepRider(rider, { side: 1, ahead: 0, yaw: 0 })
        }
        assert.equal(rider.contact, 1)
        assert.ok(rider.x < FINISH_M)
    }
})

/** Is there no water between the eyes and a point? */
function sees(eye: Rider, x: number, y: number, z: number): boolean {
    const curve = new Curve()
    const slice = createSlice()
    for (let i = 1; i < 60; i++) {
        const t = i / 60
        const at = { y: eye.y + 1.5 + (y - eye.y - 1.5) * t, z: eye.z + (z - eye.z) * t }
        sliceAt(eye.x + (x - eye.x) * t, eye.breakX, slice)
        curve.set(slice)
        const k = curve.nearest(at.z, at.y)
        const tz = curve.zAt(Math.floor(k) + 1) - curve.zAt(Math.floor(k))
        const ty = curve.yAt(Math.floor(k) + 1) - curve.yAt(Math.floor(k))
        // Behind the water: the solid side of the curve.
        if ((at.y - curve.yAt(k)) * tz - (at.z - curve.zAt(k)) * ty < 0) {
            return false
        }
    }
    return true
}

test('from two seconds before every gap one sees the next peak behind it', () => {
    const past: Rider[] = []
    ride(mind('keeps to the middle'), (rider) => {
        past.push({ ...rider })
    })
    const curve = new Curve()
    const slice = createSlice()
    for (const [from, to] of GAPS) {
        const edge = past.findIndex(({ x }) => x > from)
        for (const beforeS of [2, 1.5, 1, 0.5]) {
            const eye = past[edge - beforeS * 120]
            assert.ok(eye !== undefined)
            const seen = [0, 20, 40, 60].some((more) => {
                sliceAt(to + more, eye.breakX, slice)
                curve.set(slice)
                return [0.7, 0.85, 0.97].some((up) =>
                    sees(eye, to + more, curve.yAt(up * (FACE - 1)), curve.zAt(up * (FACE - 1)) - 1),
                )
            })
            assert.ok(seen, `the gap at ${from} is hidden ${beforeS} s before it`)
        }
    }
})

test('the stretches differ in size, in how steep they stand and in their curve', () => {
    const at = [100, 760, 1400, 2060, 3300, 3900].map((x) => {
        const slice = createSlice()
        sliceAt(x, -1e6, slice)
        return slice
    })
    const heights = at.map(({ heightM }) => heightM)
    assert.ok(Math.max(...heights) > 3 * Math.min(...heights), heights.join(', '))
    assert.ok(new Set(at.map(({ shape }) => shape)).size === SHAPES.length)
})

test('every curve starts at the foot and comes back down to the sea', () => {
    const curve = new Curve()
    for (const [shape, name] of SHAPES.entries()) {
        for (let row = 0; row < ROWS; row++) {
            const turnDeg = 6 + row * 4
            curve.set({ ...createSlice(), heightM: 1, turnDeg, shape, shape2: shape })
            assert.ok(Math.abs(curve.yAt(0)) < 1e-6, `${name} ${turnDeg}`)
            assert.ok(Math.max(...curve.y.subarray(0, FACE)) > 0.99, `${name} ${turnDeg}`)
            assert.ok(curve.yAt(ACROSS - 1.001) < 0.03, `${name} ${turnDeg}: ${curve.yAt(ACROSS - 1.001)}`)
        }
    }
})
