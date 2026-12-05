import assert from 'node:assert/strict'
import { test } from 'node:test'

import { fillHillDensity } from '@cutaway/core'

import {
    SAMPLES,
    SIZE_X,
    SIZE_Y,
    SIZE_Z,
    brush,
    createFacets,
    createNetMesh,
    fillField,
    pickSurface,
    sampleField,
    sampleIndex,
    surfaceNets,
    writeFacets,
} from './technique.ts'
import type { NetMesh } from './technique.ts'

const RADIUS = 15
const CENTER = [32, 24, 32] as const

/** A ball: density is how far inside the surface a sample is. */
function ballField(): Float32Array {
    const density = new Float32Array(SAMPLES)
    for (let y = 0; y < SIZE_Y; y++) {
        for (let z = 0; z < SIZE_Z; z++) {
            for (let x = 0; x < SIZE_X; x++) {
                density[sampleIndex(x, y, z)] = RADIUS - Math.hypot(x - CENTER[0], y - CENTER[1], z - CENTER[2])
            }
        }
    }
    const field = new Float32Array(SAMPLES)
    fillField(density, 0, field)
    return field
}

function hillField(seed: number): Float32Array {
    const density = new Float32Array(SAMPLES)
    fillHillDensity({ seed, volumetric: true, scale: 12 }, density)
    const field = new Float32Array(SAMPLES)
    fillField(density, 0, field)
    return field
}

function whole(field: Float32Array, slide: boolean): NetMesh {
    const net = createNetMesh(SIZE_X, SIZE_Y, SIZE_Z)
    surfaceNets(field, 0, 0, 0, SIZE_X, SIZE_Y, SIZE_Z, slide, net)
    return net
}

/**
 * The mesh's edges, each as it runs round its quads. `open` counts edges that some quad runs along one way and no
 * quad, or not as many, runs back along: holes. `pinched` counts edges that more than two quads share.
 */
function edgeCensus(net: NetMesh): { open: number; pinched: number } {
    const seen = new Map<number, number>()
    for (let q = 0; q < net.quadCount; q++) {
        for (let k = 0; k < 4; k++) {
            const a = net.quads[q * 4 + k] ?? 0
            const b = net.quads[q * 4 + ((k + 1) % 4)] ?? 0
            seen.set(a * 1_000_000 + b, (seen.get(a * 1_000_000 + b) ?? 0) + 1)
        }
    }
    let open = 0
    let pinched = 0
    for (const [key, times] of seen) {
        const a = Math.floor(key / 1_000_000)
        const b = key % 1_000_000
        open += seen.get(b * 1_000_000 + a) === times ? 0 : 1
        pinched += times > 1 ? 1 : 0
    }
    return { open, pinched }
}

/** The worst and the mean distance of a net's vertices from the ball's surface. */
function off(net: NetMesh): { worst: number; mean: number } {
    let worst = 0
    let sum = 0
    for (let v = 0; v < net.vertexCount; v++) {
        const [x = 0, y = 0, z = 0] = net.positions.subarray(v * 3, v * 3 + 3)
        const gap = Math.abs(Math.hypot(x - CENTER[0], y - CENTER[1], z - CENTER[2]) - RADIUS)
        worst = Math.max(worst, gap)
        sum += gap
    }
    return { worst, mean: sum / net.vertexCount }
}

test("a ball's vertices lie on the ball; left in the middles of their cells, they do not", () => {
    const field = ballField()
    const slid = whole(field, true)
    const centered = whole(field, false)
    assert.ok(off(slid).worst < 0.1, `slid: ${off(slid).worst}`)
    assert.ok(off(centered).worst > 0.5, `centered: ${off(centered).worst}`)
    // The mesh's own measure of the same thing, which knows only the field, agrees.
    assert.ok(Math.abs(slid.gapSum / slid.ownVertices - off(slid).mean) < 0.02)
    assert.ok(Math.abs(centered.gapSum / centered.ownVertices - off(centered).mean) < 0.05)
    assert.ok(centered.gapSum > slid.gapSum * 5)
})

