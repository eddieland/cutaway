import { Vector3 } from 'three'
import type { PerspectiveCamera } from 'three'

import { PALETTE, layoutStack, rulerStepMs, stackScale } from '@cutaway/core'
import type { PassLedger } from '@cutaway/core'
import type { DebugDraw } from '@cutaway/gfx'

const STACK_M = 7
const SLAB_W_M = 2.6
const SLAB_H_M = 1.5
/** Labels drawn by kit, not by the world: they cost nothing to explain and would only clutter the stack. */
const SKIP = new Set(['other', 'present', 'layers'])

const corner = new Vector3()
const a = new Vector3()
const b = new Vector3()
const right = new Vector3()
const up = new Vector3()
const along = new Vector3()
const ms = new Float64Array(24)
const positions = new Float64Array(24)
const names: string[] = []

/**
 * E5.1's exploded frame, for this world's passes: slabs floating in front of the camera, back to front in the order
 * the passes ran, each as deep as its milliseconds on the GPU (or the CPU's time to submit it, where the device has no
 * GPU timer), with a ruler underneath. Drawn as debug lines in camera space, so it hangs in the air wherever the tour
 * pauses. `s` opens it from 0 to 1.
 */
export function drawFrameStack(debug: DebugDraw, camera: PerspectiveCamera, ledger: PassLedger, s: number): void {
    names.length = 0
    let count = 0
    for (let i = 0; i < ledger.labels.length && count < ms.length; i++) {
        const label = ledger.labels[i] ?? ''
        const passMs = ledger.smoothedMs[i] ?? 0
        if (SKIP.has(label) || passMs < 0.0005) {
            continue
        }
        names.push(label)
        ms[count] = passMs
        count += 1
    }
    const totalMs = layoutStack(ms, count, 1, positions)
    const metersPerMs = stackScale(totalMs, STACK_M) * s
    layoutStack(ms, count, metersPerMs, positions)
    // Camera space: the stack runs away from the viewer and a little to the right, so every slab shows its depth.
    camera.updateMatrixWorld()
    right.setFromMatrixColumn(camera.matrixWorld, 0)
    up.setFromMatrixColumn(camera.matrixWorld, 1)
    along.setFromMatrixColumn(camera.matrixWorld, 2).negate().addScaledVector(right, 0.3).normalize()
    corner.copy(camera.position).addScaledVector(along, 4.5).addScaledVector(up, -0.6).addScaledVector(right, -3.4)
    const unit = ledger.source === 'gpu' ? 'ms' : 'ms cpu'
    let backM = 0
    for (let i = 0; i < count; i++) {
        const frontM = (positions[i] ?? 0) + STACK_M * s
        const depthM = (ms[i] ?? 0) * metersPerMs
        backM = i === 0 ? frontM - depthM : backM
        slab(debug, frontM - depthM, frontM)
        a.copy(corner)
            .addScaledVector(along, frontM)
            .addScaledVector(up, SLAB_H_M + 0.15)
        const text = `${names[i] ?? ''} · ${(ms[i] ?? 0).toFixed(2)} ${unit}`
        debug.label(text, a.x, a.y, a.z, PALETTE.ink.hex)
    }
    // The ruler, under the slabs: the frame's first instant at the back, its last at the front.
    const stepMs = rulerStepMs(totalMs)
    for (let t = 0, tick = 0; t <= totalMs + 1e-9 && tick < 16; t += stepMs, tick++) {
        a.copy(corner)
            .addScaledVector(along, backM + t * metersPerMs)
            .addScaledVector(up, -0.12)
        b.copy(a).addScaledVector(up, -0.15)
        debug.line(a.x, a.y, a.z, b.x, b.y, b.z, PALETTE.ink.hex)
        if (tick % 2 === 0) {
            debug.label(`${Number(t.toPrecision(3))} ms`, b.x, b.y - 0.15, b.z, PALETTE.ink.hex)
        }
    }
}

/** One pass's slab: a box in camera space, from `fromM` to `toM` along the stack. */
function slab(debug: DebugDraw, fromM: number, toM: number): void {
    for (let edge = 0; edge < 12; edge++) {
        const [p, q] = EDGES[edge] ?? [0, 0]
        point(p, fromM, toM, a)
        point(q, fromM, toM, b)
        debug.line(a.x, a.y, a.z, b.x, b.y, b.z, PALETTE.ink.hex, edge >= 8)
    }
}

/** Corner `c` (bits: right, up, front) of a slab. */
function point(c: number, fromM: number, toM: number, out: Vector3): void {
    out.copy(corner)
        .addScaledVector(right, c & 1 ? SLAB_W_M : 0)
        .addScaledVector(up, c & 2 ? SLAB_H_M : 0)
        .addScaledVector(along, c & 4 ? toM : fromM)
}

const EDGES: readonly (readonly [number, number])[] = [
    [4, 5],
    [5, 7],
    [7, 6],
    [6, 4],
    [0, 1],
    [1, 3],
    [3, 2],
    [2, 0],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
]
