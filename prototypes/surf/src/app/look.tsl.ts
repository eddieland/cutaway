import { Color, Vector3 } from 'three'
import {
    attribute,
    cameraPosition,
    dot,
    exp,
    float,
    Fn,
    fwidth,
    max,
    mix,
    normalize,
    normalWorld,
    positionWorld,
    smoothstep,
    uniform,
    vec3,
    vec4,
} from 'three/tsl'
import { BackSide, LineBasicNodeMaterial, MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

/** Low sun ahead and to the left, in fog. Everything fades to the sky's own color behind it, never to one gray. */
const SUN = new Vector3(-0.42, 0.16, -0.89).normalize()

const rgb = (hex: number): Node<'vec3'> => {
    const { r, g, b } = new Color(hex)
    return vec3(r, g, b)
}

const HIGH = rgb(0x14_34_4c)
const HORIZON = rgb(0xe9_9a_5e)
const DEEP = rgb(0x06_10_1c)
const GLOW = rgb(0xff_d9_a0)
const STONE = rgb(0x08_12_1c)
const WARM = rgb(0xff_a6_4d)
const COLD = rgb(0x5f_d4_e6)

/** A line of a set width in units, that never gets thinner than a pixel and dims instead. */
const line = (at: Node<'float'>, width: number): Node<'float'> => {
    const pixel = fwidth(at).add(1e-4)
    const wide = max(pixel, width)
    return smoothstep(wide.add(pixel), wide, at.abs()).mul(float(width).div(wide).clamp(0.12, 1))
}
const every = (at: Node<'float'>, spacing: number): Node<'float'> =>
    at.div(spacing).add(0.5).fract().sub(0.5).mul(spacing)

export const createLook = (): Look => {
    const fogDensity = uniform(0.000_13)
    const sun = vec3(SUN.x, SUN.y, SUN.z)

    /** The color of the air in a direction. */
    const air = Fn(([direction]: [Node<'vec3'>]) => {
        const up = direction.y
        const low = mix(HORIZON, DEEP, smoothstep(0.02, -0.62, up))
        const base = mix(low, HIGH, smoothstep(-0.04, 0.42, up))
        const toSun = max(dot(direction, sun), 0)
        return base.add(GLOW.mul(toSun.pow(6).mul(0.32).add(toSun.pow(220).mul(1.6))))
    })

    /** Lay the fog over a lit color. */
    const fogged = (lit: Node<'vec3'>): Node<'vec3'> => {
        const away = positionWorld.sub(cameraPosition)
        const distance = away.length()
        const thick = float(1).sub(exp(distance.mul(fogDensity).negate()))
        return mix(lit, air(normalize(away)), thick)
    }

    const light = (base: Node<'vec3'>): Node<'vec3'> => {
        const facing = max(dot(normalWorld, sun), 0)
        const skyward = normalWorld.y.mul(0.5).add(0.5)
        const seen = normalize(cameraPosition.sub(positionWorld))
        const rim = float(1)
            .sub(max(dot(normalWorld, seen), 0))
            .pow(3)
        return base
            .mul(skyward.mul(1.6).add(0.4))
            .add(HIGH.mul(skyward.mul(0.16)))
            .add(HORIZON.mul(facing.mul(0.16)))
            .add(HORIZON.mul(rim.mul(0.1)))
    }

    const sky = new MeshBasicNodeMaterial()
    sky.side = BackSide
    sky.depthWrite = false
    sky.fog = false
    sky.colorNode = air(normalize(positionWorld.sub(cameraPosition)))

    const ramp = new MeshBasicNodeMaterial()
    ramp.fog = false
    {
        // x: along the ramp. y: from the ridge (0) to the lower edge (its width). z: that width. w: ridden side or not.
        const place = attribute<'vec4'>('place', 'vec4')
        const { x: along, y: across, z: width, w: ridden } = place
        const tint = mix(COLD, WARM, ridden)
        const edge = max(line(across.sub(5), 5), line(across.sub(width.sub(6)), 6))
        const ribs = line(every(along, 256), 3).mul(0.5)
        const grain = line(every(across, 48), 1).mul(0.16)
        // Arrowheads down the line a good run takes.
        const fromLine = across.sub(width.mul(0.42)).abs()
        const head = line(every(along.add(fromLine.mul(0.9)), 256), 7).mul(smoothstep(46, 40, fromLine))
        const glow = edge.mul(1.1).add(ribs).add(grain).add(head.mul(ridden).mul(1.2))
        const face = across.greaterThanEqual(0).select(float(1), float(0))
        const wash = smoothstep(width, 0, across).mul(0.05).mul(face)
        ramp.colorNode = vec4(fogged(light(STONE).add(tint.mul(glow.mul(face).add(wash)))), 1)
    }

    const stone = new MeshBasicNodeMaterial()
    stone.fog = false
    stone.colorNode = vec4(fogged(light(STONE)), 1)

    const gate = new MeshBasicNodeMaterial()
    gate.fog = false
    gate.colorNode = vec4(fogged(GLOW.mul(1.5)), 1)

    const ghost = new MeshBasicNodeMaterial()
    ghost.fog = false
    ghost.transparent = true
    ghost.depthWrite = false
    ghost.colorNode = vec4(COLD.mul(1.4), 0.55)

    const trail = new LineBasicNodeMaterial()
    trail.fog = false
    trail.transparent = true
    trail.depthWrite = false
    trail.colorNode = vec4(COLD.mul(1.4), attribute<'float'>('fade', 'float').mul(0.8))

    const wind = new LineBasicNodeMaterial()
    wind.fog = false
    wind.transparent = true
    wind.depthWrite = false
    wind.colorNode = vec4(vec3(1, 0.93, 0.82), attribute<'float'>('fade', 'float'))

    const ground = new MeshBasicNodeMaterial()
    ground.fog = false
    {
        const height = positionWorld.y
        const contour = line(every(height, 60), 1.6).mul(0.5)
        const grid = max(line(every(positionWorld.x, 512), 2), line(every(positionWorld.z, 512), 2)).mul(0.22)
        // Slopes that fall away toward the finish are warm, slopes that rise are cold: where to land, at a glance.
        const falls = smoothstep(-0.12, 0.12, normalWorld.z.negate())
        const tint = mix(COLD, WARM, falls)
        ground.colorNode = vec4(fogged(light(STONE).add(tint.mul(contour.add(grid).add(falls.mul(0.1)).add(0.03)))), 1)
    }

    return { sky, ramp, stone, gate, ghost, trail, wind, ground }
}

export interface Look {
    sky: MeshBasicNodeMaterial
    ramp: MeshBasicNodeMaterial
    stone: MeshBasicNodeMaterial
    gate: MeshBasicNodeMaterial
    ghost: MeshBasicNodeMaterial
    trail: LineBasicNodeMaterial
    wind: LineBasicNodeMaterial
    ground: MeshBasicNodeMaterial
}
