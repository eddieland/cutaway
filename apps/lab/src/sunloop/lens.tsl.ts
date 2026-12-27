import { BufferAttribute, BufferGeometry, DoubleSide } from 'three'
import {
    attribute,
    cameraPosition,
    cameraWorldMatrix,
    clamp,
    exp,
    pow,
    fract,
    length,
    mix,
    positionGeometry,
    positionWorld,
    screenSize,
    screenUV,
    sin,
    smoothstep,
    texture,
    uniform,
    vec2,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import type { Light } from './light.tsl.ts'
import { hash } from './paint.ts'

// Centers are in the water's frame. Wrapping them around the eye keeps the whole budget nearby.
export function snow(count: number) {
    const positions = new Float32Array(count * 12)
    const corners = new Float32Array(count * 8)
    const indices = []
    for (let i = 0; i < count; i++) {
        const k = i * 4
        for (let j = 0; j < 4; j++) {
            positions[(k + j) * 3] = hash(i)
            positions[(k + j) * 3 + 1] = hash(i + 1152)
            positions[(k + j) * 3 + 2] = hash(i - 311)
            corners[(k + j) * 2] = j % 2 === 0 ? -1 : 1
            corners[(k + j) * 2 + 1] = j < 2 ? -1 : 1
        }
        indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
    }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(positions, 3))
    geo.setAttribute('corner', new BufferAttribute(corners, 2))
    geo.setIndex(indices)
    return geo
}
export class Lens {
    readonly beads = uniform(0)
    readonly crossing = uniform(0)
    readonly drift = uniform(0)
    readonly sand = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false })
    readonly trail = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false })
    readonly spray = new MeshBasicNodeMaterial({
        side: DoubleSide,
        transparent: true,
        depthTest: false,
        depthWrite: false,
    })
    readonly glass = new MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false })
    readonly dust = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false })
    constructor(light: Light) {
        const p = positionGeometry
        const corner = attribute('corner', 'vec2')
        const speed = p.z.add(0.5)
        const drift = vec3(
            sin(light.time.mul(0.32).add(p.y.mul(13))).mul(0.23),
            speed.mul(light.time).mul(0.042),
            this.drift,
        )
        const world = fract(p.add(drift.sub(cameraPosition).div(14)))
            .sub(0.5)
            .mul(14)
        const size = p.y.mul(p.y).mul(0.018).add(0.005)
        const billboard = cameraWorldMatrix.mul(vec4(corner.mul(size), 0, 0)).xyz
        this.dust.positionNode = cameraPosition.add(world).add(billboard)
        const dist = length(positionWorld.sub(cameraPosition))
        const fog = smoothstep(2, 7, dist)
            .oneMinus()
            .mul(smoothstep(0.32, 1.3, dist))
        const opacity = smoothstep(0.18, 1, length(corner)).oneMinus().mul(fog).mul(0.68)
        const shade = exp(cameraPosition.y.min(0).mul(0.056))
        const grain = vec3(0.72, 0.98, 0.96).mul(shade).mul(light.close.oneMinus())
        this.dust.fragmentNode = vec4(grain.mul(grain), opacity.mul(light.below))
        this.dust.forceSinglePass = true

        // A train of air beads rides a cross current. Each bead has a bright
        // upper edge and grows as the pressure comes off it.
        const rise = fract(p.y.add(light.time.mul(p.z.mul(0.11).add(0.13))))
        const bead = corner.mul(rise.add(0.6)).mul(p.z.mul(p.z).mul(0.051).add(0.009))
        const center = vec3(
            p.x.sub(0.5).mul(2.4).add(rise.sub(0.5).mul(4.7)),
            rise.mul(5.8).sub(5.8),
            p.z.mul(3.6).sub(1.8),
        )
        this.trail.positionNode = center.add(cameraWorldMatrix.mul(vec4(bead, 0, 0)).xyz)
        const strain = sin(p.y.mul(8).add(light.time.mul(5)))
            .mul(0.083)
            .add(1)
        const circle = length(corner.mul(vec2(strain, strain.oneMinus().add(1))))
        const rim = smoothstep(0.57, 0.9, circle).mul(smoothstep(0.03, 0.27, corner.y).mul(0.47).add(0.37))
        const spot = smoothstep(0.14, 0.29, length(corner.sub(vec2(0.32, 0.42)))).oneMinus()
        const coat = smoothstep(0.88, 1, circle).oneMinus().mul(spot.add(rim).add(0.08).clamp())
        this.trail.fragmentNode = vec4(
            vec3(0.52, 0.845, 1).mul(shade.add(0.12)),
            coat.mul(smoothstep(0, 0.12, rise).toVarying()),
        )
        this.trail.forceSinglePass = true

        // The falling grains leave the shelf in thin, accelerating streams.
        const fall = fract(p.y.add(light.time.mul(p.z.mul(0.065).add(0.094))))
        const grit = cameraWorldMatrix.mul(vec4(corner.mul(p.z.mul(0.018).add(0.007)), 0, 0)).xyz
        const stream = p.x
            .sub(0.5)
            .mul(17)
            .add(sin(p.x.mul(37)).mul(0.52))
        const ledge = vec3(stream, fall.mul(fall).mul(-17), p.z.mul(-2.9).sub(fall.mul(9)))
        this.sand.positionNode = ledge.add(grit)
        const depthFade = smoothstep(3, 22, positionWorld.y.negate()).oneMinus()
        const warm = mix(vec3(0.09, 0.41, 0.56), vec3(0.92, 0.87, 0.58), depthFade)
        const soft = smoothstep(0.09, 1, length(corner)).oneMinus()
        const near = smoothstep(0.18, 1.24, length(cameraPosition.sub(positionWorld)))
        this.sand.fragmentNode = vec4(warm.mul(warm), depthFade.mul(0.73).mul(soft).mul(near))
        this.sand.forceSinglePass = true

        // The meniscus traverses the lens, leaving a few beads in the periphery.
        this.glass.vertexNode = vec4(p.xy, 0, 1)
        const uv = screenUV
        const aspect = screenSize.x.div(screenSize.y)
        const coord = uv.sub(0.5).mul(vec2(aspect, 1))
        const rip = texture(light.map, coord.mul(0.65).add(light.time.mul(0.048)))
        const line = uv.y.add(rip.g.mul(0.12)).sub(this.crossing.mul(1.32).sub(0.12))
        const edge = smoothstep(0, 0.038, line.abs()).oneMinus()
        const film = mix(vec3(0.008, 0.19, 0.28), vec3(1, 1, 0.85), edge)
        const blur = smoothstep(0.01, 0.29, line.abs()).oneMinus().mul(0.27)
        this.glass.fragmentNode = vec4(film, clamp(edge.mul(0.52).add(blur)))
        // Independent beads stick, run and stretch. Their different masses set
        // the moment they break free of the film and the speed of the slide.
        const mass = pow(p.z, 3.2)
        const radius = mass.mul(0.013).add(0.0018)
        const age = this.beads.oneMinus()
        const slide = age.sub(p.z.oneMinus().mul(0.65)).max(0)
        const drop = slide.mul(slide).mul(mass).mul(0.81)
        const streamlet = vec2(
            p.x.add(
                sin(p.z.mul(96).add(slide.mul(23)))
                    .mul(drop)
                    .mul(0.039),
            ),
            p.y.sub(drop),
        )
        const ellipse = vec2(aspect.max(0.43).mul(1.11), mass.mul(-0.19).add(0.99).sub(drop.mul(0.26)))
        const glisten = corner.mul(radius).div(ellipse)
        this.spray.vertexNode = vec4(streamlet.add(glisten).mul(2).sub(1), 0, 1)
        const curve = corner.x.add(sin(corner.y.mul(2.4).add(p.z.mul(17))).mul(0.092))
        const rad = length(vec2(curve, corner.y))
        const skin = smoothstep(0.78, 0.96, rad).oneMinus()
        const pearl = smoothstep(0.042, 0.256, length(corner.sub(vec2(-0.31, 0.418)))).oneMinus()
        const crescent = smoothstep(0.61, 0.9, rad).mul(smoothstep(0.09, 0.86, corner.y.negate().add(curve.mul(0.64))))
        const shine = pearl.add(crescent.mul(0.68)).clamp()
        const shadow = smoothstep(0.31, 0.81, rad).mul(0.23)
        const alpha = skin.mul(shadow.add(shine.mul(0.91)).add(0.096)).mul(this.beads)
        const outer = smoothstep(0.17, 0.42, length(streamlet.sub(0.5))).toVarying()
        this.spray.fragmentNode = vec4(mix(vec3(0.01, 0.123, 0.21), vec3(1.3, 1.23, 0.99), shine), alpha.mul(outer))
        this.spray.forceSinglePass = true
    }
}
