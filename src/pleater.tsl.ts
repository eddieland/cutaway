import { DoubleSide, PlaneGeometry } from 'three'
import {
    cameraPosition,
    cos,
    exp,
    float,
    dot,
    normalize,
    texture,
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

import { ease, tau } from './bay.ts'
import type { Light } from './light.tsl.ts'
import { course, finalRun, tide } from './pace.ts'
import type { Swim } from './swim.ts'
import { tissue } from './tissue.ts'

// The iris is many times the size of the boat. Lift propagates down a fold before the next one
// contracts. Beyond 40 m all detail has already dissolved, including the fringe under the sand.
export class Pleater {
    readonly rise = uniform(0)
    readonly throat = uniform(0)
    readonly shut = uniform(0)
    readonly phase = uniform(0)
    readonly geometry = new PlaneGeometry(1, 1, 14 * 48, 164)
    readonly material = new MeshBasicNodeMaterial({ side: DoubleSide })
    constructor(light: Light) {
        const across = uv().x
        const theta = across.mul(tau)
        const v = uv().y
        const sheet = tissue()
        // Fold spacing and skin markings have independent scales. Bias the
        // shorter ribs off the shoulder of the long ones as the lip comes in.
        const warp = sin(theta.mul(3).add(v.mul(9.13)))
        const patch = vec2(across.mul(5).add(warp.mul(0.076)), v.mul(5.47).add(sin(theta.mul(4)).mul(0.092)))
        const hide = texture(sheet, patch)
        const breath = sin(theta.mul(5).sub(this.phase.mul(tau)).add(v.mul(7)))
        const shoulders = sin(theta.mul(2).sub(v.mul(5)))
            .mul(0.325)
            .add(sin(theta.mul(5).add(v.mul(11.77))).mul(0.123))
        const u = across
            .mul(14)
            .add(shoulders)
            .add(sin(theta.mul(4)).mul(0.241))
            .add(sin(theta.mul(7).add(v.mul(6))).mul(0.077))
            .add(hide.r.mul(0.092))
            .add(breath.mul(0.046))
        const fold = cos(u.mul(tau)).mul(-0.5).add(0.5)
        const crest = pow(fold.max(0), warp.mul(0.181).add(hide.r.mul(0.254)).add(0.347))
        const active = this.phase
            .mul(tau)
            .sub(u.mul((tau * 2) / 14))
            .add(v.mul(4))
        const draw = sin(active).mul(0.5).add(0.5)
        const lip = smoothstep(0.45, 0.78, v)
        const beyond = smoothstep(0.78, 1, v)
        const wrinkle = sin(theta.mul(7).add(v.mul(4)))
            .mul(0.11)
            .add(warp.mul(0.062))
        const curl = this.shut.mul(lip).mul(wrinkle.mul(this.shut.oneMinus()).add(1))
        const strain = sin(theta.mul(5).add(v.mul(5.3)))
            .mul(1.39)
            .add(warp.mul(0.63))
            .add(3.15)
        const relief = hide.r.sub(0.5).mul(0.69).add(hide.b.mul(0.105)).add(breath.mul(0.34))
        const inset = crest.mul(strain).add(draw.mul(1.71)).add(relief).mul(curl.mul(-0.96).add(1))
        const ripple = sin(theta.mul(3).add(this.phase)).mul(0.18).add(1)
        // In section the inner wall curls right back over the swimmer. Keep the void
        // below open. The last daylight is lost to occlusion by the near rim.
        const mouth = float(18).sub(this.throat.mul(7)).sub(curl.mul(11.1)).add(curl.mul(curl.oneMinus()).mul(3.2))
        const r = mouth
            .sub(inset)
            .mul(ripple)
            .add(beyond.mul(course.radiusM - 16))
            .max(0.055)
        const turn = theta
            .add(v.mul(0.51))
            .add(warp.mul(0.073))
            .add(lip.mul(this.throat).mul(0.91))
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
        const rays = texture(sheet, vec2(across.mul(2), v.mul(1.95)).add(hide.r.mul(0.06)))
        // Work in local metres for the wet film. The outside of the rim
        // runs over a hundred metres away in the top quarter of the mesh.
        const root = this.phase.mul(tau / 14).negate()
        const patchM = vec2(x.mul(cos(root)).add(z.mul(sin(root))), z.mul(cos(root)).sub(x.mul(sin(root))))
        const horizontal = texture(sheet, patchM.mul(0.13).add(hide.rg.mul(0.078)))
        const side = texture(sheet, vec2(across.mul(13), v.mul(13.56)).add(hide.rg.mul(0.099)))
        const layers = mix(side, horizontal, smoothstep(0.74, 0.8, v))
        const bloom = smoothstep(0.36, 0.764, rays.b.add(layers.r.mul(0.15)))
        const freckles = layers.a.mul(rays.r).add(layers.g.mul(0.17)).mul(bloom)
        // An analytic normal down the long groove survives even as its real
        // width falls below a pixel. Marbling breaks up reflection at arm's reach.
        const sn = sin(turn)
        const cs = cos(turn)
        const slope = sin(u.mul(tau)).mul(0.69).div(crest.mul(0.8).add(0.32))
        const along = slope.add(layers.r.sub(0.5).mul(0.48)).add(layers.g.mul(0.083))
        const tilt = smoothstep(0.69, 0.813, v)
            .mul(2.4)
            .add(curl.mul(0.45))
            .add(hide.r.sub(0.49).mul(0.72))
            .add(layers.b.sub(0.49).mul(0.35))
        const face = normalize(vec3(sn.add(cs.mul(along)), tilt, cs.sub(sn.mul(along))))
        const look = normalize(cameraPosition.sub(p))
        const back = dot(look, face).abs().clamp().oneMinus()
        const up = dot(face, normalize(vec3(-0.31, 1, -0.15))).abs()
        const motion = draw.mul(0.42).add(0.58)
        const valley = smoothstep(0.055, 0.53, fold)
        const flank = sin(u.mul(tau)).mul(0.33).add(0.77)
        const sheen = pow(back, 3.5).mul(motion).mul(0.287)
        const daylight = this.throat.oneMinus()
        const source = smoothstep(-61, -23, p.y).mul(daylight.mul(0.57).add(0.81))
        const gleam = up.mul(0.56).add(0.346).add(sheen)
        const lobe = gleam.mul(source).mul(crest.mul(0.59).add(0.41))
        const scales = hide.r.mul(0.45).add(layers.b.mul(0.38)).add(rays.b.mul(0.41)).add(0.41)
        const blue = vec3(0.066, 0.59, 0.614).mul(lobe.mul(flank).mul(scales))
        const high = normalize(look.add(vec3(-0.21, 1, -0.26)))
        const wet = pow(dot(face, high).abs(), 38).mul(0.47).add(pow(back, 10).mul(0.22))
        const coat = vec3(0.44, 0.93, 0.978).mul(wet).mul(scales).mul(valley)
        const thin = smoothstep(0.624, 0.786, v).mul(smoothstep(0.775, 0.843, v).oneMinus())
        const margin = thin.mul(0.27).add(pow(thin, 31)).mul(back.mul(0.68).add(0.32))
        const sap = vec3(0.069, 0.67, 0.551).mul(margin).mul(layers.g.add(hide.r).add(0.31))
        const striae = sin(u.mul(61).add(hide.r.mul(11)).add(layers.g).add(v.mul(46)).add(layers.r.mul(2.73)))
            .mul(0.048)
            .add(0.954)
        const vein = vec3(0.283, 0.73, 0.69).mul(freckles).mul(lobe.add(0.26))
        const milk = vec3(0.118, 0.09, 0.149).mul(bloom).mul(crest).mul(valley).mul(lobe.add(0.16))
        const membrane = vec3(0.018, 0.086, 0.131)
            .add(milk)
            .add(vein)
            .mul(valley)
            .add(blue.mul(striae))
            .mul(motion)
            .add(coat.mul(lobe))
            .add(sap)
        const thread = smoothstep(0.011, 0.102, fold).mul(smoothstep(0.11, 0.46, fold).oneMinus())
        const beads = thread.mul(layers.a.mul(1.82).add(layers.g.mul(0.27))).mul(hide.r.add(0.25))
        const glow = vec3(0.36, 1.18, 0.97)
            .mul(beads.add(hide.g.mul(0.047)))
            .mul(motion)
        const nearDark = vec3(0.012, 0.061, 0.117).mul(exp(depth.mul(-0.048)))
        const sea = nearDark.add(
            vec3(0.004, 0.061, 0.087)
                .mul(smoothstep(-57, -13, p.y))
                .mul(daylight),
        )
        const visible = exp(range.mul(-0.027)).mul(smoothstep(27, 53, range).oneMinus())
        const fade = smoothstep(0, 0.153, this.rise)
        const abyss = smoothstep(-56, -20, p.y)
        const wall = mix(sea.mul(abyss.mul(0.69).add(0.31)), membrane.add(glow), visible.mul(fade).mul(abyss)).add(
            light.shafts().mul(0.31),
        )
        // The unlit inner edge and the open water share the exact same radiance.
        const rgb = mix(light.background(), wall, smoothstep(0.024, 0.48, v)).mul(light.close.oneMinus())
        this.material.fragmentNode = vec4(rgb.mul(rgb), 1)
    }
    update(s: Swim) {
        this.phase.value = (s.time - tide.measure) / course.foldS
        this.rise.value = ease(s.time, tide.measure, tide.gather + 4)
        this.throat.value = ease(s.time, tide.gather, tide.below + 6)
        this.shut.value = ease(s.time, tide.gather + finalRun.closeInS, tide.gather + finalRun.closedS)
    }
}
