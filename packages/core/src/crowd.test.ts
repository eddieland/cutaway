import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    CROWD_POSE_STRIDE,
    CROWD_VERTEX_FLOATS,
    crowdFrame,
    crowdLayout,
    fromHalf,
    parseCrowd,
    poseVertex,
    toHalf,
    writeCrowd,
} from './crowd.ts'
import type { CrowdManifest } from './crowd.ts'

test('half floats round-trip what a pose needs: rotations and a few metres, to a millimetre', () => {
    for (const value of [0, 1, -1, 0.5, 2, -0.25, 1024, 2 ** -14]) {
        assert.equal(fromHalf(toHalf(value)), value, String(value))
    }
    let worst = 0
    for (let i = 0; i < 20_000; i++) {
        const value = (i / 20_000 - 0.5) * 6
        worst = Math.max(worst, Math.abs(fromHalf(toHalf(value)) - value))
    }
    assert.ok(worst < 1e-3, `worst error ${worst}`)
    assert.equal(fromHalf(toHalf(1e9)), Infinity)
    assert.equal(toHalf(1e-12), 0)
    // The largest fraction rounds up into the next exponent.
    assert.equal(fromHalf(toHalf(1.999_99)), 2)
})

function manifestFor(vertexCount: number, triangles: number, bones: number, frames: number): CrowdManifest {
    const { bytes, ...offsets } = crowdLayout(vertexCount, triangles, bones, frames)
    return {
        source: 'test',
        file: 'crowd.bin',
        texture: 'crowd.png',
        bytes: { bin: bytes, texture: 0 },
        vertexCount,
        triangles,
        sourceTriangles: triangles,
        bones,
        boneNames: [],
        frames,
        fps: 30,
        clips: [],
        heightM: 1,
        offsets,
    }
}

test('a crowd file reads back as it was written, and a file of the wrong size is refused', () => {
    const vertices = Float32Array.from({ length: 5 * CROWD_VERTEX_FLOATS }, (_, i) => i * 0.5)
    // One triangle: six bytes of indices, so the poses must be moved up to a multiple of four.
    const indices = Uint16Array.from([0, 1, 2])
    const poses = Uint16Array.from({ length: 2 * 3 * CROWD_POSE_STRIDE }, (_, i) => i)
    const bytes = writeCrowd(vertices, indices, poses, 3)
    const manifest = manifestFor(5, 1, 3, 2)
    assert.equal(manifest.offsets.poses % 4, 0)
    const asset = parseCrowd(manifest, bytes.buffer)
    assert.deepEqual(asset.vertices, vertices)
    assert.deepEqual(asset.indices, indices)
    assert.deepEqual(asset.poses, poses)
    assert.throws(() => parseCrowd(manifestFor(5, 1, 3, 3), bytes.buffer), /bytes/u)
})

test('a looping clip wraps and a one-shot clip holds its last frame', () => {
    const loop = { name: 'walk', firstFrame: 10, frames: 32, loop: true }
    const once = { name: 'death', firstFrame: 42, frames: 24, loop: false }
    assert.equal(crowdFrame(loop, 0), 10)
    assert.equal(crowdFrame(loop, 0.5), 26)
    assert.equal(crowdFrame(loop, 0.999), 41)
    assert.equal(crowdFrame(loop, 1.25), 18)
    assert.equal(crowdFrame(loop, -0.25), 34)
    assert.equal(crowdFrame(once, 0), 42)
    assert.equal(crowdFrame(once, 1), 65)
    assert.equal(crowdFrame(once, 7), 65)
    assert.equal(crowdFrame(once, -1), 42)
})

test('posing a vertex applies the bone and frame it names', () => {
    const bones = 2
    const poses = new Uint16Array(2 * bones * CROWD_POSE_STRIDE)
    // Frame 1, bone 1: twice the size, moved 3 along y.
    const at = (bones + 1) * CROWD_POSE_STRIDE
    poses.set(
        [2, 0, 0, 0, 0, 2, 0, 3, 0, 0, 2, 0].map((value) => toHalf(value)),
        at,
    )
    const asset = parseCrowd(
        manifestFor(0, 0, bones, 2),
        writeCrowd(new Float32Array(0), new Uint16Array(0), poses, bones).buffer,
    )
    const out = new Float32Array(3)
    poseVertex(asset, 1, 1, 1, 1, 1, out, 0)
    assert.deepEqual([...out], [2, 5, 2])
    poseVertex(asset, 0, 0, 1, 1, 1, out, 0)
    assert.deepEqual([...out], [0, 0, 0])
})
