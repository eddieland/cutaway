import { cos, float, length, max, positionWorld, sin, sqrt, uv, vec2, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { fogged } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

import { BALL_ASPECT, BALL_RADIUS } from './programs.ts'

/**
 * `ball` from programs.ts as a fragment shader, line for line. Script runs that function for a handful of pixels
 * a step; the graphics card runs this for every pixel the quad covers, every frame, because no pixel's answer
 * depends on any other's.
 */
export function createBallMaterial(stage: StageUniforms): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const x = uv().x.mul(2).sub(1).mul(BALL_ASPECT)
    const y = uv().y.mul(2).sub(1)
    const fromCenter = length(vec2(x, y))
    // On the ball: the surface faces outwards, and a light circles it.
    const z = sqrt(max(float(BALL_RADIUS * BALL_RADIUS).sub(fromCenter.mul(fromCenter)), 0))
    const lx = cos(stage.timeS).mul(0.8)
    const lz = sin(stage.timeS).mul(0.8)
    const facing = max(x.mul(lx).add(y.mul(0.6)).add(z.mul(lz)).div(BALL_RADIUS), 0)
    const shade = facing.mul(0.88).add(0.12)
    const onBall = vec3(0.95, 0.5, 0.2).mul(shade)
    // Behind it: rings that spread outwards.
    const ring = sin(fromCenter.mul(14).sub(stage.timeS.mul(3)))
        .mul(0.5)
        .add(0.5)
    const behind = vec3(ring.mul(0.04).add(0.02), ring.mul(0.3).add(0.06), ring.mul(0.36).add(0.14))
    const color = fromCenter.lessThan(BALL_RADIUS).select(onBall, behind)
    material.colorNode = vec4(fogged(stage, color, positionWorld), 1)
    material.fog = false
    return material
}
