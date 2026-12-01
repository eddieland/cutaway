import assert from 'node:assert/strict'
import { test } from 'node:test'

import { CROWD_POSE_STRIDE, crowdLayout, parseCrowd, poseVertex, toHalf, writeCrowd } from '@cutaway/core'
import type { CrowdAsset, CrowdClip } from '@cutaway/core'

import { SPACING_M, crowdReachM, frameOffset, layOutCrowd, pickCharacter, rowOf, unpackPoses } from './technique.ts'

const CLIPS: readonly CrowdClip[] = [
    { name: 'idle', firstFrame: 0, frames: 30, loop: true },
    { name: 'walk', firstFrame: 30, frames: 20, loop: true },
    { name: 'death', firstFrame: 50, frames: 24, loop: false },
]

test('a crowd is laid out the same for the same seed, and a smaller crowd is the middle of a larger', () => {
    const a = layOutCrowd(1, 3000, CLIPS, 30)
    const b = layOutCrowd(1, 3000, CLIPS, 30)
    assert.deepEqual(a.x, b.x)
    assert.deepEqual(a.clip, b.clip)
    assert.notDeepEqual(layOutCrowd(2, 3000, CLIPS, 30).phase, a.phase)
    // Clip, timing and facing are a hash of the character's number alone.
    const small = layOutCrowd(1, 500, CLIPS, 30)
    assert.deepEqual(small.clip, a.clip.subarray(0, 500))
    assert.deepEqual(small.phase, a.phase.subarray(0, 500))
})

test('everyone is on a looping clip, on their own beat, with room to stand', () => {
    const layout = layOutCrowd(3, 5000, CLIPS, 30)
    const perClip = [0, 0, 0]
    const beats = new Set<number>()
    for (let i = 0; i < layout.count; i++) {
        perClip[layout.clip[i]!]! += 1
        beats.add(Math.round(layout.phase[i]! * 1e6))
    }
    assert.equal(perClip[2], 0, 'nobody stands there dying')
    assert.ok(perClip[0]! > 2000 && perClip[1]! > 2000)
    assert.ok(beats.size > 4900, `${beats.size} different beats among 5,000`)
    // Jitter is half a spacing at most, so no two characters are closer than half a spacing.
    let nearest = Infinity
    for (let i = 0; i < 400; i++) {
        for (let j = i + 1; j < 400; j++) {
            nearest = Math.min(nearest, Math.hypot(layout.x[i]! - layout.x[j]!, layout.z[i]! - layout.z[j]!))
        }
    }
    assert.ok(nearest >= SPACING_M * 0.49, `nearest pair ${nearest} m apart`)
    // The first thousand are an oval round the middle, twice as wide as deep, of the size `crowdReachM` says.
    let furthestX = 0
    let furthestZ = 0
    for (let i = 0; i < 1000; i++) {
        furthestX = Math.max(furthestX, Math.abs(layout.x[i]!))
        furthestZ = Math.max(furthestZ, Math.abs(layout.z[i]!))
    }
    const reach = crowdReachM(1000)
    assert.ok(Math.abs(furthestZ - reach) < SPACING_M * 1.5, `${furthestZ} m deep, expected about ${reach}`)
    assert.ok(Math.abs(furthestX - reach * 2) < SPACING_M * 2.5, `${furthestX} m wide, expected about ${reach * 2}`)
})

test('a character reads rows of its own clip only, one after another, at its own tempo', () => {
    const layout = layOutCrowd(1, 100, CLIPS, 30)
    for (let i = 0; i < 100; i++) {
        const clip = CLIPS[layout.clip[i]!]!
        const seen = new Set<number>()
        let previous = rowOf(layout, CLIPS, i, 0)
        for (let step = 1; step <= 240; step++) {
            const row = rowOf(layout, CLIPS, i, step / 120)
            assert.ok(row >= clip.firstFrame && row < clip.firstFrame + clip.frames)
            const advance = (row - previous + clip.frames) % clip.frames
            assert.ok(advance === 0 || advance === 1, `character ${i} skipped from row ${previous} to ${row}`)
            previous = row
            seen.add(row)
        }
        // Two seconds at 0.85 to 1.15 of the authored speed covers every frame of a clip a second long or less.
        assert.equal(seen.size, clip.frames)
    }
})

test('picking finds the character under a point and nobody when the point is outside the crowd', () => {
    const layout = layOutCrowd(1, 2000, CLIPS, 30)
    for (const i of [0, 1, 777, 1999]) {
        assert.equal(pickCharacter(layout, 2000, layout.x[i]! + 0.1, layout.z[i]! - 0.1), i)
    }
    assert.equal(pickCharacter(layout, 2000, 500, 500), -1)
    // Only the characters on show can be picked.
    assert.equal(pickCharacter(layout, 100, layout.x[1999]!, layout.z[1999]!), -1)
})

function tinyAsset(): CrowdAsset {
    const bones = 2
    const frames = 3
    const poses = new Uint16Array(frames * bones * CROWD_POSE_STRIDE)
    for (let m = 0; m < frames * bones; m++) {
        // A quarter turn about y, and a move that depends on the frame and bone.
        poses.set(
            [0, 0, 1, m, 0, 1, 0, m * 0.5, -1, 0, 0, -m].map((value) => toHalf(value)),
            m * CROWD_POSE_STRIDE,
        )
    }
    const { bytes, ...offsets } = crowdLayout(0, 0, bones, frames)
    return parseCrowd(
        {
            source: 'test',
            file: '',
            texture: '',
            bytes: { bin: bytes, texture: 0 },
            vertexCount: 0,
            triangles: 0,
            sourceTriangles: 0,
            bones,
            boneNames: [],
            frames,
            fps: 30,
            clips: [],
            heightM: 1,
            offsets,
        },
        writeCrowd(new Float32Array(0), new Uint16Array(0), poses, bones).buffer,
    )
}

test('the unpacked matrices move a point exactly as the table does', () => {
    const asset = tinyAsset()
    const matrices = unpackPoses(asset)
    assert.equal(matrices.length, 3 * 2 * 16)
    const expected = new Float32Array(3)
    for (let frame = 0; frame < 3; frame++) {
        for (let bone = 0; bone < 2; bone++) {
            poseVertex(asset, frame, bone, 1, 2, 3, expected, 0)
            const m = frameOffset(asset, frame) + bone * 16
            // Column-major: element (row r, column c) is at c * 4 + r.
            const got = [0, 1, 2].map(
                (r) => matrices[m + r]! + matrices[m + 4 + r]! * 2 + matrices[m + 8 + r]! * 3 + matrices[m + 12 + r]!,
            )
            assert.deepEqual(got, [...expected])
            assert.deepEqual([...matrices.subarray(m + 12, m + 16)].at(-1), 1)
            assert.deepEqual([matrices[m + 3], matrices[m + 7], matrices[m + 11]], [0, 0, 0])
        }
    }
})
