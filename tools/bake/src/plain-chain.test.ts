import assert from 'node:assert/strict'
import { test } from 'node:test'

import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'

import { MAX_TRIANGLES } from './cluster-hierarchy.ts'
import { createHeightfieldRuler } from './heightfield-error.ts'
import { islandMesh } from './island.ts'
import { bakePlainChain } from './plain-chain.ts'

// A small island: the baked one's code at 48 cells a side, 4,608 triangles.
const mesh = islandMesh(48)
const chain = await bakePlainChain(mesh)

test('level 0 is the island itself, and each level after it has half the triangles of the one before', () => {
    assert.deepEqual(chain[0], { triangles: mesh.indices.length / 3, errorM: 0 })
    for (const [k, level] of chain.entries()) {
        const share = level.triangles / (chain[k - 1]?.triangles ?? level.triangles * 2)
        assert.ok(share > 0.45 && share < 0.55, `level ${k} has ${share.toFixed(2)} of the triangles of level ${k - 1}`)
    }
    // 4,608 halves six times, to 72, before the next would be under one cluster's worth of triangles.
    assert.equal(chain.length, 7)
    const last = chain.at(-1)?.triangles ?? 0
    assert.ok(last > MAX_TRIANGLES / 2 && last < MAX_TRIANGLES * 2, `the chain ends at ${last} triangles`)
})

test('every level below the island has an error, kept to a tenth of a millimeter, and the errors never fall', () => {
    for (const [k, level] of chain.entries()) {
        assert.equal(level.errorM > 0, k > 0, `level ${k} is off by ${level.errorM} m`)
        assert.ok(level.errorM >= (chain[k - 1]?.errorM ?? 0), `level ${k} has less error than the level before`)
        assert.ok(Math.abs(level.errorM * 1e4 - Math.round(level.errorM * 1e4)) < 1e-6)
    }
    // At 72 triangles the island is off by a fair part of its height, which at this size is 1.46 m from lowest
    // to highest.
    const last = chain.at(-1)?.errorM ?? 0
    assert.ok(last > 0.1 && last < 1.46, `the coarsest level is off by ${last} m`)
})

test('each error is the ruler on the level, and each level is made from the one before', async () => {
    await MeshoptSimplifier.ready
    const measure = createHeightfieldRuler(mesh.positions)
    let level = mesh.indices
    for (const [k, entry] of chain.entries()) {
        if (k === 0) {
            continue
        }
        const target = Math.floor(mesh.indices.length / 3 / 2 ** k) * 3
        level = MeshoptSimplifier.simplify(level, mesh.positions, 3, target, 1e9)[0]
        assert.equal(level.length / 3, entry.triangles)
        // To the tenth of a millimeter the table keeps.
        assert.ok(Math.abs(entry.errorM - measure(level)) <= 0.00005 + 1e-12, `level ${k}: ${entry.errorM} m`)
    }
})

test('the same island gives the same table', async () => {
    assert.deepEqual(await bakePlainChain(islandMesh(48)), chain)
})
