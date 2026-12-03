import assert from 'node:assert/strict'
import { test } from 'node:test'

import { TOWN_KINDS, scatterTown, streetCenterX, streetCenterZ } from './town.ts'

test('produces exactly the requested count', () => {
    for (const count of [500, 12_000, 50_000]) {
        const town = scatterTown(1, count)
        assert.equal(town.count, count)
        assert.equal(town.x.length, count)
        assert.equal(town.kindStart[TOWN_KINDS.length], count)
    }
})

test('same seed gives the same town; another seed does not', () => {
    const a = scatterTown(5, 20_000)
    const b = scatterTown(5, 20_000)
    const c = scatterTown(6, 20_000)
    assert.deepEqual(a.x, b.x)
    assert.deepEqual(a.z, b.z)
    assert.deepEqual(a.kind, b.kind)
    assert.notDeepEqual(a.x, c.x)
})

test('objects are sorted into one run per kind', () => {
    const town = scatterTown(2, 30_000)
    for (let k = 0; k < TOWN_KINDS.length; k++) {
        const start = town.kindStart[k] ?? 0
        const end = town.kindStart[k + 1] ?? 0
        assert.ok(end > start, `kind ${TOWN_KINDS[k]} is used`)
        for (let i = start; i < end; i++) {
            assert.equal(town.kind[i], k)
        }
    }
})

test('nothing is placed on a street', () => {
    const town = scatterTown(3, 50_000)
    const { layout } = town
    for (let i = 0; i < town.count; i++) {
        const localX = ((town.x[i] ?? 0) - layout.originX) % layout.pitchX
        const localZ = ((town.z[i] ?? 0) - layout.originZ) % layout.pitchZ
        assert.ok(localX >= -1e-3 && localX <= layout.blockW + 1e-3, `x of object ${i}`)
        assert.ok(localZ >= -1e-3 && localZ <= layout.blockD + 1e-3, `z of object ${i}`)
    }
})

test('street center lines sit between blocks', () => {
    const { layout } = scatterTown(1, 50_000)
    const x = streetCenterX(layout, 0)
    assert.ok(x > layout.originX + layout.blockW && x < layout.originX + layout.pitchX)
    const z = streetCenterZ(layout, 0)
    assert.ok(z > layout.originZ + layout.blockD && z < layout.originZ + layout.pitchZ)
})
