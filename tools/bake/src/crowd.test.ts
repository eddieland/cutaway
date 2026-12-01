import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { CROWD_POSE_STRIDE, CROWD_VERTEX_FLOATS, crowdFrame, fromHalf, parseCrowd, poseVertex } from '@cutaway/core'

import { CROWD_CLIPS, CROWD_TRIANGLES, bakeCrowd } from './crowd.ts'

const path = fileURLToPath(new URL('../../../assets/kaykit-skeletons/Skeleton_Minion.glb', import.meta.url))
const baked = await bakeCrowd(path, 'test', CROWD_CLIPS, CROWD_TRIANGLES)
const asset = parseCrowd(baked.manifest, baked.bin.buffer)
const { manifest, vertices, indices, poses } = asset

test('the character is simplified to about the triangles asked for, and every index and bone is in range', () => {
    assert.ok(
        manifest.triangles <= CROWD_TRIANGLES && manifest.triangles > CROWD_TRIANGLES * 0.8,
        `${manifest.triangles}`,
    )
    assert.ok(manifest.sourceTriangles > manifest.triangles * 10)
    for (const index of indices) {
        assert.ok(index < manifest.vertexCount)
    }
    // The rig has 41 joints; the ones that move no vertex (IK handles) are not baked.
    assert.ok(manifest.bones >= 15 && manifest.bones <= 24, `${manifest.bones} bones`)
    assert.equal(manifest.boneNames.length, manifest.bones)
    for (let v = 0; v < manifest.vertexCount; v++) {
        const at = v * CROWD_VERTEX_FLOATS
        const normal = Math.hypot(vertices[at + 3] ?? 0, vertices[at + 4] ?? 0, vertices[at + 5] ?? 0)
        assert.ok(Math.abs(normal - 1) < 1e-3, `vertex ${v}: normal of length ${normal}`)
        assert.ok((vertices[at + 8] ?? -1) < manifest.bones && (vertices[at + 9] ?? -1) < manifest.bones)
        const weight = vertices[at + 10] ?? -1
        assert.ok(weight >= 0.5 && weight <= 1, `vertex ${v}: first bone's weight ${weight}`)
    }
})

test('clips fill the pose table end to end, at the frame counts the keys give', () => {
    let next = 0
    for (const clip of manifest.clips) {
        assert.equal(clip.firstFrame, next, clip.name)
        next += clip.frames
    }
    assert.equal(next, manifest.frames)
    assert.equal(poses.length, manifest.frames * manifest.bones * CROWD_POSE_STRIDE)
    const walk = manifest.clips.find((clip) => clip.name === 'Walking_A')
    // 33 keys at 30 a second; the last repeats the first.
    assert.equal(walk?.frames, 32)
    assert.equal(manifest.clips.find((clip) => clip.name === 'Death_A')?.loop, false)
})

test('every bone matrix in every frame is a rotation and a move: no stretch, no skew', () => {
    // But for Spawn_Ground, the last clip, which its author scales up from nothing.
    const spawn = manifest.clips.at(-1)
    assert.ok(spawn?.name === 'Spawn_Ground')
    const end = spawn.firstFrame * manifest.bones * CROWD_POSE_STRIDE
    let worst = 0
    for (let at = 0; at < end; at += CROWD_POSE_STRIDE) {
        const m = Array.from({ length: 12 }, (_, k) => fromHalf(poses[at + k] ?? 0))
        const rows = [0, 4, 8].map((r) => [m[r] ?? 0, m[r + 1] ?? 0, m[r + 2] ?? 0] as const)
        for (const [i, row] of rows.entries()) {
            worst = Math.max(worst, Math.abs(Math.hypot(...row) - 1))
            const other = rows[(i + 1) % 3] ?? row
            worst = Math.max(worst, Math.abs(row[0] * other[0] + row[1] * other[1] + row[2] * other[2]))
        }
    }
    assert.ok(worst < 0.01, `worst departure from a rotation: ${worst}`)
})

/** The posed character's extent along y in a frame, using each vertex's first bone. */
function heightIn(frame: number): { low: number; high: number } {
    const out = new Float32Array(3)
    let low = Infinity
    let high = -Infinity
    for (let v = 0; v < manifest.vertexCount; v++) {
        const at = v * CROWD_VERTEX_FLOATS
        poseVertex(
            asset,
            frame,
            vertices[at + 8] ?? 0,
            vertices[at] ?? 0,
            vertices[at + 1] ?? 0,
            vertices[at + 2] ?? 0,
            out,
            0,
        )
        low = Math.min(low, out[1] ?? 0)
        high = Math.max(high, out[1] ?? 0)
    }
    return { low, high }
}

test('posed, the character stands on the ground at about its own height, in every frame of the standing clips', () => {
    for (const name of ['Idle', 'Walking_A', 'Walking_D_Skeletons', 'Running_A']) {
        const clip = manifest.clips.find((item) => item.name === name)
        assert.ok(clip !== undefined, name)
        for (let f = 0; f < clip.frames; f++) {
            const { low, high } = heightIn(crowdFrame(clip, f / clip.frames))
            assert.ok(Math.abs(low) < manifest.heightM * 0.12, `${name} frame ${f}: lowest point at ${low}`)
            const tall = high - low
            assert.ok(
                tall > manifest.heightM * 0.7 && tall < manifest.heightM * 1.25,
                `${name} frame ${f}: ${tall} tall`,
            )
        }
    }
})

test('a death ends lying down, and a looping clip ends near where it began', () => {
    const death = manifest.clips.find((clip) => clip.name === 'Death_A')
    assert.ok(death !== undefined)
    const lying = heightIn(crowdFrame(death, 1))
    assert.ok(lying.high - lying.low < manifest.heightM * 0.6, `${lying.high - lying.low} tall at the end of a death`)
    const walk = manifest.clips.find((clip) => clip.name === 'Walking_A')
    assert.ok(walk !== undefined)
    const stride = manifest.bones * CROWD_POSE_STRIDE
    // The frame after the last is the first again: no pose in the loop is further from its neighbour than that seam.
    const distance = (a: number, b: number): number => {
        let sum = 0
        for (let k = 0; k < stride; k++) {
            sum += Math.abs(fromHalf(poses[a * stride + k] ?? 0) - fromHalf(poses[b * stride + k] ?? 0))
        }
        return sum
    }
    let widestStep = 0
    for (let f = 0; f + 1 < walk.frames; f++) {
        widestStep = Math.max(widestStep, distance(walk.firstFrame + f, walk.firstFrame + f + 1))
    }
    const seam = distance(walk.firstFrame + walk.frames - 1, walk.firstFrame)
    assert.ok(seam < widestStep * 1.5, `seam ${seam}, widest step inside the loop ${widestStep}`)
})
