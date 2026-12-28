import { cos, dot, float, sin, vec2 } from 'three/tsl'
import type { Node } from 'three/webgpu'

import { spectrum } from './spectrum.ts'

// Analytic derivatives of the same waves carrying the camera. Compression peaks
// just before spray, then the traveling crest leaves a short patch of white.
export function waves(at: Node<'vec2'>, time: Node<'float'>, modes = spectrum.length) {
    let height: Node<'float'> = float(0)
    let drift: Node<'vec2'> = vec2(0, 0)
    let slope: Node<'vec2'> = vec2(0, 0)
    let wake: Node<'float'> = float(0)
    for (const w of spectrum.slice(0, modes)) {
        const k = Math.hypot(w.x, w.z)
        const direction = vec2(w.x, w.z)
        const a = dot(at, direction).add(time.mul(w.omega)).add(w.phase)
        const lift = sin(a).mul(w.energy)
        const offset = cos(a).mul(w.energy)
        height = height.add(lift)
        drift = drift.add(direction.mul(offset).mul(0.67 / k))
        slope = slope.sub(direction.mul(offset))
        wake = wake.add(lift.sub(offset.mul(0.83)).mul(k))
    }
    return { height, drift, slope, wake }
}
