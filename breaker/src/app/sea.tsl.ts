/**
 * The look: a light behind the wall. Water is dark where it is thick and burns where it is thin, so the light itself says
 * where the lip is, where the wave is steep, and where the way out is. Its colors come from moods.ts.
 */
import { AdditiveBlending, DoubleSide, Vector3 } from 'three'
import type { DataTexture } from 'three'
import {
    Fn,
    If,
    attribute,
    cameraPosition,
    cameraViewMatrix,
    cameraProjectionMatrix,
    clamp,
    cross,
    dot,
    exp,
    float,
    fract,
    hash,
    int,
    ivec2,
    length,
    max,
    min,
    mix,
    normalize,
    oneMinus,
    positionGeometry,
    positionWorld,
    pow,
    reflect,
    select,
    sign,
    smoothstep,
    texture,
    textureLoad,
    uniform,
    uv,
    varying,
    vec2,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { ACROSS, FACE, ROWS } from '../core/wave.ts'
import { eachPart } from './moods.ts'

/** Points over the open sea, on either side of the wave. */
export const SEA = 26
export const LINES = SEA + ACROSS + SEA

export function createLight() {
    return {
        timeS: uniform(0),
        /** 1 deep under the lip: the eyes get used to the dark. */
        inside: uniform(0),
        /** 0 at the start of the last room, 1 out in the open light. */
        home: uniform(0),
        sun: uniform(new Vector3(0.8, 0.17, 0.5).normalize()),
        /** The sky and the air of the stretch where the rider is. */
        mood: eachPart(() => uniform(new Vector3())),
    }
}
export type Light = ReturnType<typeof createLight>

/** The sky in a direction: dark overhead, a bright strip at the horizon under long clouds. */
export function skyColor(dir: Node<'vec3'>, light: Light, noise: DataTexture): Node<'vec3'> {
    const { mood } = light
    const up = max(dir.y, 0)
    const toSun = max(dot(dir, light.sun), 0)
    const near = pow(toSun, 3)
    const high = mix(mood.high, mood.zenith, smoothstep(0.2, 0.9, up))
    const middle = mix(mood.middle, mood.middleSun, near)
    const low = mix(mood.low, mood.lowSun, pow(toSun, 2))
    const open = mix(low, mix(middle, high, smoothstep(0.1, 0.55, up)), smoothstep(0, 0.2, up))
    // Clouds on a flat ceiling, drawn out long, lit from below.
    const at = dir.xz
        .div(up.add(0.09))
        .mul(vec2(0.05, 0.13))
        .add(vec2(light.timeS.mul(0.0022), 0))
    const cloud = texture(noise, at)
        .a.mul(0.65)
        .add(texture(noise, at.mul(2.7).add(0.3)).a.mul(0.35))
    const cover = smoothstep(0.44, 0.62, cloud.add(mood.air.x)).mul(smoothstep(0.015, 0.12, up))
    const lit = mix(mood.cloud, mood.cloudSun, pow(toSun, 5).mul(oneMinus(smoothstep(0.5, 0.75, cloud))))
    const sky = mix(open, lit, cover.mul(0.8))
    const disc = smoothstep(0.9992, 0.9996, toSun).mul(34).mul(mood.foam.z)
    const halo = pow(toSun, 90).mul(2.2).add(pow(toSun, 900).mul(9))
    return sky.add(mood.sun.mul(disc.add(halo).mul(oneMinus(cover.mul(0.6)))))
}

export function createSkyMaterial(light: Light, noise: DataTexture): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    material.side = DoubleSide
    material.depthWrite = false
    material.fog = false
    material.colorNode = skyColor(normalize(positionWorld.sub(cameraPosition)), light, noise)
    return material
}

interface SeaTextures {
    readonly slices: DataTexture
    readonly columns: DataTexture
    readonly noise: DataTexture
}

