import assert from 'node:assert/strict'
import test from 'node:test'

import { createRider, dropIn, stepRider } from '../../../apps/lab/src/breaker/rider.ts'
import { ACROSS, Curve, DROPS, FACE, FINISH_M, ROWS, createSlice, sliceAt } from '../../../apps/lab/src/breaker/wave.ts'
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

test('every curve starts at the foot and comes back down to the sea', () => {
    const curve = new Curve()
    for (let row = 0; row < ROWS; row++) {
        curve.set({ heightM: 1, turnDeg: 6 + row * 4, footZ: 0, foam: 0 })
        assert.ok(Math.abs(curve.yAt(0)) < 1e-6)
        assert.ok(Math.max(...curve.y.subarray(0, FACE)) > 0.99)
        assert.ok(curve.yAt(ACROSS - 1.001) < 0.03)
    }
})
