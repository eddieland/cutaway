import assert from 'node:assert/strict'
import { test } from 'node:test'

import { EdgeTable, createGroupMerger, folds, groupNeighbors, withoutFlaps } from './cluster-groups.ts'

/** A strip of `count` squares, each a "cluster" of two triangles that shares one edge with the next. */
function strip(count: number): { corners: Uint32Array }[] {
    return Array.from({ length: count }, (_, i) => {
        const [a, b, c, d] = [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 3]
        return { corners: new Uint32Array([a, b, c, c, b, d]) }
    })
}

test('an edge belongs to whoever claims it first, whichever way round it is named', () => {
    const edges = new EdgeTable(4)
    assert.equal(edges.has(3, 9), false)
    assert.equal(edges.claim(3, 9, 5), 5)
    assert.equal(edges.claim(9, 3, 6), 5)
    assert.ok(edges.has(9, 3) && edges.has(3, 9))
    assert.equal(edges.has(3, 8), false)
    edges.clear()
    assert.equal(edges.has(3, 9), false)
    assert.equal(edges.claim(9, 3, 6), 6)
})

test('an edge table holds every edge of its mesh, even when no two triangles share one', () => {
    const triangles = 400
    const edges = new EdgeTable(triangles)
    for (let e = 0; e < triangles * 3; e++) {
        assert.equal(edges.claim(e, e + 7, e), e)
    }
    for (let e = 0; e < triangles * 3; e++) {
        assert.equal(edges.claim(e + 7, e, -1), e)
    }
    assert.equal(edges.has(0, 1), false)
})

test('neighbors are grouped by eight, each cluster in one group, in a fixed order', () => {
    const clusters = strip(16)
    const groups = groupNeighbors(clusters, new EdgeTable(32), 8, 5, 12)
    assert.deepEqual(
        groups.map((group) => group.map((cluster) => clusters.indexOf(cluster))),
        [
            [0, 1, 2, 3, 4, 5, 6, 7],
            [8, 9, 10, 11, 12, 13, 14, 15],
        ],
    )
})

test('a group left under five joins a neighbor, up to twelve', () => {
    const clusters = strip(18)
    const groups = groupNeighbors(clusters, new EdgeTable(36), 8, 5, 12)
    // By eights the strip leaves a group of four in the middle. It joins the smaller of its two neighbors.
    assert.deepEqual(
        groups.map((group) => group.map((cluster) => clusters.indexOf(cluster))),
        [
            [0, 1, 2, 3, 4, 5, 6, 7],
            [8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
        ],
    )
})

test('clusters that share no edge are never grouped', () => {
    const apart = [0, 10, 20].map((v) => ({ corners: new Uint32Array([v, v + 1, v + 2]) }))
    assert.deepEqual(
        groupNeighbors(apart, new EdgeTable(3), 8, 5, 12).map((group) => group.length),
        [1, 1, 1],
    )
})

test('merging compacts a group to its own vertices, in the order its triangles name them', () => {
    const positions = new Float32Array(30).map((_, i) => i)
    const merge = createGroupMerger(positions)
    for (let again = 0; again < 2; again++) {
        const group = merge([new Uint32Array([7, 2, 9]), new Uint32Array([9, 2, 4])])
        assert.deepEqual([...group.toMesh], [7, 2, 9, 4])
        assert.deepEqual([...group.indices], [0, 1, 2, 2, 1, 3])
        assert.deepEqual([...group.positions], [21, 22, 23, 6, 7, 8, 27, 28, 29, 12, 13, 14])
    }
})

test('a flap, two triangles back to back, is taken out, and nothing else is', () => {
    const clean = new Uint32Array([0, 1, 2, 2, 1, 3])
    assert.equal(withoutFlaps(clean, 4), clean)
    assert.deepEqual([...withoutFlaps(new Uint32Array([0, 1, 2, 4, 1, 3, 2, 1, 0, 2, 1, 3]), 5)], [4, 1, 3, 2, 1, 3])
    // Three on the same vertices: a flap and one triangle of surface.
    assert.deepEqual([...withoutFlaps(new Uint32Array([0, 1, 2, 2, 1, 0, 1, 2, 0]), 3)], [1, 2, 0])
})

/** A square on four border vertices, mesh vertices 10 to 13, cut along one diagonal or the other. */
const square = {
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1]),
    toMesh: new Uint32Array([10, 11, 12, 13]),
}
const otherDiagonal = new Uint32Array([0, 1, 3, 1, 2, 3])
const allLocked = new Uint8Array([1, 1, 1, 1])

test('a result may join two border vertices by a new edge, once', () => {
    const edges = new EdgeTable(8)
    assert.equal(folds(square, otherDiagonal, allLocked, edges), false)
    assert.ok(edges.has(11, 13), 'the chord is recorded')
    // The group across that chord cannot make it too: the two would lie on each other.
    assert.equal(folds(square, otherDiagonal, allLocked, edges), true)
})

test('a result is refused a chord the level already has', () => {
    const edges = new EdgeTable(8)
    edges.claim(13, 11, 0)
    assert.equal(folds(square, otherDiagonal, allLocked, edges), true)
    // The same edge between vertices that are not both on the border is the group's own business.
    assert.equal(folds(square, otherDiagonal, new Uint8Array([1, 0, 1, 1]), edges), false)
})

test('a result is refused more triangles on an edge than a surface has', () => {
    const edges = new EdgeTable(8)
    // Three triangles on edge 0-2.
    assert.equal(folds(square, new Uint32Array([0, 1, 2, 0, 2, 3, 2, 0, 1]), new Uint8Array(4), edges), true)
    // Two on border edge 0-1, where the group had one.
    assert.equal(folds(square, new Uint32Array([0, 1, 2, 1, 0, 3]), allLocked, edges), true)
    assert.equal(folds(square, square.indices, allLocked, edges), false)
})