export function createSeaMaterial(tex: SeaTextures, columns: number, light: Light): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    material.side = DoubleSide

    /** One point of the sea: x, y, z and the length along the slice. */
    const place = Fn<[Node<'float'>, Node<'float'>], Node<'vec4'>>(([column, line]) => {
        const c = int(clamp(column, 0, columns - 1))
        const a = textureLoad(tex.columns, ivec2(c, 0)).toVar()
        const k = clamp(line.sub(SEA), 0, ACROSS - 1).toInt()
        const b = textureLoad(tex.columns, ivec2(c, 1)).toVar()
        const row = a.w.floor()
        const f = a.w.sub(row)
        // Two curves, and between two turns of each: the same sum as `Curve.set` in src/core/wave.ts.
        const curve = (shape: Node<'float'>) => {
            const first = shape.mul(ROWS).add(row).toInt()
            return mix(textureLoad(tex.slices, ivec2(k, first)), textureLoad(tex.slices, ivec2(k, first.add(1))), f)
        }
        const p = curve(b.x).toVar()
        // Most of the course has one curve only.
        If(b.z.greaterThan(0), () => {
            p.assign(mix(p, curve(b.y), b.z))
        })
        const across = a.z.mul(b.w)
        const before = max(float(SEA).sub(line), 0).div(SEA)
        const after = max(line.sub(SEA + ACROSS - 1), 0).div(SEA)
        const out = pow(before, 3).mul(2600).toVar()
        const back = pow(after, 3).mul(2600)
        return vec4(a.x, p.y.mul(a.z), a.y.add(p.x.mul(across)).sub(out).add(back), p.z.mul(a.z).sub(out).add(back))
    })

    const column = positionGeometry.x
    const line = positionGeometry.y
    const here = place(column, line).toVar()
    const alongX = place(column.add(1), line).xyz.sub(place(column.sub(1), line).xyz)
    const across = place(column, line.add(1)).xyz.sub(place(column, line.sub(1)).xyz)
    const normal = normalize(cross(across, alongX)).toVar()
    const more = textureLoad(tex.columns, ivec2(column.toInt(), 2))
    const lump = texture(tex.noise, vec2(here.x.div(70), here.w.sub(light.timeS.mul(9)).div(60)))
        .level(float(0))
        .a.sub(0.42)
        .add(
            texture(tex.noise, vec2(here.x.div(23), here.w.sub(light.timeS.mul(14)).div(21)))
                .level(float(0))
                .a.mul(0.4),
        )
    const onWave = smoothstep(SEA - 8, SEA + 6, line).mul(smoothstep(LINES, LINES - SEA - 10, line))
    const placed = here.xyz.add(normal.mul(lump.mul(more.x).mul(onWave).mul(17)))
    material.positionNode = placed

    const vNormal = varying(normal, 'vSeaNormal')
    const vFacts = varying(vec4(more.x, more.y, line.sub(SEA).div(FACE - 1), here.w), 'vSeaFacts')
    const color = (at: number) => textureLoad(tex.columns, ivec2(column.toInt(), at))
    const vDeep = varying(color(3), 'vSeaDeep')
    const vJade = varying(color(4), 'vSeaJade')
    const vGlow = varying(color(5).xyz, 'vSeaGlow')
    const vMore = varying(vec2(textureLoad(tex.columns, ivec2(column.toInt(), 0)).z, more.z), 'vSeaMore')

    material.colorNode = Fn(() => {
        const foamed = vFacts.x.mul(smoothstep(-95, -8, vFacts.w))
        const ahead = vFacts.y
        const up = vFacts.z
        const arc = vFacts.w
        const heightM = vMore.x
        const turn = vMore.y
        const away = positionWorld.sub(cameraPosition)
        const far = length(away)
        const look = away.div(far).toVar()
        const base = normalize(vNormal).toVar()
        base.assign(base.mul(sign(dot(base, look)).negate()))

        // The water runs up the wall, quicker the higher it gets: this is what makes speed visible.
        const flow = arc.sub(light.timeS.mul(24)).toVar()
        const x = positionWorld.x
        const near = texture(tex.noise, vec2(x.div(17), flow.div(23)))
        const wide = texture(tex.noise, vec2(x.div(61).add(0.37), flow.div(97)))
        const huge = texture(tex.noise, vec2(x.div(260).add(0.7), flow.div(410)))
        const slope = near.xy
            .sub(0.5)
            .mul(oneMinus(smoothstep(30, 420, far)).mul(0.42))
            .add(wide.xy.sub(0.5).mul(oneMinus(smoothstep(200, 1500, far)).mul(0.6)))
            .add(huge.xy.sub(0.5).mul(0.35))
            .add(
                texture(tex.noise, vec2(x.div(5.3), flow.div(8.1)))
                    .xy.sub(0.5)
                    .mul(oneMinus(smoothstep(8, 90, far)).mul(0.3)),
            )
            .toVar()
        const sideways = vec3(1, 0, 0)
        const upward = normalize(cross(sideways, base))
        const n = normalize(base.add(sideways.mul(slope.x)).add(upward.mul(slope.y))).toVar()

        const facing = clamp(dot(n, look).negate(), 0, 1)
        const fresnel = pow(oneMinus(facing), 5).mul(0.93).add(0.025).toVar()
        const bounce = reflect(look, n).toVar()
        const mirrored = skyColor(normalize(vec3(bounce.x, max(bounce.y, 0.015), bounce.z)), light, tex.noise)

        // How much water the sun has to come through: little at the lip, none of it at the foot.
        const onFace = smoothstep(-0.02, 0.05, up).mul(oneMinus(smoothstep(1.02, 1.12, up)))
        const roof = smoothstep(100, 170, turn)
        const thick = mix(
            oneMinus(clamp(up, 0, 1)).mul(1.5),
            oneMinus(clamp(up, 0, 1))
                .mul(1.02)
                .sub(0.1),
            roof,
        )
        const fine = texture(tex.noise, vec2(x.div(5.3), flow.div(8.1))).toVar()
        const close = oneMinus(smoothstep(12, 130, far)).toVar()
        const veins = near.a
            .mul(0.9)
            .add(wide.a.mul(1.1))
            .add(huge.a.mul(0.8))
            .add(fine.a.mul(close).mul(0.5))
            .sub(1.02)
        const through = min(exp(max(thick, 0.06).mul(-3.7).add(veins.mul(1.5))), 1)
            .mul(onFace)
            .toVar()
        const against = pow(max(dot(look, light.sun), 0), 3)
            .mul(0.75)
            .add(0.36)
        const deep = vDeep.xyz.mul(smoothstep(0, 0.7, up).mul(onFace).mul(0.8).add(0.4))
        const jade = vJade.xyz.mul(smoothstep(0.12, 0.6, through).mul(1.15).add(0.27))
        const glow = mix(jade, vGlow, smoothstep(0.5, 0.95, through.mul(against.mul(0.45).add(0.6))))
        const body = deep.add(glow.mul(through).mul(against).mul(1.25)).toVar()

        // Foam: a web pulled long by the climb, thickening to the lip and to the break.
        const web = texture(tex.noise, vec2(x.div(29), flow.div(64)))
            .z.mul(0.62)
            .add(texture(tex.noise, vec2(x.div(9.5), flow.div(24))).z.mul(0.5))
        const edge = smoothstep(0.84, 1, up).mul(oneMinus(smoothstep(1, 1.3, up)))
        const much = edge
            .mul(vJade.w.mul(0.5))
            .add(smoothstep(110, -50, ahead).mul(0.26).mul(onFace))
            .add(foamed.mul(0.9))
            .add(onFace.mul(vDeep.w.mul(0.33)).mul(huge.a))
            .add(smoothstep(0.12, 0, up.abs()).mul(0.16))
            .add(oneMinus(onFace).mul(0.12))
            .mul(smoothstep(6, 30, heightM).mul(0.8).add(0.2))
        const foam = smoothstep(oneMinus(much), oneMinus(much).add(0.34), web.add(0.2))
            .mul(oneMinus(smoothstep(500, 1500, far).mul(0.6)))
            .max(
                smoothstep(0.52, 0.8, fine.z.add(web.mul(0.35)))
                    .mul(close)
                    .mul(onFace)
                    .mul(vDeep.w.min(1))
                    .mul(0.8),
            )
            .toVar()
        const sunlit = max(dot(n, light.sun), 0)
        const shade = light.mood.shade.mul(clamp(up, 0, 1).mul(0.75).add(0.55))
        const white = shade
            .add(light.mood.lit.mul(sunlit.mul(0.9).mul(oneMinus(onFace.mul(0.8)))))
            .add(glow.mul(through).mul(against).mul(0.7))
            .add(light.mood.lit.mul(0.6).mul(foamed.mul(web).mul(0.35)))
        const water = mix(body, mirrored, fresnel.mul(oneMinus(foam)))
        const surface = mix(water, white, foam).toVar()

        // Air: thick with spray, in the colors of the sky behind it.
        const haze = oneMinus(
            exp(
                far
                    .div(-1500)
                    .sub(pow(far.div(2100), 2))
                    .mul(light.mood.air.y),
            ),
        )
        const flat = normalize(vec3(look.x, max(look.y, 0.02), look.z))
        const air = skyColor(flat, light, tex.noise)
        return min(mix(surface, min(air, vec3(2.4)), haze), vec3(30))
    })()
    return material
}

