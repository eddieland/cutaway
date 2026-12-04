import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    FLAG_LIT,
    FLAG_SHADOWED,
    PATH_SAMPLES,
    PATH_WALKS,
    WALK_MAX_STEPS,
    buildRayTree,
    createWalkHit,
    packRayTree,
    rayTown,
    rayTownCamera,
    tracePixel,
    walkRay,
} from './ray-walk.ts'
import type { RayBoxes, RayTree, TracedPixel } from './ray-walk.ts'

const f = Math.fround

/** The nearest box by asking every box: what the tree's answer must equal. */
function bruteForce(boxes: RayBoxes, o: readonly number[], d: readonly number[]): { t: number; box: number } {
    let best = Infinity
    let found = -1
    for (let i = 0; i < boxes.count; i++) {
        let near = -Infinity
        let far = Infinity
        for (let a = 0; a < 3; a++) {
            const inv = f(1 / (d[a] ?? 1))
            const t0 = f(f((boxes.min[i * 3 + a] ?? 0) - (o[a] ?? 0)) * inv)
            const t1 = f(f((boxes.max[i * 3 + a] ?? 0) - (o[a] ?? 0)) * inv)
            near = Math.max(near, Math.min(t0, t1))
            far = Math.min(far, Math.max(t0, t1))
        }
        if (near <= far && far >= 0 && near < best) {
            best = Math.max(near, 0)
            found = i
        }
    }
    return { t: best, box: found }
}

const town = rayTown(1, 4096)
const tree: RayTree = buildRayTree(town.min, town.max, town.count)

test('the tree has one leaf a box, and every miss link points forwards', () => {
    assert.equal(tree.nodeCount, town.count * 2 - 1)
    const seen = new Uint8Array(town.count)
    for (let node = 0; node < tree.nodeCount; node++) {
        const box = tree.box[node] ?? -1
        if (box >= 0) {
            seen[box] = (seen[box] ?? 0) + 1
        }
        const miss = tree.miss[node] ?? 0
        assert.ok(miss > node && miss <= tree.nodeCount)
    }
    assert.ok(seen.every((times) => times === 1))
})

test('a walk finds the box that asking every box finds, in far fewer tests', () => {
    const camera = rayTownCamera(64, 64)
    const hit = createWalkHit()
    let tests = 0
    let hits = 0
    for (let py = 0; py < 64; py += 3) {
        for (let px = 0; px < 64; px += 3) {
            const u = f(f(f(px + 0.5) * f(2 / 64)) - 1)
            const v = f(1 - f(f(py + 0.5) * f(2 / 64)))
            const d = [0, 1, 2].map((a) =>
                f(f((camera.forward[a] ?? 0) + f((camera.right[a] ?? 0) * u)) + f((camera.up[a] ?? 0) * v)),
            )
            const [dx = 0, dy = 0, dz = 0] = d
            const found = walkRay(tree, ...camera.eye, dx, dy, dz, 1e9, false, WALK_MAX_STEPS, hit)
            const truth = bruteForce(town, camera.eye, d)
            assert.equal(found ? (tree.box[hit.node] ?? -1) : -1, truth.box)
            if (found) {
                assert.equal(hit.t, truth.t)
                hits += 1
            }
            assert.equal(hit.ranOut, false)
            tests += hit.tests
        }
    }
    assert.ok(hits > 300, `${hits} rays hit`)
    // 4,097 boxes; a ray asks a few dozen nodes.
    assert.ok(tests / 484 < 200, `${tests / 484} tests a ray`)
})

test('a shadow ray stops at the first box, and a walk cut short says so', () => {
    const hit = createWalkHit()
    const camera = rayTownCamera(64, 64)
    const [dx, dy, dz] = camera.forward
    assert.ok(walkRay(tree, ...camera.eye, dx, dy, dz, 1e9, false, WALK_MAX_STEPS, hit))
    const whole = hit.tests
    assert.ok(walkRay(tree, ...camera.eye, dx, dy, dz, 1e9, true, WALK_MAX_STEPS, hit))
    assert.ok(hit.tests <= whole)
    walkRay(tree, ...camera.eye, dx, dy, dz, 1e9, false, 3, hit)
    assert.deepEqual([hit.tests, hit.ranOut], [3, true])
})

test('the three modes: one walk, a second towards the sun, and a loop of walks', () => {
    const camera = rayTownCamera(96, 96)
    const pixel: TracedPixel = { box: -1, flag: 0, tests: 0, ranOut: 0 }
    let lit = 0
    let shadowed = 0
    let sky = 0
    let walks = 0
    for (let py = 0; py < 96; py += 2) {
        for (let px = 0; px < 96; px += 2) {
            tracePixel(tree, camera, px, py, 'first', pixel)
            const first = pixel.box
            tracePixel(tree, camera, px, py, 'shadow', pixel)
            assert.equal(pixel.box, first)
            lit += pixel.flag === FLAG_LIT ? 1 : 0
            shadowed += pixel.flag === FLAG_SHADOWED ? 1 : 0
            sky += pixel.box === -1 ? 1 : 0
            tracePixel(tree, camera, px, py, 'paths', pixel)
            assert.ok(pixel.flag <= PATH_SAMPLES * PATH_WALKS)
            // The first walk of a path is the camera's ray, so a pixel of sky has no hits at all.
            assert.equal(pixel.flag === 0, first === -1)
            walks += pixel.flag
        }
    }
    assert.equal(lit + shadowed + sky, 48 * 48)
    assert.ok(lit > 200 && shadowed > 100, `${lit} lit, ${shadowed} shadowed, ${sky} sky`)
    // Bounces go on: more walks hit than there are first hits.
    assert.ok(walks > (lit + shadowed) * PATH_SAMPLES, `${walks} walks hit`)
})

test('the packed tree is two texels a node, and reads back as the tree', () => {
    const { data, heightPx } = packRayTree(tree, 256)
    assert.ok(heightPx * 256 >= tree.nodeCount * 2)
    const node = 1234
    assert.equal(data[node * 8 + 3], tree.miss[node])
    assert.equal(data[node * 8 + 7], tree.box[node])
    assert.equal(data[node * 8 + 5], tree.bounds[node * 6 + 4])
})
