import {
    AdditiveBlending,
    Vector3,
    DataTexture,
    DoubleSide,
    LinearFilter,
    LinearMipmapLinearFilter,
    RepeatWrapping,
} from 'three'
import {
    atan,
    attribute,
    cameraPosition,
    Fn,
    Discard,
    modelWorldMatrix,
    cos,
    dot,
    exp,
    fract,
    float,
    length,
    mix,
    normalize,
    normalWorld,
    positionGeometry,
    positionWorld,
    pow,
    reflect,
    refract,
    sqrt,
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

import { panorama, fabric } from './art.ts'
import { Focus } from './caustic.tsl.ts'
import { chop } from './chop.ts'
import { Optics } from './optics.ts'
import { hash } from './paint.ts'
import { waves } from './spectrum.tsl.ts'
import { Sunlight } from './sunlight.tsl.ts'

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
const sun = normalize(vec3(-0.216, 0.265, -1))
const honey = vec3(1, 0.97, 0.8)
const ray = normalize(positionWorld.sub(cameraPosition))
const range = length(positionWorld.sub(cameraPosition))
const depth = cameraPosition.y.negate().max(0)
function finish(rgb: Ray) {
    return vec4(rgb.mul(rgb), 1)
}
function sky(dir: Ray) {
    const y = dir.y.max(0)
    const theta = atan(dir.x, dir.z.negate().max(0.09))
    const front = theta
        .mul(0.159154943)
        .add(sin(theta).mul(0.143))
        .add(sin(theta.mul(2)).mul(0.025))
        .add(0.41)
    const inland = dir.x.mul(0.355).add(0.57)
    const u = mix(front, inland, smoothstep(-0.28, 0.34, dir.z))
    const v = y.mul(0.95).add(0.019)
    const clouds = texture(panorama, vec2(u, v)).rgb
    const high = mix(clouds, vec3(0.093, 0.372, 0.779), smoothstep(0.73, 1, y))
    const disc = dot(dir, sun).max(0)
    const base = mix(vec3(1, 0.869, 0.69), high, smoothstep(-0.1, 0.14, y))
    const aureole = vec3(0.32, 0.11, 0.024)
        .mul(pow(disc, 14))
        .add(vec3(0.26, 0.15, 0.036).mul(pow(disc, 181)))
    const envelope = pow(disc, 513).mul(vec3(0.26, 0.15, 0.07))
    return mix(base.add(aureole).add(envelope), vec3(1.85, 1.67, 1.19), smoothstep(0.9982, 0.99845, disc))
}
function waterColor(dir: Ray) {
    const deep = exp(depth.mul(-0.073))
    const top = smoothstep(-0.6, 1, dir.y)
    return mix(vec3(0.012, 0.038, 0.088), mix(vec3(0.024, 0.215, 0.382), vec3(0.1, 0.734, 0.794), top), deep)
}
export class Light {
    readonly optics = new Optics()
    readonly mapping = uniform(0)
    readonly mirroring = uniform(0)
    readonly sounding = uniform(4)
    readonly bearing = uniform(0)
    readonly swimming = uniform(0)
    readonly cycle = uniform(0)
    readonly brace = uniform(0)
    readonly squeeze = uniform(0)
    readonly time = uniform(0)
    readonly swell = uniform(1)
    readonly windowRadius = uniform(0.56)
    readonly iris = uniform(0)
    readonly below = uniform(0)
    readonly flow = uniform(0)
    readonly loop = uniform(new Vector3())
    readonly course = uniform(0)
    readonly boat = uniform(new Vector3())
    readonly hem = uniform(100)
    readonly shadow = uniform(100)
    readonly width = uniform(6)
    readonly hollow = uniform(0)
    readonly gulf = uniform(0)
    readonly close = uniform(0)
    readonly map = ripples()
    readonly sky = new MeshBasicNodeMaterial({ side: DoubleSide, depthWrite: false })
    readonly glimmer = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending })
    readonly sea = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false })
    readonly sunlight = new Sunlight()
    readonly focus = new Focus(this)
    readonly paint = this.land(false)
    readonly hands = this.land(false)
    readonly lift = uniform(0)
    readonly coast = this.land(false, false, 'shore')
    readonly dune = this.land(false, false, 'dune')
    readonly fish = this.land(false, false, 'scales')
    readonly patina = this.land(false, false, 'metal')
    readonly vinyl = this.land(false, false, 'vinyl')
    readonly hull = this.land(false, false, 'wood')
    readonly linen = this.land(false, false, 'cloth')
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
        // Integrate light scattered towards the eye along the first metres of the ray.
        const scatter = (metres: number) => {
            const hit = ray.mul(metres)
            const path = hit.xz.add(cameraPosition.y.add(hit.y).add(3).mul(0.34))
            return texture(this.focus.tex.texture, path.div(18).add(0.5)).r.mul(
                smoothstep(6, 9, length(path)).oneMinus(),
            )
        }
        const glow = scatter(0.82)
            .add(scatter(2.56))
            .add(scatter(4.15))
            .add(scatter(6.9))
            .mul(0.114)
            .mul(this.sunlight.on)
        const strength = a.mul(a).mul(0.119).add(b.mul(0.052)).add(glow).mul(lobe).mul(this.below)
        return vec3(0.58, 0.98, 1)
            .mul(strength)
            .mul(exp(depth.mul(-0.1)))
    }
    background() {
        return waterColor(ray)
            .mul(smoothstep(0.17, 0.92, ray.y.negate()).mul(this.gulf).mul(-0.755).add(1))
            .add(this.shafts())
    }
    constructor() {
        this.hands.transparent = true
        this.hands.forceSinglePass = true
        const skyMix = this.below.max(smoothstep(0, 0.02, ray.y.negate()))
        this.sky.fragmentNode = finish(mix(sky(ray), this.background(), skyMix).mul(this.close.oneMinus()))
        const p = positionGeometry
        const t = this.time
        // A narrow return off the crimp in the painter. It is brightest
        // along the incoming leg and falls away as the metal rolls past.
        const axis = p.x.add(p.y.mul(0.18))
        const hotLine = p.y.sub(axis.mul(0.126)).abs()
        const streak = exp(hotLine.mul(-122).sub(axis.abs().mul(8)))
        const glow = exp(length(p.xy).mul(-17))
        const lobe = dot(ray, normalize(vec3(-0.382, -0.068, 1))).clamp()
        const angle = smoothstep(0.934, 0.996, lobe).mul(smoothstep(1.7, 3.4, range))
        const flash = sin(t.mul(5.1)).mul(0.35).add(0.65).mul(angle).mul(this.below.oneMinus())
        this.glimmer.fragmentNode = vec4(vec3(0.82, 1, 1.12).mul(streak.mul(4.9).add(glow.mul(1.92))), flash)
        const world = modelWorldMatrix.mul(vec4(p, 1))
        const wave = waves(world.xz, t)
        // At a grazing angle the projected mesh can no longer resolve a crest.
        // Ease its relief into a continuous sheet before it folds across the eye.
        const shoreward = length(world.xz.sub(cameraPosition.xz))
        const relief = this.swell.mul(smoothstep(6, 24, shoreward).mul(this.below).oneMinus())
        const displace = wave.drift.mul(relief)
        this.sea.positionNode = vec3(p.x.add(displace.x), wave.height.mul(relief), p.z.add(displace.y))
        const slope = wave.slope.toVarying()
        const breaking = wave.wake.toVarying()
        const uv = positionWorld.xz
        const field = chop()
        const bend = texture(field, uv.mul(0.063).add(t.mul(vec2(-0.03, 0.024))))
        const drift = uv.add(bend.rg.mul(0.17))
        const wide = texture(field, drift.mul(0.157).add(t.mul(vec2(0.047, -0.084)))).rg
        const fine = texture(
            field,
            vec2(drift.x.add(drift.y.mul(0.61)), drift.y.sub(drift.x.mul(0.46)))
                .mul(vec2(0.438, 0.573))
                .add(t.mul(vec2(-0.114, 0.065))),
        )
        const cap = texture(field, drift.mul(vec2(1.73, 2.68)).add(fine.rg.mul(0.23)).sub(t.mul(0.134)))
        const detail = slope
            .mul(1.31)
            .add(wide.sub(0.5).mul(0.34))
            .add(fine.rg.sub(0.5).mul(0.21))
            .add(cap.rg.sub(0.5).mul(0.135))
            .add(bend.rg.sub(0.5).mul(0.18))
            .mul(this.swell)
        // Sample the long spectrum in world space out past the fine mesh.
        // Interpolating vertex slopes at this scale prints the grid on the sky.
        const broad = waves(uv, t, 6).slope.mul(1.21).add(bend.rg.sub(0.5).mul(0.34)).mul(this.swell)
        const spread = smoothstep(3, 12, length(uv.sub(cameraPosition.xz))).mul(this.below)
        const v = mix(detail, broad, spread)
        const normal = normalize(vec3(v.x, 1, v.y))
        const reflected = reflect(ray, normal)
        const grazing = pow(dot(ray, normal).abs().oneMinus().clamp(), 3)
        const spark = dot(reflected, sun)
        const hotSpot = pow(spark.max(0), 1280)
        const flake = pow(spark.max(0), 227).mul(smoothstep(0.46, 0.68, cap.g))
        const glint = hotSpot
            .mul(4.3)
            .add(pow(spark.max(0), 76).mul(0.23))
            .add(flake.mul(1.69))
        const sea = mix(vec3(0.006, 0.619, 0.548), vec3(0.007, 0.282, 0.449), smoothstep(0.3, 8, range))
        const offshore = smoothstep(12, 42, positionWorld.z.negate())
        const crest = smoothstep(0.016, 0.217, positionWorld.y).mul(smoothstep(-0.16, 0.16, v.y))
        const body = mix(sea, vec3(0.012, 0.15, 0.31), offshore.mul(0.88))
            .mul(v.y.mul(0.86).add(0.87))
            .add(vec3(0.069, 0.34, 0.246).mul(crest))
        const forward = vec2(sin(this.bearing), cos(this.bearing).negate())
        const right = vec2(forward.y.negate(), forward.x)
        // Project from the virtual eye. The depth in a planar reflection
        // tells us how far the disturbed ray travels *after* meeting the wave.
        // Near the hull that can be a few centimetres.
        const origin = uv.sub(cameraPosition.xz)
        const height = positionWorld.y.add(cameraPosition.y.max(0.046))
        const base = vec3(origin.x, height, origin.y)
        const ahead = dot(origin, forward)
        const across = dot(origin, right).div(1.8)
        const projection = vec2(across, height.negate()).div(ahead.max(0.001))
        const mirrorMap = this.optics.reflection.texture
        const reach = texture(mirrorMap, projection.mul(0.5).add(0.5).clamp()).level(float(2)).a.mul(24)
        const travel = reach.sub(length(base)).clamp(0, 16)
        const aimed = base.add(reflected.mul(travel))
        const onMirror = vec2(dot(aimed.xz, right).div(1.8), aimed.y.negate()).div(dot(aimed.xz, forward).max(0.001))
        const image = texture(mirrorMap, onMirror.mul(0.5).add(0.5).clamp()).bias(float(0.63))
        const edge = smoothstep(0.76, 0.99, onMirror.x.abs().max(onMirror.y.abs()))
        const lowAngle = smoothstep(-0.04, 0.084, aimed.y.div(length(aimed).max(0.01)))
        const blue = mix(sky(reflected), sqrt(image.rgb), edge.oneMinus().mul(lowAngle)).mul(vec3(1, 0.966, 0.931))

        // Solve the sand separately from the first metre of the ray. Never
        // project a silhouette's filtered depth back across metres of sand.
        // Filter paint and coverage together, in linear light.
        const path = refract(ray, normal, 0.751)
        const dir = path.xz.div(path.y.negate().max(0.28))
        const atlas = this.optics.bed.texture
        const sample = (metres: Node<'float'> | number) => {
            const hit = origin.add(dir.mul(positionWorld.y.add(metres)))
            return texture(atlas, hit.mul(0.05).add(0.5).clamp())
        }
        const guess = sample(this.sounding)
        const metres = guess.a.mul(16).clamp(this.sounding.sub(1.4).max(0.78), this.sounding.add(1.4))
        const bottom = sample(metres)
        const agreement = smoothstep(0.84, 2.41, metres.sub(bottom.a.mul(16)).abs()).oneMinus()
        const trans = smoothstep(0.45, 4.3, range).oneMinus()
        const attenuation = vec3(-0.194, -0.084, -0.139).div(path.y.negate().max(0.21))
        const sand = mix(body, sqrt(bottom.rgb), exp(attenuation.mul(metres)).mul(agreement))
        const waterline = origin.add(dir.mul(positionWorld.y.add(0.058).clamp(-0.09, 0.22)))
        const hullMap = texture(this.optics.contact.texture, waterline.div(12).add(0.5).clamp()).bias(float(1.1))
        const paint = sqrt(hullMap.rgb.div(hullMap.a.max(0.03))).mul(vec3(0.63, 0.88, 0.94))
        const through = mix(sand, paint, hullMap.a.mul(0.83))
        const clear = mix(body, through, trans)
        const fresnel = grazing.mul(0.86).add(0.042)
        const wake = mix(clear, blue, fresnel)
        // Compression entrains air. Vary the coverage over the crest, but
        // advect the bubbles with the water itself, not the capillary normal.
        const patch = wide.x.mul(0.17).add(fine.y.mul(0.13)).add(bend.b.mul(0.084))
        const trail = breaking.add(patch).mul(this.swell)
        const cuts = smoothstep(0.48, 0.99, trail)
        const sheet = uv.sub(displace.toVarying()).add(t.mul(vec2(0.081, 0.032)))
        const film = sheet.add(bend.rg.mul(0.018))
        const pearls = texture(field, film.mul(3.86)).a
        const spindrift = vec2(sheet.x.sub(sheet.y.mul(0.63)), sheet.y.add(sheet.x.mul(0.63)))
        const spray = texture(field, spindrift.mul(6.61).add(t.mul(vec2(0.126, -0.09)))).a
        const tear = smoothstep(0.21, 0.84, fine.b.mul(0.59).add(cap.b.mul(0.41)))
        const cells = pearls.mul(1.25).add(spray.mul(1.02)).add(0.08).mul(tear.mul(0.81).add(0.47))
        const local = positionWorld.xz.sub(this.loop.xz)
        const along = vec2(cos(this.course), sin(this.course)).mul(1.18)
        const contour = length(local.sub(along)).min(length(local.add(along)))
        const ringFoam = smoothstep(0.12, 0.31, contour).oneMinus().mul(this.loop.y)
        const hull = length(positionWorld.xz.sub(this.boat.xz).mul(vec2(0.32, 1.01)))
        const ruffle = smoothstep(0.92, 1.22, hull).oneMinus().add(ringFoam).mul(this.swell)
        const bubbles = smoothstep(0.41, 0.92, fine.x.add(wide.y.mul(0.47))).mul(ruffle)
        const swash = positionWorld.z
            .sub(22.61)
            .sub(sin(uv.x.mul(0.77)).mul(0.44))
            .sub(sin(uv.x.mul(1.852)).mul(0.23))
        const lip = swash.sub(positionWorld.y.mul(2.42)).add(fine.y.mul(0.17))
        const wash = smoothstep(-0.39, 0.9, lip).mul(tear.add(0.3))
        const froth = cuts.add(bubbles).add(wash).clamp().mul(cells).clamp()
        const air = mix(wake, vec3(0.865, 1, 0.996), froth).add(vec3(1, 0.67, 0.34).mul(glint))
        // A wide-angle mask compresses Snell's cone when looking straight up. A small
        // slope changes the rim a great deal more than the center of the window.
        const radius = this.windowRadius.mul(this.iris.mul(-0.94).add(1)).max(0.021)
        const glass = ray.xz.div(ray.y.max(0.04)).div(radius).add(v.mul(0.46))
        const r = length(glass)
        const window = smoothstep(0.965, 1.025, r).oneMinus()
        const rim = smoothstep(0.006, 0.045, r.sub(1.01).abs()).oneMinus()
        // The underside returns the seabed at grazing angles. The same wave
        // normals dilate a bright, circular view of the sky inside the cone.
        const downward = normalize(vec3(reflected.x, reflected.y.min(-0.1), reflected.z))
        const floorPath = origin.add(downward.xz.mul(3.2).div(downward.y.abs()))
        const reflection = texture(atlas, floorPath.mul(0.05).add(0.5).clamp())
        const near = smoothstep(4.9, 9.83, length(floorPath)).oneMinus().mul(this.sunlight.on)
        const shimmer = mix(wide.x.add(fine.y.mul(0.57)).mul(0.39), bend.b.mul(0.24).add(0.18), spread)
        const foam = shimmer.add(v.x.mul(0.81)).sub(v.y.mul(0.74))
        const dark = waterColor(ray).mul(0.47)
        const falloff = exp(depth.mul(-0.066))
        const feather = sin(uv.x.mul(0.18).add(uv.y.mul(0.067)).add(t.mul(0.164)))
        const color = vec3(0.21, 0.747, 0.748).mul(falloff.mul(0.61).add(0.54))
        const mirror = mix(dark, color, smoothstep(0.04, 0.812, foam.add(feather.mul(0.083))))
        const fromSand = mix(mirror, sqrt(reflection.rgb).mul(vec3(0.66, 0.86, 0.87)), near.mul(0.63))
        const silver = fromSand.add(rim.mul(0.38)).add(smoothstep(0.58, 0.86, foam).mul(0.39).mul(falloff))
        const hot = length(glass.add(vec2(0.21, 0.5)))
        const looking = normalize(vec3(glass.x, r.oneMinus().max(0.01).mul(0.77), glass.y))
        const skyLight = mix(sky(looking), vec3(0.59, 0.934, 1.11), 0.42)
        const disc = mix(skyLight, honey, smoothstep(0.61, 1.05, r)).add(
            smoothstep(0.046, 0.094, hot).oneMinus().mul(1.35),
        )
        const under = mix(silver, disc.add(exp(hot.mul(-4)).mul(0.37)), window)
        // Extinguish a reflected ray by its path through water, including
        // the nearly horizontal return. Overhead light still travels directly.
        const pathLength = range.sub(depth).max(0)
        const extinction = exp(pathLength.sub(3).max(0).mul(-0.104)).mul(smoothstep(18, 43, pathLength).oneMinus())
        const distanceFog = exp(depth.mul(-0.042)).mul(extinction)
        const lastLight = window.add(rim.mul(0.58)).mul(exp(depth.mul(-0.022)))
        const gleamBelow = exp(hot.mul(-1.176)).mul(distanceFog).mul(0.59)
        const ceiling = mix(waterColor(ray), under, distanceFog.max(lastLight))
            .add(this.shafts())
            .add(vec3(0.09, 0.42, 0.51).mul(gleamBelow))
        const light = smoothstep(this.width, this.width.add(3), positionWorld.z.sub(this.shadow).abs())
            .mul(0.54)
            .add(0.46)
        const cast = this.sunlight.visibility().mul(0.37).add(0.63)
        const rgb = mix(air.mul(light).mul(cast), ceiling, this.below).mul(this.close.oneMinus())
        this.sea.fragmentNode = vec4(rgb.mul(rgb), 1)
        this.sea.forceSinglePass = true
    }
    land(
        grass: boolean,
        shelf = false,
        surface: 'wood' | 'cloth' | 'vinyl' | 'metal' | 'scales' | 'dune' | 'shore' | 'paint' = 'paint',
    ) {
        const m = new MeshBasicNodeMaterial({ side: DoubleSide })
        const p = positionWorld
        const t = this.time
        if (grass || shelf) {
            const g = positionGeometry
            const d = g.xz.add(vec2(5, 8))
            const arch = this.lift.mul(exp(dot(d, d).mul(-0.019)))
            const bend = sin(t.mul(1.39).add(g.x).add(g.y.mul(2.14)))
                .mul(0.156)
                .add(sin(g.z.mul(0.75).add(t.mul(0.84))).mul(0.13))
                .sub(this.flow)
            const z = grass ? g.z.add(bend.mul(smoothstep(-5, -0.3, g.y))) : g.z
            m.positionNode = vec3(g.x, g.y.add(arch), z)
        }
        const at = positionGeometry
        const raw = attribute('pigment', 'vec3')
        const n = normalize(normalWorld)
        const sunward = dot(n, normalize(vec3(-0.51, 0.81, -0.6)))
        const direct = sunward.mul(0.82).add(0.18).clamp().mul(this.sunlight.visibility())
        const ambient = mix(vec3(0.457, 0.454, 0.558), vec3(0.69, 0.786, 0.91), n.y.mul(0.5).add(0.5))
        const surf = smoothstep(-0.12, 1.72, p.y)
            .oneMinus()
            .mul(smoothstep(-0.7, 0.12, p.y))
        const moving = this.focus.sample().mul(this.sunlight.on)
        const bounce = vec3(0.029, 0.194, 0.225).mul(surf).mul(moving.mul(1.21).add(0.46))
        const light = ambient.add(direct.mul(vec3(0.82, 0.603, 0.37))).add(bounce)
        const fresnel = pow(dot(n, ray).abs().oneMinus().clamp(), 3)
        const gleam = pow(dot(normalize(sun.sub(ray)), n).abs(), 89)
        const reflected = vec3(1, 0.85, 0.61).mul(gleam.mul(0.61).add(fresnel.mul(0.108)))
        let lit: Ray = raw.mul(light).add(reflected)
        if (surface === 'shore') {
            const green = smoothstep(0.06, 0.23, raw.g.sub(raw.b.max(raw.r.mul(0.81))))
            const gust = sin(at.x.add(at.z.mul(0.57)).add(t.mul(1.7)))
            const flutter = sin(at.x.mul(3.77).add(at.y.mul(6.31)).sub(t.mul(3.87)))
            const move = gust.mul(0.047).add(flutter.mul(0.012)).mul(green)
            m.positionNode = at.add(vec3(move, move.mul(0.13), move.mul(0.45)))
            const plane = vec2(at.x.add(at.z.mul(0.74)), at.y.sub(at.z.mul(0.22)))
            const mottling = texture(fabric, fract(plane.mul(0.463)).mul(0.467).add(vec2(0.515, 0.516))).g
            const grain = texture(this.map, plane.mul(0.13)).r
            const broken = grain.mul(0.33).add(mottling.mul(0.91)).sub(0.756)
            const fade = smoothstep(14, 46, range).oneMinus()
            const damp = smoothstep(0.02, 0.42, p.y.add(broken.mul(0.41)))
            const stain = mix(vec3(0.48, 0.59, 0.63), vec3(1), damp)
            const edge = smoothstep(0.71, 0.94, grain).mul(green)
            lit = lit
                .mul(stain)
                .mul(broken.mul(fade).add(0.957))
                .add(edge.mul(vec3(0.14, 0.16, 0.038)))
        }
        if (surface === 'metal') {
            const section = at.xy.add(at.z.mul(vec2(0.56, 0.21)))
            const tile = fract(section.mul(0.34).add(0.243)).sub(0.5).abs().mul(0.944).add(vec2(0.512, 0.014))
            const rust = texture(fabric, tile).rgb
            const pits = texture(this.map, section.mul(1.062)).g
            const distance = length(at.xy)
            const seat = smoothstep(0.726, 0.832, distance).mul(smoothstep(0.83, 0.9, distance).oneMinus())
            const fillet = smoothstep(0.101, 0.213, distance)
            const cavities = seat.mul(-0.68).add(1).mul(fillet.mul(0.38).add(0.62))
            const clean = smoothstep(0.54, 0.77, raw.g)
            const wash = raw.mul(0.74).add(rust.mul(0.598))
            const oxide = mix(wash.mul(cavities).mul(pits.mul(0.78).add(0.48)), raw.mul(0.991), clean)
            const streak = pow(dot(n, normalize(vec3(0.66, 0.54, -0.73))).abs(), 12)
            const specular = streak.mul(clean.mul(0.32).add(0.227)).add(fresnel.mul(0.33))
            const patina = vec3(0.047, 0.182, 0.143).mul(smoothstep(0.45, 0.59, rust.g.sub(rust.r.mul(0.12))))
            lit = oxide
                .mul(light.add(0.25))
                .add(patina)
                .add(specular.mul(vec3(1.25, 1.19, 0.96)))
        }
        if (surface === 'scales') {
            const atRest = attribute('shoal', 'vec3')
            const body = at.sub(atRest)
            const swing = t.mul(1.62).add(atRest.z.mul(0.38)).add(atRest.x.mul(0.43))
            const face = sin(swing)
                .mul(0.61)
                .add(sin(swing.add(atRest.y.mul(11))).mul(0.37))
            const roll = cos(swing.mul(1.223).add(atRest.x)).mul(0.21)
            const wag = sin(swing.mul(6.45).sub(body.z.mul(14)))
                .mul(smoothstep(0.029, 0.35, body.z))
                .mul(0.092)
            const fins = body.x.add(wag)
            const rotated = vec3(
                fins
                    .mul(cos(face))
                    .add(body.z.mul(sin(face)))
                    .add(roll.mul(body.y)),
                body.y.add(sin(swing).mul(0.141)).sub(fins.mul(roll)).add(body.z.mul(roll)),
                body.z.mul(cos(face)).sub(fins.mul(sin(face))),
            )
            m.positionNode = atRest.add(rotated)
            const angle = sin(swing.add(0.72)).mul(0.46)
            const glitter = pow(dot(n, normalize(vec3(angle.add(0.93), 0.12, angle))).abs(), 12)
            const glint = cos(body.y.mul(548).add(body.z.mul(351)))
                .mul(0.11)
                .add(0.92)
            const flash = vec3(1.26, 1.36, 1.54)
                .mul(glitter)
                .mul(smoothstep(0.21, 0.64, raw.g))
                .mul(glint)
            lit = lit.mul(1.41).add(flash)
        }
        if (surface === 'dune' || shelf) {
            const sandUV = at.xz.add(sin(at.zx.mul(3)).mul(0.024))
            const sandgrain = texture(
                fabric,
                fract(sandUV.mul(0.29).add(0.21)).sub(0.5).abs().mul(0.946).add(vec2(0.515, 0.516)),
            )
            const corrugation = cos(
                at.z
                    .mul(21)
                    .add(sin(at.x.mul(4)))
                    .add(sin(at.z.mul(2.7).add(at.x.mul(1.3)))),
            )
            const ridges = corrugation.mul(0.066).add(shelf ? 0.921 : 0.806)
            const damp = smoothstep(0.14, 0.48, at.y.add(sin(at.x.mul(3).add(t.mul(1.36))).mul(0.064)))
            const washed = mix(vec3(0.63, 0.64, 0.79), vec3(0.99, 1.03, 1.09), damp)
            lit = lit
                .mul(sandgrain.g.mul(1.25).add(0.085))
                .mul(ridges)
                .mul(shelf ? vec3(1) : washed)
            if (!shelf) {
                const waterline = sin(at.x.mul(1.34).add(t.mul(2.5)))
                    .mul(0.037)
                    .add(sin(t.mul(1.74)).mul(0.095))
                const froth = smoothstep(0.017, 0.092, at.y.sub(waterline).sub(0.137).sub(sandgrain.r.mul(0.078)).abs())
                lit = mix(lit, vec3(0.91, 1, 0.967), froth.oneMinus().mul(smoothstep(0.56, 0.88, sandgrain.g)))
            }
        }
        if (surface === 'vinyl') {
            const vinyl = texture(this.map, at.xy.mul(1.58).add(at.z.mul(2.3)))
            const side = dot(n, normalize(vec3(-0.54, 0.88, 0.28)))
                .mul(0.39)
                .add(0.59)
            const hot = pow(dot(n, normalize(vec3(-0.54, 0.87, 0.64))).abs(), 17)
            const glint = pow(dot(n, normalize(sun.sub(ray))).abs(), 68)
            lit = raw
                .mul(vec3(1.096, 0.938, 0.86))
                .mul(side.mul(0.73).add(0.56))
                .add(vec3(1, 0.81, 0.51).mul(glint.add(hot.mul(0.44))))
                .add(fresnel.mul(vec3(0.59, 0.39, 0.22)))
                .mul(vinyl.g.mul(0.11).add(0.941))
                .add(vec3(0.03, 0.09, 0.111).mul(n.y.negate().max(0)).mul(moving.add(0.6)))
        }
        if (surface === 'cloth') {
            const billow = sin(at.x.abs().mul(3.05).div(at.y.negate().mul(0.54).add(3.7))).abs()
            const breeze = sin(t.mul(2.3).add(at.x.mul(2.57))).add(sin(t.mul(6.8).add(at.y.mul(4.72))).mul(0.19))
            m.positionNode = at.add(vec3(0, 0, billow.mul(breeze).mul(0.085)))
            const yarn = texture(fabric, fract(at.xy.mul(1.06)).mul(0.48).add(0.01))
            const band = smoothstep(0.41, 0.81, raw.b)
            const stitch = smoothstep(
                0.003,
                0.035,
                fract(at.y.sub(at.x.abs().mul(0.035)).mul(1.93))
                    .sub(0.035)
                    .abs(),
            )
            const glow = pow(dot(sun, ray).max(0), 12).mul(0.12)
            const edge = dot(ray, normalWorld).abs()
            const back = vec3(1, 0.91, 0.69).mul(band).mul(glow)
            lit = raw
                .mul(vec3(1, 0.906, 0.76))
                .mul(edge.mul(0.31).add(0.87))
                .mul(stitch.mul(0.19).add(0.81))
                .mul(yarn.g.mul(0.43).add(0.64))
                .add(back)
        }
        if (surface === 'wood') {
            const oak = texture(
                fabric,
                fract(vec2(at.x.mul(0.233), at.y.add(at.z.mul(0.43))).add(0.25))
                    .sub(0.5)
                    .abs()
                    .mul(2)
                    .mul(0.478)
                    .add(vec2(0.012, 0.51)),
            )
            const salt = smoothstep(0.67, 0.99, oak.r).mul(smoothstep(0.07, 0.5, at.y).oneMinus())
            lit = mix(lit, vec3(0.913, 0.765, 0.509), salt.mul(0.41)).mul(oak.g.mul(0.68).add(0.63))
        }
        const sunlit = smoothstep(this.width, this.width.add(3), p.z.sub(this.shadow).add(p.y.mul(0.5)).abs())
            .mul(0.5)
            .add(0.5)
        const air = mix(lit.mul(sunlit), vec3(0.656, 0.794, 0.897), smoothstep(22, 152, range).mul(0.892))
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
        const net = first.r.add(second.r).mul(0.29).add(first.a.mul(0.04)).add(moving.mul(0.57))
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
        const sand = lit.mul(attenuation).mul(net.add(0.817)).mul(shade.mul(0.51).add(0.49)).mul(cast)
        const bottom = smoothstep(0.7, 3, underwater)
            .mul(this.hollow)
            .mul(shelf ? 1 : 0)
        const water = mix(waterColor(ray), sand, exp(range.mul(-0.073))).mul(bottom.mul(-0.91).add(1))
        const rgb = finish(
            mix(air, water.mul(sunlit).add(this.shafts().mul(smoothstep(0, 11, range))), wet).mul(
                this.close.oneMinus(),
            ),
        )
        const altitude = mix(1, p.y.negate().div(16).clamp(), this.mapping)
        m.fragmentNode = Fn(() => {
            Discard(this.mirroring.greaterThan(0.5).and(p.y.lessThan(0)))
            return vec4(rgb.rgb, mix(altitude, range.div(24).clamp(), this.mirroring))
        })()
        return m
    }
}
