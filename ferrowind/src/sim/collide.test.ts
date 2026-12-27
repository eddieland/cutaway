import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { CollisionWorld } from './collide.ts'
import {
    boxBrush,
    brushPolygons,
    buildCollision,
    makeTrace,
    obbBrush,
    prismBrush,
    traceBox,
    traceRay,
    wedgeBrush,
} from './collide.ts'
import type { Rng, Vec3 } from './math.ts'
import { rngInt, rngMake, rngNext, rngRange, v3, v3addScaled, v3copy, v3dot, v3set } from './math.ts'
import type { Brush } from './types.ts'
import { HULL_HEIGHT, HULL_RADIUS } from './types.ts'

// The distance a trace stops short of a surface and the depth a start may sit behind a surface and still count as
// outside (STOP_MARGIN and OVERLAP_DEPTH in sweep.ts). Repeated here on purpose: they are part of the behavior.
const EPS = 0.001
const OVERLAP_DEPTH = EPS / 8

const HULL_MINS = v3(-HULL_RADIUS, 0, -HULL_RADIUS)
const HULL_MAXS = v3(HULL_RADIUS, HULL_HEIGHT, HULL_RADIUS)
const HALF = v3(HULL_RADIUS, HULL_HEIGHT / 2, HULL_RADIUS)

