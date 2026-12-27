import type { Color, Vector3 } from 'three'
import { Vector3 as V3 } from 'three'

import type { MeshBuffer } from './mesh-buffer.ts'
import type { Hold } from './skinning.ts'

interface TuftShape {
    /** 0 lies flat along the skin, 1 stands straight out of it. */
    lift?: number
    /** How far the end falls. */
    droop?: number
    grey?: number
    blush?: number
    wind?: number
    /** Where along it the widest part is: 0.25 for hair, 0.6 for a feather. */
    waist?: number
    /** 0 comes to a point, 1 has a round end. */
    blunt?: number
    rows?: number
    /** 1 is a lock of many hairs, 0 is one solid leaf or petal. */
    hairy?: number
    /** How much the middle stands above the edges, as a share of the width. */
    ridge?: number
}

const side = new V3()
const flow = new V3()
const at = new V3()
const lean = new V3()
const step = new V3()
const above = new V3()
const vertex = new V3()

/** One lock of hair, feather, leaf or petal: a curved blade with a ridge down the middle, lying along `groom`. */
export function tuft(
    out: MeshBuffer,
    root: Vector3,
    normal: Vector3,
    groom: Vector3,
    length: number,
    width: number,
    rootColor: Color,
    tipColor: Color,
    hold: Hold,
    shape: TuftShape = {},
): void {
    const { lift = 0.35, droop = 0.3, grey = 0, blush = 0, wind = 1, waist = 0.3, blunt = 0, ridge = 0.35 } = shape
    const rows = shape.rows ?? 3
    const hairy = shape.hairy ?? 1
    const id = (out.count * 0.618) % 17
    flow.copy(groom).addScaledVector(normal, -groom.dot(normal))
    if (flow.lengthSq() < 1e-6) {
        flow.set(0, -1, 0.01)
    }
    flow.normalize()
    side.crossVectors(normal, flow).normalize()
    const first = out.count
    at.copy(root).addScaledVector(normal, -width * 0.15)
    const color = rootColor.clone()
    for (let i = 0; i <= rows; i++) {
        const t = i / rows
        // It leaves the skin at `lift` and bends back down as it goes.
        lean.copy(flow)
            .multiplyScalar(1 - lift * (1 - t) * 0.6)
            .addScaledVector(normal, lift * (1.15 - t))
        lean.y -= droop * t
        lean.normalize()
        above.crossVectors(lean, side).normalize()
        const swell = t < waist ? 0.55 + 0.45 * (t / waist) : 1 - ((t - waist) / (1 - waist)) ** (blunt > 0.5 ? 3 : 1.5)
        const w = width * Math.max(swell, i === rows ? 0 : 0.06)
        color.copy(rootColor).lerp(tipColor, t)
        for (const s of [-1, 0, 1]) {
            if (i === rows && s !== 0) {
                continue
            }
            vertex
                .copy(at)
                .addScaledVector(side, s * w)
                .addScaledVector(above, (s === 0 ? ridge : 0) * w)
            // Nothing grows into the ground.
            vertex.y = Math.max(vertex.y, 0.004)
            // Mostly the skin's own normal, so that a coat is lit as one soft thing.
            step.copy(above)
                .addScaledVector(side, s * 0.4)
                .addScaledVector(normal, 1.6)
                .normalize()
            out.add(vertex, step, color, hold, blush, grey, wind * t * t, 0)
            out.root.push(s, t, id, hairy)
        }
        at.addScaledVector(lean, length / rows)
    }
    for (let i = 0; i < rows; i++) {
        const a = first + i * 3
        const b = a + 3
        out.triangle(a + 1, a, b)
        if (i === rows - 1) {
            out.triangle(a + 2, a + 1, b)
        } else {
            out.triangle(b + 1, a + 1, b)
            out.triangle(a + 2, a + 1, b + 1)
            out.triangle(b + 2, a + 2, b + 1)
        }
    }
}
