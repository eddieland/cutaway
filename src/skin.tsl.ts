import {
    attribute,
    cameraPosition,
    cos,
    dot,
    exp,
    length,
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

export function skin(light: Light, side: number) {
    const m = new MeshBasicNodeMaterial({ transparent: true })
    const g = positionGeometry
    const reach = g.z.negate()
    const digit = g.x.mul(94)
    const kick = light.cycle.mul(0.5).add(digit.mul(0.37)).mul(side)
    const free = light.squeeze.oneMinus()
    const flex = smoothstep(0.088, 0.19, reach)
    // Flex the elbow toward the shoulder when the palm is flat on the rail.
    const elbow = smoothstep(0.048, 0.562, g.z)
        .mul(light.brace)
        .mul(side > 0 ? 1 : 0)
    const palm = smoothstep(0.052, 0.103, g.x)
    const bend = sin(kick).mul(free).mul(0.015).sub(light.squeeze.mul(0.081))
    const curl = smoothstep(0.124, 0.174, reach).mul(light.squeeze)
    m.positionNode = vec3(
        g.x
            .mul(flex.mul(free).mul(0.193).add(1))
            .add(cos(kick).mul(flex).mul(0.0045))
            .sub(palm.mul(light.squeeze).mul(0.016)),
        g.y.add(flex.mul(bend)),
        g.z.add(curl.mul(0.048)).add(smoothstep(0.102, 0.51, g.z).mul(light.squeeze).mul(0.228)),
    ).add(vec3(-0.327, 0.601, 0.198).mul(elbow))
    const p = positionWorld
    const view = normalize(cameraPosition.sub(p))
    const distance = length(p.sub(cameraPosition))
    const base = attribute('pigment', 'vec3')
    const uv = vec2(g.x.add(g.y.mul(0.68)), g.z)
    const run = texture(light.map, uv.mul(vec2(7.84, 4.33)).sub(vec2(0, light.time.mul(0.054))))
    const fine = texture(light.map, uv.mul(24.83))
    const ripples = run.gb.sub(0.5).mul(0.17).add(fine.gb.sub(0.5).mul(0.056))
    const n = normalize(normalWorld.add(vec3(ripples.x, 0, ripples.y)))
    const sky = n.y.mul(0.5).add(0.5)
    const sun = normalize(vec3(-0.52, 0.61, -0.81))
    const rim = dot(n, view).abs().oneMinus().clamp()
    const lightWrap = dot(n, sun).mul(0.58).add(0.44).clamp()
    const key = vec3(0.67, 0.54, 0.38).mul(lightWrap)
    const bounce = mix(vec3(0.39, 0.64, 0.71), vec3(0.57, 0.55, 0.66), sky)
    const warm = pow(rim, 2.8).mul(vec3(0.32, 0.153, 0.054))
    const crease = smoothstep(0.112, 0.132, reach)
        .mul(smoothstep(0.135, 0.168, reach).oneMinus())
        .mul(
            sin(reach.mul(235).add(digit.mul(0.47)))
                .mul(0.5)
                .add(0.5),
        )
    const shade = base.mul(key.add(bounce)).add(warm).mul(crease.mul(-0.118).add(1))
    const half = normalize(view.add(sun))
    const pool = dot(half, n).max(0)
    const spec = pow(pool, 126).mul(0.76).add(pow(pool, 18).mul(0.21))
    const glitter = pow(rim, 5)
        .mul(smoothstep(0.22, 0.75, run.g))
        .mul(0.59)
    const sheen = shade
        .mul(light.focus.sample().mul(light.sunlight.on).mul(0.24).add(0.966))
        .add(vec3(1, 0.88, 0.66).mul(spec.add(glitter)))
    const wet = smoothstep(-0.031, 0.065, p.y.negate()).max(light.below)
    const net = texture(light.map, p.xz.add(p.y.mul(-0.21)).mul(0.32).add(light.time.mul(0.056)))
    const fade = exp(vec3(-0.177, -0.051, -0.026).mul(p.y.negate().max(0).add(distance)))
    const deep = exp(cameraPosition.y.min(0).mul(0.043))
    const below = shade
        .mul(fade)
        .mul(net.r.mul(0.46).add(light.focus.sample().mul(light.sunlight.on).mul(0.75)).add(0.94))
        .add(vec3(0, 0.082, 0.119))
        .mul(deep)
    const contour = rim
        .mul(rim)
        .mul(smoothstep(15, 32, p.y.negate()))
        .mul(vec3(0.08, 0.267, 0.319))
    const dim = smoothstep(0.48, 1, light.close)
    const color = mix(sheen, below.add(contour), wet).mul(dim.oneMinus())
    m.fragmentNode = vec4(color.mul(color), 1)
    return m
}
