import { DoubleSide, PlaneGeometry } from 'three'
import {
    cameraPosition,
    cos,
    exp,
    float,
    fract,
    length,
    mix,
    positionWorld,
    pow,
    sin,
    smoothstep,
    uniform,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import type { Light } from './light.tsl.ts'
import { course, finalRun, tide } from './pace.ts'
import { ease, tau } from './swim.ts'
import type { Swim } from './swim.ts'

// The iris is many times the size of the boat. Lift propagates down a fold before the next one
// contracts. Beyond 40 m all detail has already dissolved, including the fringe under the sand.
export class Pleater {
    readonly rise = uniform(0)
    readonly throat = uniform(0)
    readonly shut = uniform(0)
    readonly phase = uniform(0)
    readonly geometry = new PlaneGeometry(1, 1, 14 * 14, 42)
    readonly material = new MeshBasicNodeMaterial({ side: DoubleSide })
    constructor(light: Light) {
        const u = uv().x.mul(14)
        const v = uv().y
        const theta = u.mul(tau / 14)
        const fold = cos(u.mul(tau)).mul(-0.5).add(0.5)
        const crest = pow(fold, 0.32)
        const active = this.phase
            .mul(tau)
            .sub(u.mul((tau * 2) / 14))
            .add(v.mul(4))
        const draw = sin(active).mul(0.5).add(0.5)
        const lip = smoothstep(0.45, 0.78, v)
        const beyond = smoothstep(0.78, 1, v)
        const curl = this.shut.mul(lip)
        const inset = crest.mul(3.3).add(draw.mul(1.7)).mul(curl.mul(-0.94).add(1))
        const ripple = sin(theta.mul(3).add(this.phase)).mul(0.18).add(1)
        // In section the inner wall curls right back over the swimmer. Keep the void
        // below open. The last daylight is lost to occlusion by the near rim.
        const mouth = float(18).sub(this.throat.mul(7)).sub(curl.mul(11.1))
        const r = mouth
            .sub(inset)
            .mul(ripple)
            .add(beyond.mul(course.radiusM - 16))
            .max(0.055)
        const turn = theta
            .add(v.mul(0.51))
            .add(lip.mul(this.throat).mul(1.25))
            .add(draw.mul(0.074))
            .add(this.phase.mul(tau / 14))
        const x = sin(turn).mul(r).add(curl.mul(1.9))
        const z = cos(turn).mul(r).mul(curl.mul(-0.65).add(1))
        const y = v
            .mul(71)
            .sub(57)
            .sub(beyond.mul(29))
            .sub(this.rise.oneMinus().mul(21))
            .add(crest.mul(2.5).mul(curl.oneMinus()))
            .add(draw.mul(1.9).mul(curl.oneMinus()))
            .sub(this.throat.mul(9))
            .sub(1.65)
        this.material.positionNode = vec3(x, y.min(1.4), z)

        const p = positionWorld
        const range = length(p.sub(cameraPosition))
        const depth = cameraPosition.y.negate().max(0)
        const texture = sin(
            u
                .mul(191)
                .add(sin(v.mul(35)))
                .add(sin(u.mul(43)))
                .add(v.mul(28)),
        )
        const vein = smoothstep(0.07, 0.16, fold).mul(smoothstep(0.16, 0.26, fold).oneMinus())
        const edge = smoothstep(0.001, 0.011, fract(u).sub(0.38).abs()).oneMinus()
        const fleck = vec2(fract(u).sub(0.61).mul(6.8), fract(v.mul(35)).sub(0.5))
        const pore = smoothstep(0.06, 0.19, length(fleck))
            .oneMinus()
            .mul(smoothstep(0.16, 0.46, v))
        const base = mix(vec3(0.004, 0.028, 0.073), vec3(0.028, 0.214, 0.259), crest.mul(draw.mul(0.36).add(0.64)))
        const side = sin(u.mul(tau)).mul(0.32).add(0.8)
        const pattern = base.mul(side).mul(texture.mul(0.078).add(0.97))
        const pin = vein
            .mul(0.092)
            .add(edge.mul(0.32))
            .add(pore.mul(0.96))
            .mul(smoothstep(0.21, 0.74, curl).oneMinus())
        const glow = pin.mul(vec3(0.39, 1, 0.81)).mul(draw.mul(0.6).add(0.4))
        const sea = vec3(0.018, 0.19, 0.34).mul(exp(depth.mul(-0.064)))
        const visible = exp(range.mul(-0.045)).mul(smoothstep(30, 47, range).oneMinus())
        const fade = smoothstep(0, 0.44, this.rise)
        const rgb = mix(sea, pattern.add(glow), visible.mul(fade))
            .add(light.shafts().mul(0.4))
            .mul(light.close.oneMinus())
        this.material.fragmentNode = vec4(rgb.mul(rgb), 1)
    }
    update(s: Swim) {
        this.phase.value = (s.time - tide.measure) / course.foldS
        this.rise.value = ease(s.time, tide.measure, tide.gather + 4)
        this.throat.value = ease(s.time, tide.gather, tide.below + 6)
        this.shut.value = ease(s.time, tide.gather + finalRun.closeInS, tide.gather + finalRun.closedS)
    }
}
