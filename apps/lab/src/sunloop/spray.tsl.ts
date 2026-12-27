import { DoubleSide } from 'three'
import {
    attribute,
    cameraPosition,
    cos,
    dot,
    fract,
    mix,
    normalize,
    normalWorld,
    positionGeometry,
    positionWorld,
    pow,
    sin,
    smoothstep,
    texture,
    vec2,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import type { Light } from './light.tsl.ts'
import { Paint, hash } from './paint.ts'

export function lace() {
    const p = new Paint()
    // Each narrow sheet cups the arm and thins into a broken, curling lip.
    for (const side of [-1, 1]) {
        for (let i = 0; i <= 86; i++) {
            const along = i / 86
            const z = -0.116 + along * 0.39
            const crest = Math.sin(along * 2.96) ** 2
            for (let j = 0; j <= 9; j++) {
                const u = j / 9
                const edge = 0.029 + 0.02 * along + Math.abs(z) * 0.046
                const x = side * (edge + u * (0.031 + crest * 0.029 + 0.012 * Math.sin(i * 0.39 + side)))
                const y = 0.004 + 0.011 * Math.sin(u * 6.28) + u * (hash(i + side) * 0.012 - 0.026) - z * z * 0.38
                const k = p.positions.length / 3
                p.vertex(x, y, z, 0)
                p.pigment[k * 3] = u
                p.pigment[k * 3 + 1] = along
                if (i * j > 0) {
                    p.indices.push(k - 11, k - 1, k, k - 11, k, k - 10)
                }
            }
        }
    }
    return p.geometry()
}
export function sheet(light: Light, side: number) {
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: DoubleSide })
    m.forceSinglePass = true
    const g = positionGeometry
    const uv = attribute('pigment', 'vec3').xy
    const flow = light.cycle.mul(0.5)
    const kick = smoothstep(-0.29, 0.91, cos(flow).mul(side)).mul(light.swimming)
    const bend = g.z.mul(67).sub(light.time.mul(12)).add(g.x.mul(88))
    const ripple = sin(bend).add(sin(bend.mul(1.77)).mul(0.52))
    const lip = uv.x.mul(-0.5).add(0.6)
    m.positionNode = vec3(g.x, g.y.add(lip.mul(ripple).mul(0.029)).mul(kick).sub(kick.oneMinus().mul(0.024)), g.z)
    const run = texture(light.map, g.xz.mul(7.39).sub(vec2(0, light.time.mul(0.39))))
    const boil = texture(
        light.map,
        g.xz
            .mul(14.1)
            .sub(vec2(0, light.time.mul(0.66)))
            .add(run.gb.mul(0.129)),
    )
    const fluff = texture(
        light.map,
        g.xz
            .mul(37.2)
            .add(boil.gb.mul(0.16))
            .sub(vec2(0, light.time.mul(1.06))),
    )
    const fleck = fluff.g.mul(0.47).add(boil.b.mul(0.36)).add(run.a.mul(0.28))
    const crest = smoothstep(0.36, 0.71, fleck.add(run.r.mul(0.22)))
    const rim = smoothstep(0.52, 0.96, run.g.add(boil.b.mul(0.32)))
    const blue = mix(vec3(0.009, 0.19, 0.24), vec3(0.19, 0.79, 0.78), run.b)
    const color = mix(blue, vec3(0.87, 1, 0.99), crest.add(rim.mul(0.32)).clamp())
    const edge = smoothstep(0.18, 0.96, uv.x.add(run.b.mul(0.52)).sub(0.22))
        .oneMinus()
        .mul(sin(uv.y.mul(3.14)))
    const opacity = smoothstep(0.27, 0.62, fleck).mul(0.73).add(0.09)
    m.fragmentNode = vec4(color, edge.mul(kick).mul(opacity).mul(light.below.oneMinus()))
    return m
}

export function droplets() {
    const p = new Paint()
    for (let i = 1; i <= 246; i++) {
        const r = 0.0006 + 0.0034 * hash(i + 732) ** 4
        const start = p.positions.length
        p.rock(0, 0, 0, 0, r, r * (0.68 + hash(i + 948)), r)
        for (let j = start; j < p.positions.length; j += 3) {
            p.pigment[j] = hash(i)
            p.pigment[j + 1] = hash(i + 171)
            p.pigment[j + 2] = hash(i + 417)
        }
    }
    return p.geometry()
}
export function spray(light: Light, side: number) {
    const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
    const seed = attribute('pigment', 'vec3')
    const age = fract(light.time.mul(seed.x.mul(1.27).add(1.37)).add(seed.z))
    const kick = smoothstep(-0.28, 0.91, cos(light.cycle.mul(0.5)).mul(side)).mul(light.swimming)
    const strength = kick.mul(light.below.oneMinus())
    const dir = seed.y.mul(2).sub(1).sign()
    const arc = age.mul(age.oneMinus()).mul(4)
    const x = dir.mul(age.mul(seed.x).mul(0.096).add(0.041))
    const y = arc.mul(seed.y.mul(9).cos().mul(0.028).add(0.043)).sub(0.016)
    const z = age.mul(0.18).add(seed.z.mul(0.19)).sub(0.104)
    const lifted = vec3(x, y, z)
    const u = seed.y.mul(2).sub(1).mul(0.84)
    const slide = seed.x.mul(0.19).sub(0.135).add(age.mul(0.067))
    const bead = vec3(u.mul(0.038), cos(u.mul(1.42)).mul(slide.mul(0.046).add(0.023)), slide)
    const stuck = seed.z.lessThan(0.23).select(1, 0)
    const size = arc.mul(stuck.max(strength))
    m.positionNode = positionGeometry.mul(size).add(mix(lifted, bead, stuck))
    const view = normalize(cameraPosition.sub(positionWorld))
    const fresnel = pow(dot(normalWorld, view).abs().oneMinus().clamp(), 1.6)
    const glow = smoothstep(0.62, 0.92, dot(normalWorld, normalize(vec3(-0.42, 0.79, 0.34))))
    const lum = glow.add(fresnel)
    const rgb = mix(vec3(0.04, 0.38, 0.47), vec3(1.5, 1.39, 1.05), lum)
    const submerged = smoothstep(0, 9, positionWorld.y.negate())
    m.fragmentNode = vec4(rgb, lum.add(0.3).clamp().mul(light.close.oneMinus()).mul(submerged.oneMinus()))
    return m
}
