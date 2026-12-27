import { Vector3, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'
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
const sun = normalize(vec3(-0.207, 0.276, -1))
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
    const deep = exp(depth.mul(-0.073))
    const top = smoothstep(-0.6, 1, dir.y)
    return mix(vec3(0.012, 0.038, 0.088), mix(vec3(0.024, 0.215, 0.382), vec3(0.1, 0.734, 0.794), top), deep)
}
export class Light {
    readonly time = uniform(0)
    readonly swell = uniform(1)
    readonly windowRadius = uniform(0.56)
    readonly iris = uniform(0)
    readonly below = uniform(0)
    readonly flow = uniform(0)
    readonly boat = uniform(new Vector3())
    readonly hem = uniform(100)
    readonly shadow = uniform(100)
    readonly width = uniform(6)
    readonly hollow = uniform(0)
    readonly close = uniform(0)
    readonly map = ripples()
    readonly sky = new MeshBasicNodeMaterial({ side: DoubleSide, depthWrite: false })
    readonly sea = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false })
    readonly paint = this.land(false)
    readonly lift = uniform(0)
    readonly grass = this.land(true)
    readonly sand = this.land(false, true)

    // Project the viewing ray onto the plane normal to the incoming sunlight. All the
    // shafts converge at the refracted sun, with parallax from the moving wave field.
    shafts() {
        const d = ray.xz.add(ray.y.mul(vec2(0.22, 0.49)))
        const fan = d.div(length(d).add(0.11))
        const q = fan.mul(vec2(1.9, 0.39)).add(cameraPosition.xz.mul(0.027))
        const a = texture(this.map, q.add(this.time.mul(vec2(0.009, -0.028)))).g
        const b = texture(this.map, q.mul(2.1).sub(this.time.mul(vec2(0.018, 0.014)))).r
        const lobe = dot(ray, normalize(vec3(-0.22, 1, -0.49)))
            .mul(0.5)
            .add(0.5)
        const strength = a.mul(a).mul(0.22).add(b.mul(0.088)).mul(lobe).mul(this.below)
        return vec3(0.58, 0.98, 1)
            .mul(strength)
            .mul(exp(depth.mul(-0.1)))
    }
    constructor() {
        const skyMix = this.below.max(smoothstep(0, 0.02, ray.y.negate()))
        this.sky.fragmentNode = finish(
            mix(sky(ray), waterColor(ray).add(this.shafts()), skyMix).mul(this.close.oneMinus()),
        )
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
        const cap = texture(this.map, uv.mul(vec2(0.74, 1.67)).add(t.mul(vec2(0.061, 0.13)))).gb
        const v = slope
            .add(fine.sub(0.5).mul(0.15))
            .add(wide.sub(0.5).mul(0.17))
            .add(cap.sub(0.5).mul(0.105))
            .mul(this.swell)
        const normal = normalize(vec3(v.x, 1, v.y))
        const reflected = reflect(ray, normal)
        const grazing = pow(dot(ray, normal).abs().oneMinus().clamp(), 3)
        const spark = dot(reflected, sun)
        const glint = smoothstep(0.998, 0.9996, spark).add(pow(spark.max(0), 87).mul(0.24))
        const sea = mix(vec3(0.015, 0.73, 0.67), vec3(0.012, 0.386, 0.529), smoothstep(1, 15, range))
        const offshore = smoothstep(15, 42, positionWorld.z.negate())
        const body = mix(sea, vec3(0.012, 0.216, 0.375), offshore.mul(0.9))
        const band = smoothstep(-0.12, 0.33, reflected.y)
        const blue = mix(vec3(0.02, 0.55, 0.6), vec3(0.67, 0.96, 1), band)
        const reflection = mix(body, blue, grazing.mul(0.81).add(0.08))
        const cuts = smoothstep(0.13, 0.19, v.y).mul(smoothstep(0.58, 0.83, cap.x))
        // Intersect the reflected ray with a broadside through the mast. Broken
        // triangles of sail color track the real waves without another scene pass.
        const path = this.boat.z.sub(positionWorld.z).div(reflected.z.abs().max(0.11))
        const hit = positionWorld.sub(this.boat).add(reflected.mul(path.abs()))
        const across = hit.x.abs().add(hit.y.max(0).mul(0.51))
        const reach = smoothstep(0.03, 0.27, reflected.y)
            .mul(smoothstep(0.05, 0.86, reflected.z.negate()))
            .mul(smoothstep(-0.6, 0.3, path).oneMinus())
            .mul(smoothstep(3.24, 3.56, across).oneMinus())
            .mul(smoothstep(-0.4, 0.1, hit.y))
        const sail = mix(vec3(1, 0.39, 0.21), honey, smoothstep(0.3, 1, hit.y))
        const wake = mix(reflection, sail, reach.mul(0.57))
        const air = mix(wake, honey, glint.add(cuts).clamp())
        // A wide-angle mask compresses Snell's cone when looking straight up. A small
        // slope changes the rim a great deal more than the center of the window.
        const radius = this.windowRadius.mul(this.iris.mul(-0.94).add(1)).max(0.021)
        const glass = ray.xz.div(ray.y.max(0.04)).div(radius).add(v.mul(0.46))
        const r = length(glass)
        const window = smoothstep(0.965, 1.025, r).oneMinus()
        const rim = smoothstep(0.006, 0.045, r.sub(1.01).abs()).oneMinus()
        const roll = texture(this.map, uv.mul(0.045).add(t.mul(0.011))).gb
        const curl = texture(this.map, uv.mul(vec2(0.22, 0.38)).add(roll.mul(0.28)).sub(t.mul(0.023)))
        const sheen = cap.x.mul(0.14).add(curl.g.mul(0.83)).add(v.y.mul(0.67)).add(roll.x.mul(0.53)).sub(0.47)
        const mirror = mix(waterColor(ray).mul(0.7), vec3(0.41, 0.82, 0.84), smoothstep(0.06, 0.92, sheen))
        const silver = mirror.add(rim.mul(0.39)).add(smoothstep(0.75, 0.93, sheen).mul(0.28))
        const hot = length(glass.add(vec2(0.21, 0.5)))
        const skyLight = mix(vec3(0.4, 0.89, 1), honey, smoothstep(0.16, 1.15, r))
        const disc = mix(skyLight, honey, smoothstep(0.09, 0.14, hot).oneMinus())
        const under = mix(silver, disc.add(exp(hot.mul(-4)).mul(0.37)), window)
        const ceiling = mix(waterColor(ray), under, exp(depth.mul(-0.028))).add(this.shafts())
        const light = smoothstep(this.width, this.width.add(3), positionWorld.z.sub(this.shadow).abs())
            .mul(0.54)
            .add(0.46)
        const rgb = mix(air.mul(light), ceiling, this.below).mul(this.close.oneMinus())
        const opacity = clamp(
            grazing
                .mul(0.61)
                .add(0.32)
                .add(glint)
                .add(cuts)
                .add(smoothstep(4, 20, range)),
        )
        this.sea.fragmentNode = vec4(rgb.mul(rgb), mix(opacity, window.mul(-0.1).add(1), this.below))
        this.sea.forceSinglePass = true
    }
    land(grass: boolean, shelf = false) {
        const m = new MeshBasicNodeMaterial({ side: DoubleSide })
        const p = positionWorld
        const t = this.time
        if (grass || shelf) {
            const g = positionGeometry
            const d = g.xz.add(vec2(5, 8))
            const arch = this.lift.mul(exp(dot(d, d).mul(-0.019)))
            const bend = sin(t.mul(1.6).add(g.x)).mul(0.17).sub(this.flow)
            const z = grass ? g.z.add(bend.mul(smoothstep(-5, -0.3, g.y))) : g.z
            m.positionNode = vec3(g.x, g.y.add(arch), z)
        }
        const paint = attribute('pigment', 'vec3')
        const light = dot(normalWorld, normalize(vec3(-0.65, 0.87, 0.45)))
            .mul(0.19)
            .add(0.93)
            .clamp(0.66, 1.09)
        const lit = paint.mul(vec3(light, light.mul(0.88).add(0.12), light.mul(0.7).add(0.3)))
        const sunlit = smoothstep(this.width, this.width.add(3), p.z.sub(this.shadow).add(p.y.mul(0.5)).abs())
            .mul(0.5)
            .add(0.5)
        const air = mix(lit.mul(sunlit), vec3(0.88, 0.945, 0.89), smoothstep(17, 116, range).mul(0.84))
        const underwater = p.y.negate().max(0)
        const wet = smoothstep(-0.12, 0.21, p.y.negate()).max(this.below)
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
        const keels = length(uv.sub(this.boat.xz).mul(vec2(0.31, 0.78)))
        const cast = shelf ? smoothstep(0.6, 1.27, keels).mul(0.4).add(0.6) : 1
        const sand = lit.mul(attenuation).mul(net.add(0.86)).mul(shade.mul(0.51).add(0.49)).mul(cast)
        const bottom = smoothstep(0.7, 3, underwater).mul(this.hollow)
        const water = mix(waterColor(ray), sand, exp(range.mul(-0.073))).mul(bottom.mul(-0.91).add(1))
        m.fragmentNode = finish(
            mix(air, water.mul(sunlit).add(this.shafts().mul(smoothstep(0, 11, range))), wet).mul(
                this.close.oneMinus(),
            ),
        )
        return m
    }
}