test('one vertex for every crossed cell, and one quad for every crossed edge', () => {
    const field = hillField(1)
    const net = whole(field, true)
    let crossedCells = 0
    let crossedEdges = 0
    for (let z = 0; z < SIZE_Z; z++) {
        for (let y = 0; y < SIZE_Y; y++) {
            for (let x = 0; x < SIZE_X; x++) {
                const here = (field[sampleIndex(x, y, z)] ?? 0) > 0
                let solid = 0
                for (let c = 0; c < 8; c++) {
                    const cx = Math.min(SIZE_X - 1, x + (c & 1))
                    const cy = Math.min(SIZE_Y - 1, y + ((c >> 1) & 1))
                    const cz = Math.min(SIZE_Z - 1, z + (c >> 2))
                    solid += (field[sampleIndex(cx, cy, cz)] ?? 0) > 0 ? 1 : 0
                }
                crossedCells += solid > 0 && solid < 8 ? 1 : 0
                crossedEdges += x + 1 < SIZE_X && (field[sampleIndex(x + 1, y, z)] ?? 0) > 0 !== here ? 1 : 0
                crossedEdges += y + 1 < SIZE_Y && (field[sampleIndex(x, y + 1, z)] ?? 0) > 0 !== here ? 1 : 0
                crossedEdges += z + 1 < SIZE_Z && (field[sampleIndex(x, y, z + 1)] ?? 0) > 0 !== here ? 1 : 0
            }
        }
    }
    assert.equal(net.vertexCount, crossedCells)
    assert.equal(net.quadCount, crossedEdges)
    assert.ok(net.vertexCount > 20_000 && net.vertexCount < 60_000, `${net.vertexCount} vertices`)
})

test('the surface is closed: no edge is left open, on the ball or on the hill', () => {
    // On the ball every edge is shared by exactly two quads.
    assert.deepEqual(edgeCensus(whole(ballField(), true)), { open: 0, pinched: 0 })
    // On the hill a few cells are crossed by the surface twice, and have only the one vertex to give both sheets:
    // there, four quads share an edge. It is what one vertex a cell costs, and it leaves no hole.
    const hill = edgeCensus(whole(hillField(1), true))
    assert.equal(hill.open, 0)
    assert.ok(hill.pinched > 0 && hill.pinched < 400, `${hill.pinched} pinched edges`)
    assert.equal(edgeCensus(whole(hillField(2), false)).open, 0)
})

test('sixteen-sample boxes make the same mesh between them as one box does', () => {
    const field = hillField(3)
    const all = whole(field, true)
    const part = createNetMesh(16, 16, 16)
    let vertices = 0
    let quads = 0
    let gaps = 0
    for (let z = 0; z < SIZE_Z; z += 16) {
        for (let y = 0; y < SIZE_Y; y += 16) {
            for (let x = 0; x < SIZE_X; x += 16) {
                surfaceNets(field, x, y, z, x + 16, y + 16, z + 16, true, part)
                vertices += part.ownVertices
                quads += part.quadCount
                gaps += part.gapSum
            }
        }
    }
    assert.equal(vertices, all.vertexCount)
    assert.equal(quads, all.quadCount)
    assert.ok(Math.abs(gaps - all.gapSum) < 1e-3 * all.gapSum)
})

test('facets are two triangles a quad, and face out of the rock', () => {
    const field = ballField()
    const net = whole(field, true)
    const facets = createFacets(net.quadCount)
    writeFacets(net, facets)
    assert.equal(facets.vertices, net.quadCount * 6)
    for (let v = 0; v < facets.vertices; v += 3) {
        const [x = 0, y = 0, z = 0] = facets.position.subarray(v * 3, v * 3 + 3)
        const [nx = 0, ny = 0, nz = 0] = facets.normal.subarray(v * 3, v * 3 + 3)
        assert.ok((x - CENTER[0]) * nx + (y - CENTER[1]) * ny + (z - CENTER[2]) * nz > 0)
    }
})

test('a line of sight finds the rock, and the brush takes it away', () => {
    const density = new Float32Array(SAMPLES)
    for (let i = 0; i < SAMPLES; i++) {
        density[i] = 1
    }
    const field = new Float32Array(SAMPLES)
    fillField(density, 0, field)
    const hit = new Float32Array(3)
    const sight = Float32Array.of(32.3, 80, 32.3, 0, -1, 0)
    assert.ok(pickSurface(field, sight, 200, hit))
    // A block of rock with air all round it: the top is between the last two layers of samples.
    assert.ok((hit[1] ?? 0) > SIZE_Y - 2.5 && (hit[1] ?? 0) < SIZE_Y - 1, `${hit[1]}`)
    const box = new Int32Array(6)
    brush(density, hit[0] ?? 0, hit[1] ?? 0, hit[2] ?? 0, 4, -3, box)
    const [x0 = 0, y0 = 0, z0 = 0, x1 = 0, y1 = 0, z1 = 0] = box
    fillField(density, 0, field, x0, y0, z0, x1, y1, z1)
    assert.ok(sampleField(field, 32.3, (hit[1] ?? 0) - 1, 32.3) < 0)
    assert.ok(pickSurface(field, sight, 200, hit))
    assert.ok((hit[1] ?? 0) < SIZE_Y - 3)
    assert.ok(!pickSurface(field, Float32Array.of(-20, 80, -20, 0, 1, 0), 200, hit))
})
