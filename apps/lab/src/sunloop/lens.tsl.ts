import { BufferAttribute, BufferGeometry, DoubleSide } from 'three'
import {
    attribute,
    cameraPosition,
    cameraWorldMatrix,
    clamp,
    exp,
    float,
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

        // The meniscus traverses the lens, leaving a few beads in the periphery.
        this.glass.vertexNode = vec4(p.xy, 0, 1)
        const uv = screenUV
        const aspect = screenSize.x.div(screenSize.y)
        const coord = uv.sub(0.5).mul(vec2(aspect, 1))
        const rip = texture(light.map, coord.mul(0.65).add(light.time.mul(0.048)))
        const line = uv.y.add(rip.g.mul(0.12)).sub(this.crossing.mul(1.32).sub(0.12))
        const edge = smoothstep(0, 0.038, line.abs()).oneMinus()
        const grid = coord
            .mul(10)
            .add(rip.gb.mul(0.13))
            .add(vec2(0, this.beads.mul(1.7)))
        const offset = texture(light.map, grid.floor().add(0.5).div(32), float(0))
        const delta = fract(grid).sub(0.5).add(offset.gb.sub(0.5).mul(0.54))
        const r = length(delta.mul(vec2(1.18, 1)))
        const mask = smoothstep(0.12, 0.22, r)
            .oneMinus()
            .mul(smoothstep(0.45, 0.72, offset.g))
            .mul(smoothstep(0.19, 0.55, length(coord)))
            .mul(this.beads)
        const pearl = smoothstep(0.036, 0.097, length(delta.add(vec2(0.04, 0.068)))).oneMinus()
        const flash = edge
            .add(pearl)
            .add(smoothstep(0.09, 0.18, r).mul(0.52))
            .clamp()
        const film = mix(vec3(0.008, 0.19, 0.28), vec3(1, 1, 0.85), flash)
        const blur = smoothstep(0.01, 0.29, line.abs()).oneMinus().mul(0.27)
        this.glass.fragmentNode = vec4(film, clamp(edge.mul(0.52).add(blur).add(mask.mul(0.8))))
    }
}
