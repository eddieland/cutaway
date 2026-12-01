import { DoubleSide } from 'three'
import { float, mx_fractal_noise_float, positionGeometry, positionWorld, smoothstep, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { fogged } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/**
 * The fog: one sheet of it. Every pixel of every sheet runs three octaves of noise and is blended over what
 * is behind it, which is the point: the cost of the frame is the fog's pixels, and nothing else about it.
 *
 * Sheets differ by their height, which seeds the noise, and each drifts on the simulation clock.
 */
export function createFogMaterial(stage: StageUniforms, radiusM: number): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const drift = vec3(stage.timeS.mul(0.6), positionGeometry.y.mul(7.3), stage.timeS.mul(0.25))
    const billow = mx_fractal_noise_float(vec3(positionWorld.x, 0, positionWorld.z).mul(0.045).add(drift), 3)
    // Thin at the island's rim, so the sheets have no visible edge.
    const rim = float(1).sub(smoothstep(radiusM * 0.7, radiusM, positionWorld.xz.length()))
    const alpha = billow.mul(0.5).add(0.5).mul(0.085).mul(rim)
    material.colorNode = vec4(fogged(stage, vec3(0.62, 0.68, 0.78), positionWorld), alpha)
    material.transparent = true
    material.depthWrite = false
    material.side = DoubleSide
    material.fog = false
    return material
}
