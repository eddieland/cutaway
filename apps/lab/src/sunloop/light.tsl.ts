import { DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'
import {
    attribute,
    cameraPosition,
    modelWorldMatrix,
    clamp,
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
    reflect,
    sin,
    smoothstep,
    texture,
    uniform,
    vec2,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { hash } from './paint.ts'

// A periodic Voronoi ridge and a pair of ripple slopes. The pattern itself never loops in time.
function ripples() {
    const size = 256
    const data = new Uint8Array(size * size * 4)
    for (let i = 0; i < size * size; i++) {
        const u = (i % size) / size
        const v = Math.floor(i / size) / size
        const x = u * 8 + 0.18 * Math.sin(v * 25.133 + u * 12.566)
        const y = v * 8 + 0.14 * Math.cos(u * 31.416 - v * 12.566)
        let first = 10
        let second = 10
        for (let a = -1; a <= 1; a++) {
            for (let b = -1; b <= 1; b++) {
                const cx = Math.floor(x) + a
                const cy = Math.floor(y) + b
                const seed = (cx & 7) + 8 * (cy & 7)
                const d = Math.hypot(x - cx - 0.15 - 0.7 * hash(seed), y - cy - 0.15 - 0.7 * hash(seed + 73))
                if (d < first) {
                    second = first
                    first = d
                } else if (d < second) {
                    second = d
                }
            }
        }
        const s = u * 2 * Math.PI
        const t = v * 2 * Math.PI
        data[4 * i] = 255 * Math.exp((first - second) * 14)
        data[4 * i + 1] = 127 + 49 * Math.sin(4 * s + t) + 51 * Math.sin(s - 5 * t) + 26 * Math.cos(9 * s + 8 * t)
        data[4 * i + 2] = 127 + 57 * Math.cos(3 * s - 2 * t) + 41 * Math.sin(6 * s + 5 * t) + 26 * Math.cos(s - 11 * t)
        data[4 * i + 3] = 255 * hash(i)
    }
    const map = new DataTexture(data, size, size)
    map.name = 'sunloop-caustics'
    map.wrapS = RepeatWrapping
    map.wrapT = RepeatWrapping
    map.magFilter = LinearFilter
    map.minFilter = LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.needsUpdate = true
    return map
}
type Ray = Node<'vec3'>
const sun = normalize(vec3(-0.39, 0.36, -1))
const honey = vec3(1, 0.97, 0.8)
const ray = normalize(positionWorld.sub(cameraPosition))
const range = length(positionWorld.sub(cameraPosition))
const depth = cameraPosition.y.negate().max(0)
function finish(rgb: Ray) {
    return vec4(rgb.mul(rgb), 1)
}
function sky(dir: Ray) {
    const y = dir.y.max(0)
    const base = mix(vec3(1, 0.905, 0.695), vec3(0.368, 0.838, 0.922), smoothstep(0, 0.31, y))
    const high = mix(base, vec3(0.045, 0.576, 0.874), smoothstep(0.24, 1, y))
    const disc = dot(dir, sun)
    const shine = pow(disc.max(0), 16)
    return mix(high.add(shine.mul(vec3(0.32, 0.13, 0.03))), honey, smoothstep(0.9968, 0.9972, disc))
}
function waterColor(dir: Ray) {
    const deep = exp(depth.mul(-0.087))
    const top = smoothstep(-0.6, 1, dir.y)
    return mix(vec3(0.012, 0.038, 0.088), mix(vec3(0.012, 0.31, 0.49), vec3(0.13, 0.81, 0.83), top), deep)
}
export class Light {
    readonly time = uniform(0)
    readonly swell = uniform(1)
    readonly iris = uniform(0)
    readonly below = uniform(0)
    readonly flow = uniform(0)
    readonly hem = uniform(100)
    readonly shadow = uniform(100)
    readonly width = uniform(6)
    readonly hollow = uniform(0)
    readonly close = uniform(0)
    readonly map = ripples()
    readonly sky = new MeshBasicNodeMaterial({ side: DoubleSide, depthWrite: false })
    readonly sea = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false })
    readonly paint = this.land(false)
    readonly grass = this.land(true)

    constructor() {
        const skyMix = this.below.max(smoothstep(0, 0.02, ray.y.negate()))
        this.sky.fragmentNode = finish(mix(sky(ray), waterColor(ray), skyMix).mul(this.close.oneMinus()))
        const p = positionGeometry
        const t = this.time
        const world = modelWorldMatrix.mul(vec4(p, 1))
        const a = world.x.mul(0.82).add(world.z.mul(1.15)).add(t.mul(1.84))
        const b = world.x.mul(1.93).sub(world.z.mul(1.4)).add(t.mul(2.3))
        const c = world.z.mul(3.3).add(world.x.mul(0.3)).sub(t.mul(2.6))
        const height = sin(a).mul(0.072).add(sin(b).mul(0.039)).add(sin(c).mul(0.026))
        this.sea.positionNode = vec3(p.x, height.mul(this.swell), p.z)
        const slope = vec2(
            cos(a).mul(-0.059).sub(cos(b).mul(0.075)).sub(cos(c).mul(0.008)),
            cos(a).mul(-0.083).add(cos(b).mul(0.055)).sub(cos(c).mul(0.086)),
        ).toVarying()
        const uv = positionWorld.xz
        const fine = texture(this.map, uv.mul(0.29).add(t.mul(vec2(0.047, -0.084)))).gb
        const wide = texture(this.map, uv.mul(0.12).add(t.mul(vec2(-0.028, 0.024)))).gb
        const v = slope.add(fine.sub(0.5).mul(0.16)).add(wide.sub(0.5).mul(0.17)).mul(this.swell)
        const normal = normalize(vec3(v.x, 1, v.y))
        const reflected = reflect(ray, normal)
        const grazing = pow(dot(ray, normal).abs().oneMinus().clamp(), 3)
        const glint = smoothstep(0.994, 0.999, dot(reflected, sun))
        const body = mix(vec3(0.035, 0.72, 0.69), vec3(0.013, 0.428, 0.588), smoothstep(1, 17, range))
        const reflection = mix(body, sky(reflected), grazing.mul(0.71).add(0.05))
        const cuts = smoothstep(0.14, 0.22, v.y).mul(smoothstep(0.36, 0.8, fine.x))
        const air = mix(reflection, honey, glint.add(cuts).clamp())
        const rim = this.iris.mul(0.36)
        const window = smoothstep(rim.add(0.627), rim.add(0.68), dot(ray, normal))
        const silver = mix(waterColor(ray), vec3(0.56, 0.94, 0.9), clamp(v.y.mul(2).add(0.13)))
        const under = mix(silver, mix(honey, vec3(0.43, 0.925, 1), ray.y), window)
        const ceiling = mix(waterColor(ray), under, exp(depth.mul(-0.045)))
        const light = smoothstep(this.width, this.width.add(3), positionWorld.z.sub(this.shadow).abs())
            .mul(0.54)
            .add(0.46)
        const rgb = mix(air.mul(light), ceiling, this.below).mul(this.close.oneMinus())
        const opacity = clamp(
            grazing
                .mul(0.7)
                .add(0.32)
                .add(glint)
                .add(cuts)
                .add(smoothstep(4, 20, range)),
        )
        this.sea.fragmentNode = vec4(rgb.mul(rgb), mix(opacity, window.mul(-0.18).add(1), this.below))
        this.sea.forceSinglePass = true
    }
    land(grass: boolean) {
        const m = new MeshBasicNodeMaterial({ side: DoubleSide })
        const p = positionWorld
        const t = this.time
        if (grass) {
            const g = positionGeometry
            const bend = sin(t.mul(1.6).add(g.x)).mul(0.17).sub(this.flow)
            m.positionNode = vec3(g.x, g.y, g.z.add(bend.mul(smoothstep(-5, -0.3, g.y))))
        }
        const paint = attribute('pigment', 'vec3')
        const light = dot(normalWorld, normalize(vec3(-0.65, 0.87, 0.45)))
            .mul(0.25)
            .add(0.84)
            .clamp(0.66, 1.09)
        const lit = paint.mul(vec3(light, light.mul(0.88).add(0.12), light.mul(0.7).add(0.3)))
        const sunlit = smoothstep(this.width, this.width.add(3), p.z.sub(this.shadow).add(p.y.mul(0.5)).abs())
            .mul(0.5)
            .add(0.5)
        const air = mix(lit.mul(sunlit), vec3(0.88, 0.945, 0.89), smoothstep(16, 190, range).mul(0.85))
        const underwater = p.y.negate().max(0)
        const wet = smoothstep(-0.12, 0.21, underwater).max(this.below)
        const uv = p.xz.add(p.y.mul(vec2(-0.32, -0.55)))
        const first = texture(this.map, uv.mul(0.137).add(t.mul(vec2(0.024, 0.018))))
        const second = texture(
            this.map,
            uv
                .mul(0.103)
                .sub(t.mul(vec2(0.016, 0.022)))
                .add(first.gb.mul(0.036)),
        )
        const net = first.r.add(second.r).mul(0.34).add(first.a.mul(0.06))
        const shade = smoothstep(
            0.12,
            0.52,
            p.z
                .sub(this.hem)
                .add(sin(p.x.mul(0.7)))
                .abs(),
        )
        const attenuation = exp(vec3(-0.157, -0.052, -0.021).mul(underwater.add(range.mul(0.32))))
        const sand = lit.mul(attenuation).mul(net.add(0.86)).mul(shade.mul(0.51).add(0.49))
        const bottom = smoothstep(0.7, 3, underwater).mul(this.hollow)
        const water = mix(waterColor(ray), sand, exp(range.mul(-0.073))).mul(bottom.mul(-0.91).add(1))
        m.fragmentNode = finish(mix(air, water.mul(sunlit), wet).mul(this.close.oneMinus()))
        return m
    }
}