function near(actual: number, expected: number, tolerance: number, what: string): void {
    assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: got ${actual}, expected ${expected} +- ${tolerance}`)
}

function nearVec(actual: Vec3, x: number, y: number, z: number, tolerance: number, what: string): void {
    near(actual.x, x, tolerance, `${what}.x`)
    near(actual.y, y, tolerance, `${what}.y`)
    near(actual.z, z, tolerance, `${what}.z`)
}

// ---- an independent reference: separating axes computed from the face polygons, never from the plane lists ------

/** A brush as its projections onto every axis that can separate it from an axis-aligned box. */
type Solid = { axes: number[]; faces: number } // nx, ny, nz, lo, hi per axis; the first `faces` are face normals

function solidOf(b: Brush): Solid {
    const polys = brushPolygons(b)
    const normals: number[] = []
    for (const poly of polys) {
        let nx = 0
        let ny = 0
        let nz = 0
        for (let i = 0; i < poly.length; i++) {
            const p = poly[i]
            const q = poly[(i + 1) % poly.length]
            nx += (p.y - q.y) * (p.z + q.z)
            ny += (p.z - q.z) * (p.x + q.x)
            nz += (p.x - q.x) * (p.y + q.y)
        }
        const len = Math.hypot(nx, ny, nz)
        normals.push(nx / len, ny / len, nz / len)
    }
    const faces = normals.length / 3
    normals.push(1, 0, 0, 0, 1, 0, 0, 0, 1)
    for (const poly of polys) {
        for (let i = 0; i < poly.length; i++) {
            const p = poly[i]
            const q = poly[(i + 1) % poly.length]
            const ex = q.x - p.x
            const ey = q.y - p.y
            const ez = q.z - p.z
            const crosses = [0, ez, -ey, -ez, 0, ex, ey, -ex, 0]
            for (let k = 0; k < 9; k += 3) {
                const len = Math.hypot(crosses[k], crosses[k + 1], crosses[k + 2])
                if (len > 1e-6) normals.push(crosses[k] / len, crosses[k + 1] / len, crosses[k + 2] / len)
            }
        }
    }
    const axes: number[] = []
    for (let k = 0; k < normals.length; k += 3) {
        let lo = Infinity
        let hi = -Infinity
        for (const poly of polys) {
            for (const p of poly) {
                const s = normals[k] * p.x + normals[k + 1] * p.y + normals[k + 2] * p.z
                lo = Math.min(lo, s)
                hi = Math.max(hi, s)
            }
        }
        axes.push(normals[k], normals[k + 1], normals[k + 2], lo, hi)
    }
    return { axes, faces }
}

/**
 * The widest gap between the brush and a box (center c, half extents h) along any separating axis. Positive: apart
 * by at least that much. Negative: they overlap. With h = 0 this is the distance of a point from the brush planes.
 */
function gapOf(s: Solid, c: Vec3, h: Vec3): number {
    const axes = s.axes
    let best = -Infinity
    for (let k = 0; k < axes.length; k += 5) {
        const nx = axes[k]
        const ny = axes[k + 1]
        const nz = axes[k + 2]
        const center = nx * c.x + ny * c.y + nz * c.z
        const reach = Math.abs(nx) * h.x + Math.abs(ny) * h.y + Math.abs(nz) * h.z
        const gap = Math.max(axes[k + 3] - center - reach, center - reach - axes[k + 4])
        if (gap > best) best = gap
    }
    return best
}

/** How far a point is outside the brush measured against its face planes alone, which is how a ray meets it. */
function planeGap(s: Solid, p: Vec3): number {
    let best = -Infinity
    for (let k = 0; k < s.faces * 5; k += 5) {
        best = Math.max(best, s.axes[k] * p.x + s.axes[k + 1] * p.y + s.axes[k + 2] * p.z - s.axes[k + 4])
    }
    return best
}

const hullCenter = v3()
/** gapOf for the player hull standing with its feet at pos. */
function hullGap(s: Solid, pos: Vec3): number {
    return gapOf(s, v3set(hullCenter, pos.x, pos.y + HULL_HEIGHT / 2, pos.z), HALF)
}

function minHullGap(solids: Solid[], pos: Vec3): number {
    let best = Infinity
    for (const s of solids) best = Math.min(best, hullGap(s, pos))
    return best
}

// ---- shapes ------------------------------------------------------------------------------------------------------

function checkFaces(b: Brush, faceCount: number, what: string): Vec3[][] {
    const polys = brushPolygons(b)
    assert.equal(polys.length, faceCount, `${what}: face count`)
    assert.equal(b.planes.length, faceCount * 4, `${what}: one plane per face, no edge planes`)
    for (let f = 0; f < polys.length; f++) {
        const poly = polys[f]
        const nx = b.planes[f * 4]
        const ny = b.planes[f * 4 + 1]
        const nz = b.planes[f * 4 + 2]
        near(Math.hypot(nx, ny, nz), 1, 1e-12, `${what}: unit normal`)
        assert.ok(poly.length >= 3)
        for (let i = 0; i < poly.length; i++) {
            const a = poly[i]
            const c = poly[(i + 1) % poly.length]
            const e = poly[(i + 2) % poly.length]
            near(nx * a.x + ny * a.y + nz * a.z, b.planes[f * 4 + 3], 1e-8, `${what}: vertex on its plane`)
            // Counter-clockwise seen from outside, and convex: every corner turns left around the outward normal.
            const turn =
                nx * ((c.y - a.y) * (e.z - c.z) - (c.z - a.z) * (e.y - c.y)) +
                ny * ((c.z - a.z) * (e.x - c.x) - (c.x - a.x) * (e.z - c.z)) +
                nz * ((c.x - a.x) * (e.y - c.y) - (c.y - a.y) * (e.x - c.x))
            assert.ok(turn > 1e-9, `${what}: face ${f} winds counter-clockwise seen from outside`)
            for (const m of [b.mins, b.maxs]) assert.ok(Number.isFinite(m.x + m.y + m.z))
            assert.ok(a.x >= b.mins.x && a.y >= b.mins.y && a.z >= b.mins.z, `${what}: vertex inside mins`)
            assert.ok(a.x <= b.maxs.x && a.y <= b.maxs.y && a.z <= b.maxs.z, `${what}: vertex inside maxs`)
        }
    }
    return polys
}

test('builders: planes, bounds and face polygons', () => {
    const box = boxBrush(-1, 0, 2, 3, 0.5, 7, 4, 2)
    const boxPolys = checkFaces(box, 6, 'box')
    assert.deepEqual(box.mins, v3(-1, 0, 2))
    assert.deepEqual(box.maxs, v3(3, 0.5, 7))
    assert.equal(box.mat, 4)
    assert.equal(box.flags, 2)
    for (const poly of boxPolys) {
        assert.equal(poly.length, 4)
        for (const p of poly) {
            // Exact corners, not corners within a tolerance: the renderer welds on them.
            assert.ok((p.x === -1 || p.x === 3) && (p.y === 0 || p.y === 0.5) && (p.z === 2 || p.z === 7))
        }
    }

    const turned = obbBrush(v3(10, 2, -4), v3(3, 1, 0.5), Math.PI / 6, 0, 0, 1)
    checkFaces(turned, 6, 'yawed box')
    const reachX = 3 * Math.cos(Math.PI / 6) + 0.5 * Math.sin(Math.PI / 6)
    const reachZ = 3 * Math.sin(Math.PI / 6) + 0.5 * Math.cos(Math.PI / 6)
    nearVec(turned.mins, 10 - reachX, 1, -4 - reachZ, 1e-9, 'yawed box mins')
    nearVec(turned.maxs, 10 + reachX, 3, -4 + reachZ, 1e-9, 'yawed box maxs')

    // Positive yaw turns left and positive pitch tips the -Z end up, as viewDir does.
    const beam = obbBrush(v3(0, 0, 0), v3(0.1, 0.1, 5), 0.4, 0.3, 0)
    const tipX = -Math.sin(0.4) * Math.cos(0.3) * 5
    const tipY = Math.sin(0.3) * 5
    const tipZ = -Math.cos(0.4) * Math.cos(0.3) * 5
    const zFace = [beam.planes[16], beam.planes[17], beam.planes[18]]
    near(zFace[0] * tipX + zFace[1] * tipY + zFace[2] * tipZ, -5, 1e-9, 'the -Z end points where viewDir points')
    checkFaces(obbBrush(v3(1, 2, 3), v3(1, 2, 0.5), 0.7, -0.4, 1.1), 6, 'tumbled box')

    // A quarter turn is still an axial brush: no stray 6e-17 in its normals.
    const quarter = obbBrush(v3(0, 1, 0), v3(2, 1, 0.5), Math.PI / 2, 0, 0)
    for (let p = 0; p < quarter.planes.length; p += 4) {
        const zeros = [quarter.planes[p], quarter.planes[p + 1], quarter.planes[p + 2]].filter((c) => c === 0)
        assert.equal(zeros.length, 2)
    }
    nearVec(quarter.mins, -0.5, 0, -2, 1e-12, 'quarter turn mins')
    nearVec(quarter.maxs, 0.5, 2, 2, 1e-12, 'quarter turn maxs')

    for (const dir of [0, 1, 2, 3] as const) {
        const wedge = wedgeBrush(0, 1, -2, 4, 3, 2, dir)
        const polys = checkFaces(wedge, 5, `wedge ${dir}`)
        assert.deepEqual(polys.map((p) => p.length).sort(), [3, 3, 4, 4, 4])
        assert.deepEqual(wedge.mins, v3(0, 1, -2))
        assert.deepEqual(wedge.maxs, v3(4, 3, 2))
        // The slope is the last plane, faces up and toward the low side.
        const slope = wedge.planes.slice(16, 19)
        assert.ok(slope[1] > 0)
        const low = dir === 0 ? -slope[0] : dir === 1 ? slope[0] : dir === 2 ? -slope[2] : slope[2]
        assert.ok(low > 0, `wedge ${dir} rises toward its direction`)
    }

    const hex: number[] = []
    for (let i = 0; i < 6; i++) hex.push(2 * Math.cos((i * Math.PI) / 3), 2 * Math.sin((i * Math.PI) / 3))
    const prism = prismBrush(hex, 0, 3, 2)
    checkFaces(prism, 8, 'hexagonal prism')
    const reversed: number[] = []
    for (let i = 5; i >= 0; i--) reversed.push(hex[i * 2], hex[i * 2 + 1])
    const mirrored = prismBrush(reversed, 0, 3)
    checkFaces(mirrored, 8, 'hexagonal prism, other winding')
    nearVec(prism.mins, -2, 0, -Math.sqrt(3), 1e-9, 'prism mins')
    nearVec(mirrored.maxs, 2, 3, Math.sqrt(3), 1e-9, 'prism maxs')

    assert.throws(() => boxBrush(0, 0, 0, 1, 0, 1), /empty/)
    assert.throws(() => wedgeBrush(0, 0, 0, 0, 1, 1, 0), /empty/)
    assert.throws(() => obbBrush(v3(), v3(1, 0, 1), 0, 0, 0), /empty/)
    assert.throws(() => prismBrush([0, 0, 2, 0, 1, 0.5, 2, 2, 0, 2], 0, 1), /convex/)
    assert.throws(() => prismBrush([0, 0, 1, 0], 0, 1), /three/)
})

test('edge planes live in the collision world only', () => {
    const brushes = [
        boxBrush(0, 0, 0, 1, 1, 1),
        obbBrush(v3(5, 1, 0), v3(1, 1, 1), Math.PI / 4, 0, 0),
        obbBrush(v3(9, 1, 0), v3(1, 1, 1), 0.5, 0.4, 0.3),
        wedgeBrush(12, 0, 0, 14, 1, 1, 0),
    ]
    const before = brushes.map((b) => b.planes.slice())
    const col = buildCollision(brushes)
    assert.equal(col.brushCount, 4)
    const faces = (i: number): number => (col.faceEnd[i] - col.planeStart[i]) / 4
    const edgePlanes = (i: number): number => (col.planeEnd[i] - col.faceEnd[i]) / 4
    assert.deepEqual([faces(0), faces(1), faces(2), faces(3)], [6, 6, 6, 5])
    assert.equal(edgePlanes(0), 0, 'an axial box needs none')
    assert.equal(edgePlanes(1), 4, 'a yawed box gets the four sideways axial planes')
    assert.equal(edgePlanes(2), 6 + 18, 'a tumbled box gets six axial planes and one per edge direction, axis and side')
    assert.equal(edgePlanes(3), 2, 'a wedge gets the plane at its toe and the plane at its crest')
    brushes.forEach((b, i) => {
        assert.deepEqual(b.planes, before[i], 'the brush itself is untouched')
        assert.equal(brushPolygons(b).length, b.planes.length / 4)
    })
    // Every edge plane touches its brush without cutting it.
    for (let i = 0; i < brushes.length; i++) {
        const polys = brushPolygons(brushes[i])
        for (let p = col.faceEnd[i]; p < col.planeEnd[i]; p += 4) {
            let reach = -Infinity
            for (const poly of polys) {
                for (const v of poly) {
                    reach = Math.max(reach, col.planes[p] * v.x + col.planes[p + 1] * v.y + col.planes[p + 2] * v.z)
                }
            }
            near(reach, col.planes[p + 3], 1e-7, `brush ${i} edge plane supports the brush`)
        }
    }
})

// ---- single traces -----------------------------------------------------------------------------------------------

test('rays against a box', () => {
    const col = buildCollision([boxBrush(-1, -1, -1, 1, 1, 1)])
    const tr = makeTrace()
    assert.deepEqual(tr, { fraction: 1, endpos: v3(), normal: v3(), startSolid: false, allSolid: false, brush: -1 })

    traceRay(col, tr, v3(-5, 0.25, 0.5), v3(5, 0.25, 0.5))
    near(tr.fraction, (4 - EPS) / 10, 1e-12, 'fraction')
    nearVec(tr.endpos, -1 - EPS, 0.25, 0.5, 1e-12, 'endpos')
    assert.deepEqual(tr.normal, v3(-1, 0, 0))
    assert.equal(tr.brush, 0)
    assert.equal(tr.startSolid, false)

    traceRay(col, tr, v3(0.8, 6, 0.9), v3(0.5, -4, 0.5))
    assert.deepEqual(tr.normal, v3(0, 1, 0))
    near(tr.endpos.y, 1 + EPS, 1e-12, 'stops a hair above the top')

    traceRay(col, tr, v3(-5, 1.5, 0), v3(5, 1.5, 0))
    assert.equal(tr.fraction, 1)
    assert.equal(tr.brush, -1)
    assert.deepEqual(tr.endpos, v3(5, 1.5, 0))
    assert.deepEqual(tr.normal, v3(0, 0, 0))

    // Starting inside: flagged, but free to leave.
    traceRay(col, tr, v3(0, 0, 0), v3(0, 5, 0))
    assert.equal(tr.startSolid, true)
    assert.equal(tr.allSolid, false)
    assert.equal(tr.fraction, 1)

    traceRay(col, tr, v3(0, 0, 0), v3(0.5, 0.5, -0.5))
    assert.equal(tr.startSolid, true)
    assert.equal(tr.allSolid, true)
    assert.equal(tr.fraction, 0)
    assert.equal(tr.brush, 0)
    assert.deepEqual(tr.endpos, v3(0, 0, 0))

    // The nearest of several is the one reported, whichever order the tree offers them in.
    const row = buildCollision([boxBrush(6, 0, 0, 7, 1, 1), boxBrush(2, 0, 0, 3, 1, 1), boxBrush(4, 0, 0, 5, 1, 1)])
    traceRay(row, tr, v3(0, 0.5, 0.5), v3(10, 0.5, 0.5))
    assert.equal(tr.brush, 1)
    traceRay(row, tr, v3(10, 0.5, 0.5), v3(0, 0.5, 0.5))
    assert.equal(tr.brush, 0)
    assert.deepEqual(tr.normal, v3(1, 0, 0))

    const empty = buildCollision([])
    traceRay(empty, tr, v3(0, 0, 0), v3(1, 2, 3))
    assert.equal(tr.fraction, 1)
    assert.deepEqual(tr.endpos, v3(1, 2, 3))
    // A brush with no volume is left out instead of swallowing the world.
    const broken: Brush = { planes: [1, 0, 0, 1, 0, 1, 0, 1], mins: v3(), maxs: v3(), mat: 0, flags: 0 }
    traceBox(buildCollision([broken]), tr, v3(0, 0, 0), v3(0, -5, 0), HULL_MINS, HULL_MAXS)
    assert.equal(tr.fraction, 1)
    assert.equal(tr.startSolid, false)
})

test('the box hull against boxes', () => {
    const col = buildCollision([boxBrush(-20, -1, -20, 20, 0, 20), boxBrush(3, 0, -5, 4, 4, 5)])
    const tr = makeTrace()

    traceBox(col, tr, v3(0, 5, 0), v3(0, -5, 0), HULL_MINS, HULL_MAXS)
    near(tr.endpos.y, EPS, 1e-12, 'feet rest a hair above the floor')
    assert.deepEqual(tr.normal, v3(0, 1, 0))
    assert.equal(tr.brush, 0)

    traceBox(col, tr, v3(0, 1, 0), v3(10, 1, 0), HULL_MINS, HULL_MAXS)
    near(tr.endpos.x, 3 - HULL_RADIUS - EPS, 1e-12, 'stops a hull radius short of the wall')
    assert.deepEqual(tr.normal, v3(-1, 0, 0))
    assert.equal(tr.brush, 1)

    // The hull is wider than a ray: it clips the end of the wall where its center line passes clear.
    traceBox(col, tr, v3(0, 1, 5.3), v3(10, 1, 5.3), HULL_MINS, HULL_MAXS)
    assert.equal(tr.brush, 1)
    traceRay(col, tr, v3(0, 1, 5.3), v3(10, 1, 5.3))
    assert.equal(tr.fraction, 1)
    traceBox(col, tr, v3(0, 1, 5.41), v3(10, 1, 5.41), HULL_MINS, HULL_MAXS)
    assert.equal(tr.fraction, 1)

    // An off-center box: the crouched hull fits under a beam the standing hull hits.
    const beam = buildCollision([boxBrush(-1, 1.2, 2, 1, 2, 3)])
    traceBox(beam, tr, v3(0, 0, 0), v3(0, 0, 6), HULL_MINS, HULL_MAXS)
    near(tr.endpos.z, 2 - HULL_RADIUS - EPS, 1e-12, 'standing hull hits the beam')
    traceBox(beam, tr, v3(0, 0, 0), v3(0, 0, 6), HULL_MINS, v3(HULL_RADIUS, 1, HULL_RADIUS))
    assert.equal(tr.fraction, 1)

    // start or end may be the trace's own endpos.
    v3set(tr.endpos, 0, 5, 0)
    traceBox(col, tr, tr.endpos, v3(0, -5, 0), HULL_MINS, HULL_MAXS)
    nearVec(tr.endpos, 0, EPS, 0, 1e-12, 'aliased start')
})

test('rotated boxes: true normals, and edge planes so the hull does not snag on corners', () => {
    // A square post turned 45 degrees: its corners point down the axes, sqrt(2) out.
    const tip = Math.SQRT2
    const col = buildCollision([obbBrush(v3(0, 2, 0), v3(1, 2, 1), Math.PI / 4, 0, 0)])
    const tr = makeTrace()
    const s = Math.SQRT1_2

    traceRay(col, tr, v3(-5, 1, 0.5), v3(5, 1, 0.5))
    nearVec(tr.normal, -s, 0, s, 1e-12, 'ray normal')
    near(tr.endpos.x, -(tip - 0.5) - EPS / s, 1e-9, 'ray stops on the slanted face')

    // Passing the corner with a centimeter to spare is a clean miss.
    const clear = tip + HULL_RADIUS + 0.01
    traceBox(col, tr, v3(-5, 0, clear), v3(5, 0, clear), HULL_MINS, HULL_MAXS)
    assert.equal(tr.fraction, 1, 'hull passes the corner')
    traceBox(col, tr, v3(clear, 0, 5), v3(clear, 0, -5), HULL_MINS, HULL_MAXS)
    assert.equal(tr.fraction, 1, 'hull passes the other corner')

    // A centimeter the other way it touches the slanted face first, where the true shapes meet.
    const graze = tip + HULL_RADIUS - 0.01
    traceBox(col, tr, v3(-5, 0, graze), v3(5, 0, graze), HULL_MINS, HULL_MAXS)
    nearVec(tr.normal, -s, 0, s, 1e-12, 'grazing normal')
    near(tr.endpos.x, -HULL_RADIUS - 0.01 - EPS / s, 1e-9, 'grazing contact point')

    // Dead on the corner the hull's flat side meets the edge: the contact normal is the edge plane, straight back.
    // Pushing only the slanted faces out by the hull would stop it 0.4 m early, against a corner that is not there.
    traceBox(col, tr, v3(-5, 0, 0), v3(5, 0, 0), HULL_MINS, HULL_MAXS)
    assert.deepEqual(tr.normal, v3(-1, 0, 0))
    near(tr.endpos.x, -tip - HULL_RADIUS - EPS, 1e-9, 'flat side against the corner edge')
    // A ray never sees an edge plane.
    traceRay(col, tr, v3(-5, 1, 0.001), v3(5, 1, 0.001))
    nearVec(tr.normal, -s, 0, s, 1e-12, 'ray normal at the corner')

    // A slab pitched up at the far end: a ray from above reads its top face, a hull lands on its nearest edge.
    const pitch = 0.3
    const slab = buildCollision([obbBrush(v3(0, 0, 0), v3(2, 0.25, 6), 0, pitch, 0)])
    traceRay(slab, tr, v3(0.3, 8, -1), v3(0.3, -8, -1))
    nearVec(tr.normal, 0, Math.cos(pitch), Math.sin(pitch), 1e-12, 'pitched slab normal')
    near(tr.endpos.y, (0.25 + Math.sin(pitch) + EPS) / Math.cos(pitch), 1e-9, 'ray height on the slab')
    traceBox(slab, tr, v3(0.3, 8, -1), v3(0.3, -8, -1), HULL_MINS, HULL_MAXS)
    nearVec(tr.normal, 0, Math.cos(pitch), Math.sin(pitch), 1e-12, 'hull lands on the top face')
    const landed = (0.25 + Math.sin(pitch) * (1 + HULL_RADIUS) + EPS) / Math.cos(pitch)
    near(tr.endpos.y, landed, 1e-9, 'the uphill edge of the hull touches first')
})

test('wedges and prisms', () => {
    // A ramp floating at y 1..3, rising toward +X over 4 m.
    const ramp = buildCollision([wedgeBrush(0, 1, 0, 4, 3, 2, 0)])
    const tr = makeTrace()
    const len = Math.hypot(1, 2)

    traceRay(ramp, tr, v3(2, 9, 1), v3(2, -9, 1))
    nearVec(tr.normal, -1 / len, 2 / len, 0, 1e-12, 'slope normal')
    near(tr.endpos.y, 2 + (EPS * len) / 2, 1e-9, 'ray lands halfway up')

    traceBox(ramp, tr, v3(2, 9, 1), v3(2, -9, 1), HULL_MINS, HULL_MAXS)
    nearVec(tr.normal, -1 / len, 2 / len, 0, 1e-12, 'hull lands on the slope')
    near(tr.endpos.y, 2 + HULL_RADIUS / 2 + (EPS * len) / 2, 1e-9, 'its uphill edge touches first')

    // Walking into the ramp from the low side meets the slope, not a wall.
    traceBox(ramp, tr, v3(-3, 1.5, 1), v3(3, 1.5, 1), HULL_MINS, HULL_MAXS)
    nearVec(tr.normal, -1 / len, 2 / len, 0, 1e-12, 'walking into the slope')
    near(tr.endpos.x, 1 - HULL_RADIUS - (EPS * len) / 1, 1e-9, 'contact where the slope reaches foot height')

    // Walking at the toe from the low side with the feet below it: the hull's flat front meets the toe's edge.
    // Without the edge plane there, the pushed-out slope would stop the hull 1.8 m short, against nothing.
    traceBox(ramp, tr, v3(-3, 0.1, 1), v3(3, 0.1, 1), HULL_MINS, HULL_MAXS)
    assert.deepEqual(tr.normal, v3(-1, 0, 0))
    near(tr.endpos.x, -HULL_RADIUS - EPS, 1e-9, 'flat front against the toe')
    // Dropping onto the crest with half the hull hanging over the back: the feet land on the crest's edge, not
    // on the slope continued into thin air 0.3 m above it.
    traceBox(ramp, tr, v3(4.2, 8, 1), v3(4.2, 0, 1), HULL_MINS, HULL_MAXS)
    assert.deepEqual(tr.normal, v3(0, 1, 0))
    near(tr.endpos.y, 3 + EPS, 1e-9, 'feet on the crest')
    // Crossing just in front of the toe is clear, and a hair closer really does clip it.
    traceBox(ramp, tr, v3(-0.41, 0.1, -3), v3(-0.41, 0.1, 5), HULL_MINS, HULL_MAXS)
    assert.equal(tr.fraction, 1, 'hull passes in front of the toe')
    traceBox(ramp, tr, v3(-0.39, 0.1, -3), v3(-0.39, 0.1, 5), HULL_MINS, HULL_MAXS)
    assert.deepEqual(tr.normal, v3(0, 0, -1))
    // Jumping at the crest from the high side: the back wall, and above the crest nothing.
    traceBox(ramp, tr, v3(8, 2, 1), v3(0, 2, 1), HULL_MINS, HULL_MAXS)
    assert.deepEqual(tr.normal, v3(1, 0, 0))
    near(tr.endpos.x, 4 + HULL_RADIUS + EPS, 1e-9, 'back wall')
    traceBox(ramp, tr, v3(8, 3.01, 1), v3(4.2, 3.01, 1), HULL_MINS, HULL_MAXS)
    assert.equal(tr.fraction, 1, 'over the crest')

    for (const dir of [1, 2, 3] as const) {
        const other = buildCollision([wedgeBrush(-2, 0, -2, 2, 2, 2, dir)])
        traceRay(other, tr, v3(0.5, 9, -0.5), v3(0.5, -9, -0.5))
        const h = dir === 1 ? 1 - 0.5 / 2 : dir === 2 ? 1 - 0.5 / 2 : 1 + 0.5 / 2
        near(tr.endpos.y, h + (EPS * len) / 2, 1e-9, `wedge ${dir} height`)
        assert.ok(tr.normal.y > 0.7)
    }

    // A hexagonal pillar with a corner pointing down +X.
    const hex: number[] = []
    for (let i = 0; i < 6; i++) hex.push(2 * Math.cos((i * Math.PI) / 3), 2 * Math.sin((i * Math.PI) / 3))
    const pillar = buildCollision([prismBrush(hex, 0, 4)])
    traceRay(pillar, tr, v3(0, 1, 9), v3(0, 1, -9))
    assert.deepEqual(tr.normal, v3(0, 0, 1))
    near(tr.endpos.z, Math.sqrt(3) + EPS, 1e-9, 'ray meets the flat side')
    traceRay(pillar, tr, v3(0.2, 9, 0.2), v3(0.2, -9, 0.2))
    near(tr.endpos.y, 4 + EPS, 1e-12, 'ray meets the cap')
    traceBox(pillar, tr, v3(2 + HULL_RADIUS + 0.01, 0, -6), v3(2 + HULL_RADIUS + 0.01, 0, 6), HULL_MINS, HULL_MAXS)
    assert.equal(tr.fraction, 1, 'hull passes the corner of the pillar')
    traceBox(pillar, tr, v3(2 + HULL_RADIUS - 0.01, 0, -6), v3(2 + HULL_RADIUS - 0.01, 0, 6), HULL_MINS, HULL_MAXS)
    nearVec(tr.normal, 0.5 * Math.sqrt(3), 0, -0.5, 1e-9, 'a hair closer and it meets the slanted side')
    // Straight at the corner: flat side against the pillar's edge, not against two slanted faces meeting 0.23 m
    // in front of it.
    traceBox(pillar, tr, v3(9, 0, 0), v3(0, 0, 0), HULL_MINS, HULL_MAXS)
    assert.deepEqual(tr.normal, v3(1, 0, 0))
    near(tr.endpos.x, 2 + HULL_RADIUS + EPS, 1e-9, 'flat side against the pillar corner')
})

test('a start flush against a surface is not a solid start', () => {
    const wallYaw = 0.5
    const brushes = [
        boxBrush(-20, -1, -20, 20, 0, 20),
        boxBrush(3, 0, -5, 4, 4, 5),
        obbBrush(v3(-8, 2, 0), v3(0.5, 2, 6), wallYaw, 0, 0),
    ]
    const col = buildCollision(brushes)
    const tr = makeTrace()

    // Feet exactly at floor height, as a spawn point would put them.
    const feet = v3(0, 0, 0)
    traceBox(col, tr, feet, feet, HULL_MINS, HULL_MAXS)
    assert.equal(tr.startSolid, false, 'standing still')
    assert.equal(tr.fraction, 1)
    traceBox(col, tr, feet, v3(1.5, 0, -1), HULL_MINS, HULL_MAXS)
    assert.equal(tr.startSolid, false, 'walking')
    assert.equal(tr.fraction, 1, 'walking along the floor is free')
    traceBox(col, tr, feet, v3(1.5, 2, -1), HULL_MINS, HULL_MAXS)
    assert.equal(tr.fraction, 1, 'jumping off the floor is free')
    traceBox(col, tr, feet, v3(0.5, -2, 0), HULL_MINS, HULL_MAXS)
    assert.equal(tr.startSolid, false, 'pressing down')
    assert.equal(tr.fraction, 0, 'the floor blocks at once')
    assert.deepEqual(tr.normal, v3(0, 1, 0))
    assert.deepEqual(tr.endpos, feet)

    // Flush with the floor and an axial wall at once.
    const corner = v3(3 - HULL_RADIUS, 0, 0)
    traceBox(col, tr, corner, v3(3 - HULL_RADIUS, 0, 3), HULL_MINS, HULL_MAXS)
    assert.equal(tr.startSolid, false)
    assert.equal(tr.fraction, 1, 'sliding along both')
    traceBox(col, tr, corner, v3(5, 0, 0), HULL_MINS, HULL_MAXS)
    assert.equal(tr.startSolid, false)
    assert.equal(tr.fraction, 0)
    assert.deepEqual(tr.normal, v3(-1, 0, 0))

    // Flush with a rotated wall, where "exactly on the plane" is only true to within rounding.
    const nx = Math.cos(wallYaw)
    const nz = -Math.sin(wallYaw)
    const reach = (Math.abs(nx) + Math.abs(nz)) * HULL_RADIUS
    for (const depth of [0, 1e-9, 1e-6, OVERLAP_DEPTH * 0.9]) {
        const off = 0.5 + reach - depth
        const flush = v3(-8 + nx * off, 0, nz * off)
        const along = v3(flush.x - nz * 2, 0, flush.z + nx * 2)
        traceBox(col, tr, flush, along, HULL_MINS, HULL_MAXS)
        assert.equal(tr.startSolid, false, `sunk ${depth}: not solid`)
        assert.equal(tr.fraction, 1, `sunk ${depth}: slides along the wall`)
        traceBox(col, tr, flush, v3(flush.x + nx, 1, flush.z + nz), HULL_MINS, HULL_MAXS)
        assert.equal(tr.fraction, 1, `sunk ${depth}: leaves the wall`)
        traceBox(col, tr, flush, v3(flush.x - nx, 0, flush.z - nz), HULL_MINS, HULL_MAXS)
        assert.equal(tr.startSolid, false)
        assert.equal(tr.fraction, 0, `sunk ${depth}: the wall blocks at once`)
        nearVec(tr.normal, nx, 0, nz, 1e-12, 'wall normal')
        assert.equal(tr.brush, 2)
    }
    // Properly inside is still reported.
    const sunk = v3(-8 + nx * (0.5 + reach - 0.01), 0.5, nz * (0.5 + reach - 0.01))
    traceBox(col, tr, sunk, sunk, HULL_MINS, HULL_MAXS)
    assert.equal(tr.startSolid, true)
    assert.equal(tr.allSolid, true)
    traceBox(col, tr, sunk, v3(sunk.x + nx, 0.5, sunk.z + nz), HULL_MINS, HULL_MAXS)
    assert.equal(tr.startSolid, true)
    assert.equal(tr.allSolid, false)
    assert.equal(tr.fraction, 1, 'a stuck hull can back out')

    // Inside the margins of the floor and the wall at once and pushing into both, the contact is the surface the
    // hull is furthest outside of, whichever brush the tree offers first.
    const onFloor = v3(3 - HULL_RADIUS - EPS * 0.5, EPS, 0)
    traceBox(col, tr, onFloor, v3(onFloor.x + 1, onFloor.y - 1, 0), HULL_MINS, HULL_MAXS)
    assert.equal(tr.fraction, 0)
    assert.deepEqual(tr.normal, v3(0, 1, 0))
    assert.equal(tr.brush, 0)
    const onWall = v3(3 - HULL_RADIUS - EPS, EPS * 0.5, 0)
    traceBox(col, tr, onWall, v3(onWall.x + 1, onWall.y - 1, 0), HULL_MINS, HULL_MAXS)
    assert.equal(tr.fraction, 0)
    assert.deepEqual(tr.normal, v3(-1, 0, 0))
    assert.equal(tr.brush, 1)

    // A ray starting exactly on a surface.
    traceRay(col, tr, v3(1, 0, 1), v3(2, 0, 1))
    assert.equal(tr.startSolid, false)
    assert.equal(tr.fraction, 1)
    traceRay(col, tr, v3(1, 0, 1), v3(1, -1, 1))
    assert.equal(tr.startSolid, false)
    assert.equal(tr.fraction, 0)
})

test('startSolid is reported even when another brush has already blocked the trace', () => {
    // A wall flush against the hull's front, and a shelf the hull starts halfway inside. The tree offers the wall
    // first when moving toward it; the shelf must still be looked at although nothing can beat a fraction of 0.
    const col = buildCollision([boxBrush(HULL_RADIUS, 0, -1, 2, 1, 1), boxBrush(0.2, 1.2, -1, 5, 1.6, 1)])
    const tr = makeTrace()
    traceBox(col, tr, v3(0, 0, 0), v3(10, 0, 0), HULL_MINS, HULL_MAXS)
    assert.equal(tr.fraction, 0)
    assert.equal(tr.brush, 0)
    assert.deepEqual(tr.normal, v3(-1, 0, 0))
    assert.equal(tr.startSolid, true)
    assert.equal(tr.allSolid, false)
    traceBox(col, tr, v3(0, 0, 0), v3(-1, 0, 0), HULL_MINS, HULL_MAXS)
    assert.equal(tr.fraction, 1)
    assert.equal(tr.startSolid, true)
    // Moving along both and staying inside the shelf: that is allSolid, and it names the shelf.
    traceBox(col, tr, v3(0, 0, 0), v3(0, 0, 0.5), HULL_MINS, HULL_MAXS)
    assert.equal(tr.allSolid, true)
    assert.equal(tr.fraction, 0)
    assert.equal(tr.brush, 1)
    assert.deepEqual(tr.normal, v3(0, 0, 0))
})

// ---- sliding -----------------------------------------------------------------------------------------------------

const slideTrace = makeTrace()
const slideEnd = v3()
const slideVel = v3()

/** A minimal slide: go, and on a hit drop the velocity into the surface and spend the time left. */
function slideMove(col: CollisionWorld, pos: Vec3, wish: Vec3, dt: number): void {
    v3copy(slideVel, wish)
    let timeLeft = dt
    for (let leg = 0; leg < 4 && timeLeft > 0; leg++) {
        v3addScaled(slideEnd, pos, slideVel, timeLeft)
        traceBox(col, slideTrace, pos, slideEnd, HULL_MINS, HULL_MAXS)
        assert.equal(slideTrace.startSolid, false, 'a slide never starts inside a brush')
        v3copy(pos, slideTrace.endpos)
        if (slideTrace.fraction >= 1) return
        timeLeft *= 1 - slideTrace.fraction
        const into = v3dot(slideVel, slideTrace.normal)
        assert.ok(into < 0, 'the hit surface faces the motion')
        v3addScaled(slideVel, slideVel, slideTrace.normal, -into * 1.001)
    }
}

test('sliding along a rotated wall never tunnels and never snags', () => {
    const yaw = 0.5
    // Along the wall (its local Z axis) and out of its face (its local X axis), for pitch and roll of zero.
    const tangent = v3(Math.sin(yaw), 0, Math.cos(yaw))
    const out = v3(Math.cos(yaw), 0, -Math.sin(yaw))
    const floor = boxBrush(-400, -1, -400, 400, 0, 400)

    const walls: { name: string; brushes: Brush[] }[] = []
    walls.push({ name: 'one piece', brushes: [obbBrush(v3(0, 2, 0), v3(0.15, 2, 150), yaw, 0, 0)] })
    // The same wall in 150 abutting pieces: every seam is a place to snag on.
    const pieces: Brush[] = []
    for (let i = -75; i < 75; i++) {
        const mid = (i + 0.5) * 2
        pieces.push(obbBrush(v3(tangent.x * mid, 2, tangent.z * mid), v3(0.15, 2, 1), yaw, 0, 0))
    }
    walls.push({ name: 'in pieces', brushes: pieces })

    for (const wall of walls) {
        const brushes = [floor, ...wall.brushes]
        const col = buildCollision(brushes)
        const solids = brushes.map(solidOf)
        for (const speed of [8, 40, 400]) {
            // Pushing into the wall at 50 degrees and into the floor, far faster than the wall is thick per tick.
            const wish = v3()
            v3addScaled(wish, wish, tangent, speed * Math.cos(0.87))
            v3addScaled(wish, wish, out, -speed * Math.sin(0.87))
            wish.y = -3
            const pos = v3(out.x * 3 - tangent.x * 140, 0.5, out.z * 3 - tangent.z * 140)
            const startAlong = v3dot(pos, tangent)
            const ticks = Math.min(1200, Math.floor(270 / ((speed * Math.cos(0.87)) / 120)))
            for (let tick = 0; tick < ticks; tick++) {
                slideMove(col, pos, wish, 1 / 120)
                const side = v3dot(pos, out)
                assert.ok(
                    side >= 0.15 + (Math.abs(out.x) + Math.abs(out.z)) * HULL_RADIUS + EPS * 0.99,
                    `${wall.name} at ${speed} m/s, tick ${tick}: the hull is in front of the wall (${side})`,
                )
                assert.ok(pos.y >= EPS * 0.99, 'and above the floor')
            }
            assert.ok(minHullGap(solids, pos) >= EPS * 0.99, 'clear of every brush at the end')
            // Once on the wall and the floor, all of the speed along the wall survives.
            const ideal = (ticks / 120) * speed * Math.cos(0.87)
            const made = v3dot(pos, tangent) - startAlong
            assert.ok(made > ideal * 0.97, `${wall.name} at ${speed} m/s: slid ${made} of ${ideal} m`)
            assert.ok(made < ideal * 1.0001)
        }
    }
})

test('walking a slope built from several brushes does not snag on the seams', () => {
    // Twenty slabs pitched 20 degrees, end to end: a ramp 40 m long whose top is one plane cut by 19 seams.
    const pitch = (20 * Math.PI) / 180
    const up = v3(0, Math.sin(pitch), -Math.cos(pitch)) // along the ramp, uphill
    const normal = v3(0, Math.cos(pitch), Math.sin(pitch))
    const brushes: Brush[] = []
    for (let i = 0; i < 20; i++) {
        const mid = (i + 0.5) * 2
        brushes.push(obbBrush(v3(0, up.y * mid, up.z * mid), v3(3, 0.2, 1), 0, pitch, 0))
    }
    const col = buildCollision(brushes)
    const solids = brushes.map(solidOf)
    const tr = makeTrace()

    for (const side of [0, 0.37]) {
        // Drop onto the low end, then walk uphill along the surface, as a ground move does after clipping the
        // velocity to the ground plane. No gravity: the next trace must not pull the hull into the surface.
        const pos = v3(side, 3, -1.5)
        traceBox(col, tr, pos, v3(side, -3, -1.5), HULL_MINS, HULL_MAXS)
        nearVec(tr.normal, normal.x, normal.y, normal.z, 1e-12, 'lands on the slope')
        v3copy(pos, tr.endpos)
        const startAlong = v3dot(pos, up)
        const wish = v3(up.x * 9, up.y * 9, up.z * 9)
        const ticks = 480
        for (let tick = 0; tick < ticks; tick++) {
            slideMove(col, pos, wish, 1 / 120)
            assert.ok(minHullGap(solids, pos) >= EPS * 0.99, `tick ${tick}: clear of the ramp`)
        }
        near(v3dot(pos, up) - startAlong, (ticks / 120) * 9, 1e-6, 'every tick moved the full distance')
    }

    // And a floor of abutting axial boxes, with gravity pressing down every tick.
    const tiles: Brush[] = []
    for (let x = -20; x < 20; x += 2) {
        for (let z = -4; z < 4; z += 2) tiles.push(boxBrush(x, -1, z, x + 2, 0, z + 2))
    }
    const tiled = buildCollision(tiles)
    const pos = v3(-19, EPS, 0.1)
    for (let tick = 0; tick < 480; tick++) slideMove(tiled, pos, v3(9, -4, 0.7), 1 / 120)
    near(pos.x, -19 + 4 * 9, 1e-6, 'crossed eighteen seams without losing a millimeter')
    // The push off the surface lifts the hull a few hundredths of a millimeter each tick and gravity puts it back.
    near(pos.y, EPS, 5e-5, 'and stayed on the floor')
})

// ---- random soup -------------------------------------------------------------------------------------------------

function randomBrush(rng: Rng, spread: number, height: number): Brush {
    const kind = rngInt(rng, 5)
    const x = rngRange(rng, -spread, spread)
    const y = rngRange(rng, 0, height)
    const z = rngRange(rng, -spread, spread)
    const hx = rngRange(rng, 0.3, 2.2)
    const hy = rngRange(rng, 0.3, 1.6)
    const hz = rngRange(rng, 0.3, 2.2)
    if (kind === 0) return boxBrush(x - hx, y - hy, z - hz, x + hx, y + hy, z + hz)
    if (kind === 1) return obbBrush(v3(x, y, z), v3(hx, hy, hz), rngRange(rng, -3.2, 3.2), 0, 0)
    if (kind === 2) {
        return obbBrush(
            v3(x, y, z),
            v3(hx, hy, hz),
            rngRange(rng, -3.2, 3.2),
            rngRange(rng, -1.2, 1.2),
            rngRange(rng, -1.2, 1.2),
        )
    }
    if (kind === 3) {
        const dir = [0, 1, 2, 3] as const
        return wedgeBrush(x - hx, y - hy, z - hz, x + hx, y + hy, z + hz, dir[rngInt(rng, 4)])
    }
    const corners = 3 + rngInt(rng, 5)
    const points: number[] = []
    for (let i = 0; i < corners; i++) {
        const angle = ((i + rngRange(rng, 0, 0.6)) / corners) * Math.PI * 2
        points.push(x + hx * Math.cos(angle), z + hz * Math.sin(angle))
    }
    return prismBrush(points, y - hy, y + hy)
}

function randomSoup(seed: number, count: number, spread: number, height: number): Brush[] {
    const rng = rngMake(seed)
    const brushes: Brush[] = []
    for (let i = 0; i < count; i++) brushes.push(randomBrush(rng, spread, height))
    return brushes
}

function randomDir(rng: Rng, out: Vec3): Vec3 {
    const y = rngRange(rng, -1, 1)
    const angle = rngRange(rng, 0, Math.PI * 2)
    const r = Math.sqrt(1 - y * y)
    return v3set(out, r * Math.cos(angle), y, r * Math.sin(angle))
}

test('10,000 chained hull traces through a brush soup: never inside, never through, never a phantom', () => {
    const spread = 9
    const brushes = randomSoup(20261223, 70, spread, 7)
    const col = buildCollision(brushes)
    const solids = brushes.map(solidOf)
    // One world per brush: the same sweep with no tree in the way, to prove the tree drops nothing.
    const alone = brushes.map((b) => buildCollision([b]))
    const rng = rngMake(77)
    const tr = makeTrace()
    const single = makeTrace()
    const pos = v3()
    const end = v3()
    const dir = v3()
    const sample = v3()

    const reseed = (): void => {
        do v3set(pos, rngRange(rng, -spread, spread), rngRange(rng, -1, 8), rngRange(rng, -spread, spread))
        while (minHullGap(solids, pos) < 0.01)
    }

    let hits = 0
    let blockedAtOnce = 0
    let kinds = 0
    reseed()
    for (let i = 0; i < 10000; i++) {
        const strayed = Math.abs(pos.x) > spread + 4 || Math.abs(pos.z) > spread + 4 || pos.y < -4 || pos.y > 12
        if (strayed || i % 250 === 249) reseed()
        // Mostly moves a player could make in a tick or a dash; some crawl, some do not move at all.
        const pick = rngNext(rng)
        const length = pick < 0.1 ? 0 : pick < 0.3 ? rngRange(rng, 1e-4, 0.05) : rngRange(rng, 0.05, 6)
        v3addScaled(end, pos, randomDir(rng, dir), length)

        traceBox(col, tr, pos, end, HULL_MINS, HULL_MAXS)
        assert.equal(tr.startSolid, false, `trace ${i}: the previous end was a valid start`)
        assert.equal(tr.allSolid, false)
        assert.ok(tr.fraction >= 0 && tr.fraction <= 1)

        // The tree must give exactly what testing every brush gives.
        let best = 1
        let bestBrush = -1
        for (let k = 0; k < alone.length; k++) {
            traceBox(alone[k], single, pos, end, HULL_MINS, HULL_MAXS)
            assert.equal(single.startSolid, false)
            if (single.fraction < best) {
                best = single.fraction
                bestBrush = k
            }
        }
        assert.equal(tr.fraction, best, `trace ${i}: same fraction as brute force`)
        if (best < 1 && tr.brush !== bestBrush) {
            // Two brushes at the very same fraction: either may be named, both must really be that close.
            traceBox(alone[tr.brush], single, pos, end, HULL_MINS, HULL_MAXS)
            assert.equal(single.fraction, best)
        }

        // Nowhere along the way, and not at the end, is the hull closer than the margin to any brush.
        const steps = Math.max(1, Math.ceil((length * tr.fraction) / 0.3))
        for (let k = 1; k <= steps; k++) {
            v3set(
                sample,
                pos.x + ((tr.endpos.x - pos.x) * k) / steps,
                pos.y + ((tr.endpos.y - pos.y) * k) / steps,
                pos.z + ((tr.endpos.z - pos.z) * k) / steps,
            )
            const gap = minHullGap(solids, sample)
            assert.ok(gap >= EPS * 0.999, `trace ${i}: ${gap} m from a brush at step ${k} of ${steps}`)
        }

        if (tr.fraction < 1) {
            hits++
            if (tr.fraction === 0) blockedAtOnce++
            kinds |= 1 << (brushes[tr.brush].planes.length / 4)
            near(Math.hypot(tr.normal.x, tr.normal.y, tr.normal.z), 1, 1e-12, 'unit normal')
            assert.ok(v3dot(tr.normal, dir) < 0, `trace ${i}: the normal faces the motion`)
            // No phantom: where it stopped, the true shapes are within the margin of each other. The separating
            // axes bound the true distance from below, and at a corner that distance is at most sqrt(3) margins.
            const gap = hullGap(solids[tr.brush], tr.endpos)
            assert.ok(gap <= EPS * 1.8, `trace ${i}: stopped ${gap} m from the brush it says it hit`)
        } else {
            assert.equal(tr.brush, -1)
            assert.deepEqual(tr.endpos, end)
        }
        v3copy(pos, tr.endpos)
    }
    assert.ok(hits > 2500, `the soup is dense enough to matter: ${hits} hits`)
    assert.ok(blockedAtOnce > 100, `resting contacts were exercised: ${blockedAtOnce}`)
    assert.ok(kinds > 64, 'several kinds of brush were hit')
})

test('10,000 rays through a brush soup agree with a plane-by-plane reference', () => {
    const spread = 9
    const brushes = randomSoup(4242, 70, spread, 7)
    const col = buildCollision(brushes)
    const solids = brushes.map(solidOf)
    const rng = rngMake(1234)
    const tr = makeTrace()
    const start = v3()
    const end = v3()
    const dir = v3()

    let hits = 0
    let solidStarts = 0
    for (let i = 0; i < 10000; i++) {
        // A start in the sliver between "flush" and "inside" of any brush has no single right answer: pick another.
        let ambiguous = false
        do {
            v3set(start, rngRange(rng, -spread, spread), rngRange(rng, -2, 9), rngRange(rng, -spread, spread))
            ambiguous = false
            for (const s of solids) {
                const depth = planeGap(s, start)
                if (depth > -2 * OVERLAP_DEPTH && depth < 2 * EPS) ambiguous = true
            }
        } while (ambiguous)
        const length = rngRange(rng, 0.5, 30)
        v3addScaled(end, start, randomDir(rng, dir), length)

        // Reference: the exact parameter at which the segment enters each brush it does not start in.
        let refT = Infinity
        let inside = false
        for (let k = 0; k < brushes.length; k++) {
            const planes = brushes[k].planes
            let enter = -Infinity
            let leave = Infinity
            let startsIn = true
            for (let p = 0; p < planes.length; p += 4) {
                const d1 = planes[p] * start.x + planes[p + 1] * start.y + planes[p + 2] * start.z - planes[p + 3]
                const rate = (planes[p] * dir.x + planes[p + 1] * dir.y + planes[p + 2] * dir.z) * length
                if (d1 > 0) startsIn = false
                if (rate < 0) enter = Math.max(enter, -d1 / rate)
                else if (rate > 0) leave = Math.min(leave, -d1 / rate)
                else if (d1 > 0) enter = Infinity
            }
            if (startsIn) inside = true
            else if (enter < leave && enter >= 0 && enter < refT) refT = enter
        }

        traceRay(col, tr, start, end)
        assert.equal(tr.startSolid, inside, `ray ${i}: startSolid`)
        if (inside) solidStarts++
        if (tr.allSolid) continue
        assert.ok(tr.fraction <= refT + 1e-12, `ray ${i}: never past the true hit`)
        if (refT < 1) assert.ok(tr.fraction < 1, `ray ${i}: a true hit is reported`)
        if (tr.fraction < 1) {
            hits++
            // It stopped exactly one margin outside the brush it names, measured along that brush's own planes.
            near(planeGap(solids[tr.brush], tr.endpos), EPS, 1e-9, `ray ${i}: one margin from the brush`)
            assert.ok(v3dot(tr.normal, dir) < 0)
            // And the normal is one of that brush's real faces.
            const planes = brushes[tr.brush].planes
            let real = false
            for (let p = 0; p < planes.length; p += 4) {
                const n = tr.normal
                if (planes[p] === n.x && planes[p + 1] === n.y && planes[p + 2] === n.z) real = true
            }
            assert.ok(real, `ray ${i}: the normal belongs to a face`)
        }
    }
    assert.ok(hits > 3000, `enough hits: ${hits}`)
    assert.ok(solidStarts > 300, `enough solid starts: ${solidStarts}`)
})

// ---- cost --------------------------------------------------------------------------------------------------------

test('a trace allocates nothing', () => {
    const col = buildCollision(randomSoup(99, 120, 20, 8))
    const tr = makeTrace()
    const rng = rngMake(9)
    const points: Vec3[] = []
    for (let i = 0; i < 2048; i++) {
        points.push(v3(rngRange(rng, -22, 22), rngRange(rng, -2, 10), rngRange(rng, -22, 22)))
    }
    const batch = (count: number): number => {
        let hits = 0
        for (let i = 0; i < count; i++) {
            const from = points[i & 2047]
            const to = points[(i * 7 + 1) & 2047]
            if ((i & 1) === 0) traceBox(col, tr, from, to, HULL_MINS, HULL_MAXS)
            else traceRay(col, tr, from, to)
            if (tr.brush >= 0) hits++
        }
        return hits
    }
    // Let the optimizer finish with the sweep first: interpreted code boxes every number it touches.
    assert.ok(batch(300000) > 100000)
    // One boxed number per trace would grow the heap by 1.6 MB a round, or trip a collection that shrinks it.
    // A clean round moves it by the few hundred bytes the measurement itself costs.
    let clean = 0
    const grown: number[] = []
    for (let round = 0; round < 7; round++) {
        const before = process.memoryUsage().heapUsed
        batch(100000)
        grown.push(process.memoryUsage().heapUsed - before)
        if (Math.abs(grown[round]) < 65536) clean++
    }
    assert.ok(clean >= 5, `heap growth in bytes over seven rounds of 100,000 traces: ${grown.join(', ')}`)
})

// ---- throughput --------------------------------------------------------------------------------------------------

test('throughput in a 300-brush level', () => {
    // A level-shaped soup: a tiled floor, then boxes, turned boxes, ramps and pillars standing on and above it.
    const rng = rngMake(300)
    const brushes: Brush[] = []
    for (let x = -60; x < 60; x += 30) {
        for (let z = -60; z < 60; z += 30) brushes.push(boxBrush(x, -1, z, x + 30, 0, z + 30))
    }
    while (brushes.length < 300) {
        const x = rngRange(rng, -56, 56)
        const z = rngRange(rng, -56, 56)
        const y = rngNext(rng) < 0.6 ? 0 : rngRange(rng, 2, 14)
        const hx = rngRange(rng, 0.5, 4)
        const hy = rngRange(rng, 0.25, 3)
        const hz = rngRange(rng, 0.5, 4)
        const pick = rngNext(rng)
        if (pick < 0.6) brushes.push(boxBrush(x - hx, y, z - hz, x + hx, y + hy * 2, z + hz))
        else if (pick < 0.8) brushes.push(obbBrush(v3(x, y + hy, z), v3(hx, hy, hz), rngRange(rng, 0, 3), 0, 0))
        else if (pick < 0.9) {
            brushes.push(wedgeBrush(x - hx, y, z - hz, x + hx, y + hy, z + hz, rngInt(rng, 2) === 0 ? 0 : 3))
        } else {
            const points: number[] = []
            for (let i = 0; i < 6; i++) points.push(x + hx * Math.cos(i * 1.0472), z + hx * Math.sin(i * 1.0472))
            brushes.push(prismBrush(points, y, y + hy * 2))
        }
    }
    assert.equal(brushes.length, 300)
    const col = buildCollision(brushes)
    assert.equal(col.nodeCount, 599)
    const tr = makeTrace()
    const a = v3()
    const b = v3()
    const dir = v3()

    const count = 200000
    const makeSet = (floorHugging: boolean, minLen: number, maxLen: number): Float64Array => {
        const set = new Float64Array(count * 6)
        for (let i = 0; i < count; i++) {
            // Starts are in the clear, as a player's always are.
            do {
                v3set(a, rngRange(rng, -58, 58), floorHugging ? EPS : rngRange(rng, 0.1, 16), rngRange(rng, -58, 58))
                traceBox(col, tr, a, a, HULL_MINS, HULL_MAXS)
            } while (tr.startSolid)
            randomDir(rng, dir)
            // On the ground the move runs along the floor, pressed into it by gravity.
            if (floorHugging) dir.y = -0.05
            v3addScaled(b, a, dir, rngRange(rng, minLen, maxLen))
            set.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6)
        }
        return set
    }
    const run = (set: Float64Array, ray: boolean): number => {
        let best = 0
        let hits = 0
        // Best of five passes: the first warms the optimizer up, the rest ride out scheduler noise.
        for (let pass = 0; pass < 5; pass++) {
            const t0 = performance.now()
            for (let i = 0; i < set.length; i += 6) {
                v3set(a, set[i], set[i + 1], set[i + 2])
                v3set(b, set[i + 3], set[i + 4], set[i + 5])
                if (ray) traceRay(col, tr, a, b)
                else traceBox(col, tr, a, b, HULL_MINS, HULL_MAXS)
                if (tr.fraction < 1) hits++
            }
            best = Math.max(best, count / ((performance.now() - t0) / 1000))
        }
        assert.ok(hits > 0)
        return best
    }

    const walk = run(makeSet(true, 0.02, 0.3), false)
    const fly = run(makeSet(false, 0.02, 0.3), false)
    const dash = run(makeSet(false, 2, 8), false)
    const shot = run(makeSet(false, 30, 90), true)
    const m = (perSecond: number): string => `${(perSecond / 1e6).toFixed(2)} M/s`
    console.log(
        `collide throughput, 300 brushes, tree depth ${col.stack.length - 4}: ` +
            `hull on the floor (one tick) ${m(walk)}, hull in the air (one tick) ${m(fly)}, ` +
            `hull 2-8 m ${m(dash)}, ray 30-90 m ${m(shot)}`,
    )
})