/** Spray torn from the lip and thrown up where it lands. Every drop is a formula of its number and the time. */
export function createSprayMaterial(
    lip: DataTexture,
    lipPoints: number,
    light: Light,
    pace: Node<'float'>,
    breakX: Node<'float'>,
): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    material.transparent = true
    material.depthWrite = false
    const seed = attribute<'vec4'>('seed', 'vec4')
    const life = mix(float(1.1), 2.6, seed.x)
    const age = fract(light.timeS.div(life).add(seed.y)).toVar()
    const ageS = age.mul(life)
    const turnS = light.timeS.div(life).add(seed.y).floor()
    const dice = vec3(
        hash(turnS.mul(7.13).add(seed.z.mul(911))),
        hash(turnS.mul(3.71).add(seed.z.mul(577))),
        hash(turnS.mul(5.37).add(seed.w.mul(733))),
    ).toVar()
    // Where the lip was when this drop left it, measured from the break.
    const spot = dice.x.mul(lipPoints - 1)
    const lipHere = textureLoad(lip, ivec2(spot.toInt(), 0)).toVar()
    const footHere = textureLoad(lip, ivec2(spot.toInt(), 1)).toVar()
    const crash = step01(seed.w, 0.45)
    const from = mix(lipHere.xyz, footHere.xyz, crash)
    const strength = mix(lipHere.w, footHere.w, crash)
    const speed = mix(
        vec3(dice.y.mul(14).sub(2), dice.z.mul(9).add(2), dice.y.mul(16).add(5)),
        vec3(dice.y.mul(26).sub(6), dice.z.mul(30).add(8), dice.y.sub(0.65).mul(30)),
        crash,
    )
    const at = vec3(breakX.sub(pace.mul(ageS)), 0, 0)
        .add(from)
        .add(speed.mul(ageS))
        .sub(vec3(0, ageS.mul(ageS).mul(mix(float(2.4), 6.5, crash)), 0))
    const size = mix(float(0.35), 2.6, age)
        .mul(mix(float(0.6), 1.9, seed.z))
        .mul(mix(float(1), 2.6, crash))
        .mul(step01(strength, dice.y.mul(0.98)))
    const view = cameraViewMatrix.mul(vec4(at, 1))
    material.vertexNode = cameraProjectionMatrix.mul(view.add(vec4(positionGeometry.xy.mul(size), 0, 0)))
    const vAge = varying(age, 'vSprayAge')
    const vSun = varying(pow(max(dot(normalize(at.sub(cameraPosition)), light.sun), 0), 4), 'vSpraySun')
    const vDeep = varying(crash, 'vSprayCrash')
    material.colorNode = mix(light.mood.shade.mul(1.5), light.mood.lit.mul(1.7), vSun.mul(0.85).add(0.08))
    const round = smoothstep(1, 0.1, length(uv().sub(0.5).mul(2)))
    material.opacityNode = round
        .mul(smoothstep(0, 0.08, vAge))
        .mul(oneMinus(smoothstep(0.35, 1, vAge)))
        .mul(mix(float(0.5), 0.28, vDeep))
    return material
}

function step01(value: Node<'float'>, edge: number | Node<'float'>): Node<'float'> {
    return select(value.greaterThan(edge), float(1), float(0))
}

/** Drops thrown by the board, and flecks that hang in the air so that speed can be seen when nothing is near. */
export function createDropMaterial(light: Light, strong: number): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    material.transparent = true
    material.depthWrite = false
    material.blending = AdditiveBlending
    material.side = DoubleSide
    const alpha = attribute<'float'>('alpha', 'float')
    const toSun = pow(max(dot(normalize(positionWorld.sub(cameraPosition)), light.sun), 0), 3)
    const round = smoothstep(1, 0, length(uv().sub(0.5).mul(2)))
    material.colorNode = mix(light.mood.shade, light.mood.lit.mul(1.45), toSun)
        .mul(round)
        .mul(varying(alpha, 'vDropAlpha'))
        .mul(strong)
    return material
}
