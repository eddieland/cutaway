/**
 * The look: a screen print. A few flat inks per corner, shadows made of dots, and haze that arrives in steps, as if
 * every distance were another pull of the press. Everything is unlit and opaque, so it is cheap on a phone.
 */
import { Color, DoubleSide, Vector3 } from 'three'
import {
    Fn,
    abs,
    attribute,
    cameraPosition,
    dot,
    exp,
    float,
    floor,
    fract,
    length,
    max,
    min,
    mix,
    normalize,
    normalWorld,
    positionLocal,
    positionWorld,
    screenCoordinate,
    sin,
    smoothstep,
    step,
    uniform,
    vec2,
    vec3,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

export function createInks() {
    return {
        /** Physical pixels per dot of the screen. */
        dotPx: uniform(9),
        sun: uniform(new Vector3(0.4, 0.5, 0.3).normalize()),
        skyTop: uniform(new Color(0x1f5c66)),
        skyLow: uniform(new Color(0xf6d9a8)),
        sunInk: uniform(new Color(0xff5a36)),
        shade: uniform(new Color(0x1a3a4a)),
        road: uniform(new Color(0x3a3f55)),
        roadShade: uniform(new Color(0x2c3046)),
        paper: uniform(new Color(0xfff3dc)),
        curb: uniform(new Color(0xff5a36)),
        landA: uniform(new Color(0x7fb069)),
        landB: uniform(new Color(0x6ba05c)),
        hazeM: uniform(520),
        /** 0 to 1: how shiny the polished band of a wet road is. */
        wet: uniform(0),
        /** Furrows of the land: direction x, z and width in meters. */
        furrow: uniform(new Vector3(0.8, 0.6, 9)),
        /** Meters along the road of the coach's mark, its length, and 1 when it shows. */
        mark: uniform(new Vector3(0, 0, 0)),
        markInk: uniform(new Color(0xffd23f)),
        /** Meters along the road of the finish. */
        finishM: uniform(0),
        timeS: uniform(0),
    }
}

export type Inks = ReturnType<typeof createInks>

/** 1 inside a dot, 0 between dots, for a tone from 0 (no ink) to 1 (solid). */
function dots(inks: Inks, tone: Node<'float'>): Node<'float'> {
    const p = screenCoordinate.xy.div(inks.dotPx)
    // The screen is turned, as a printer turns it, so that rows of dots do not line up with the phone.
    const cell = fract(vec2(p.x.mul(0.88).sub(p.y.mul(0.47)), p.x.mul(0.47).add(p.y.mul(0.88)))).sub(0.5)
    const radius = tone.clamp(0, 1).sqrt().mul(0.74)
    return smoothstep(radius.add(0.09), radius.sub(0.09), length(cell))
}

/** Haze in four pulls, with dots where one pull meets the next. */
function hazed(inks: Inks, color: Node<'vec3'>): Node<'vec3'> {
    const away = length(positionWorld.sub(cameraPosition)).div(inks.hazeM)
    const amount = float(1)
        .sub(exp(away.mul(away).negate()))
        .mul(4.2)
    const pulls = floor(amount)
        .add(dots(inks, smoothstep(0.55, 1, fract(amount))))
        .div(4.6)
    return mix(color, inks.skyLow, pulls.clamp(0, 0.86))
}

function printed(inks: Inks, ink: Node<'vec3'>, normal: Node<'vec3'>, strength = 0.62): Node<'vec3'> {
    const light = dot(normalize(normal), inks.sun)
    const tone = smoothstep(0.42, -0.35, light)
    return mix(ink, ink.mul(inks.shade), dots(inks, tone).mul(strength))
}

/** Anything with its ink in its vertices: trees, houses, the car. */
export function createPrintMaterial(inks: Inks): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    material.colorNode = hazed(inks, printed(inks, attribute<'vec3'>('color', 'vec3'), normalWorld))
    material.side = DoubleSide
    return material
}

/** Tires carry the lesson: dark while they have grip to give, glowing at their best, white hot when they slide. */
export function createTireMaterial(inks: Inks): { material: MeshBasicNodeMaterial; push: { value: number } } {
    const push = uniform(0)
    const material = new MeshBasicNodeMaterial()
    const cold = attribute<'vec3'>('color', 'vec3')
    const good = mix(cold, vec3(1, 0.62, 0.08), smoothstep(0.62, 0.98, push))
    const hot = mix(good, vec3(1, 0.12, 0.2), smoothstep(1.12, 1.4, push))
    material.colorNode = printed(inks, hot, normalWorld, 0.4)
    return { material, push }
}

/** A car made of dots only: the drive to beat. */
export function createGhostMaterial(inks: Inks): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    material.colorNode = inks.paper
    material.maskNode = dots(inks, float(0.34)).greaterThan(0.5)
    return material
}

const ripple = Fn(([p]: [Node<'vec2'>]) => fract(sin(dot(floor(p), vec2(127.1, 311.7))).mul(43758.5453)))

/** The road: `road` holds meters left of the middle, meters along, and the bend there. */
export function createRoadMaterial(inks: Inks, halfM: number): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const place = attribute<'vec4'>('road', 'vec4')
    const n = place.x
    const s = place.y
    const bend = place.z
    // Long thin streaks: what makes speed visible.
    const streak = ripple(vec2(n.mul(3.2), s.mul(0.09)))
    const patch = ripple(vec2(n.mul(0.7).add(9), s.mul(0.045)))
    const base = mix(inks.road, inks.roadShade, step(0.62, streak).mul(0.55).add(step(0.7, patch).mul(0.45)))
    // The polished band of a wet road: place.w is 1 in the middle of it.
    const shine = place.w.mul(inks.wet)
    // Wet and worn smooth, it mirrors the sky, with ripples of the lamps drifting through it.
    const swell = sin(n.mul(1.9).add(inks.timeS.mul(1.3)))
        .mul(0.5)
        .add(s.mul(0.42))
    const glint = step(0.8, fract(swell))
    const wetInk = mix(mix(inks.skyLow, inks.skyTop, 0.35), inks.sunInk, glint.mul(0.8))
    const surface = mix(base, wetInk, step(0.5, shine.add(ripple(vec2(n.mul(4), s.mul(0.8))).mul(0.2))))
    const edge = step(abs(abs(n).sub(halfM - 0.12)), 0.13)
    const lined = mix(surface, inks.paper, edge)
    // Curbs: on the inside of a bend and where cars run out of it.
    const past = abs(n).sub(halfM)
    const stripes = step(0.5, fract(s.div(4.4)))
    const curbInk = mix(inks.paper, inks.curb, stripes)
    const verge = mix(inks.landB.mul(1), curbInk, step(0.004, abs(bend)).mul(step(past, 0.92)))
    const withCurb = mix(lined, verge, step(0.02, past))
    // The coach's mark is painted across the road where the last hint was.
    const into = s.sub(inks.mark.x)
    const marked = step(0, into)
        .mul(step(into, inks.mark.y))
        .mul(inks.mark.z)
        .mul(step(past, -0.3))
        .mul(max(step(0.42, fract(n.add(into.mul(0.5)).div(1.6))), step(inks.mark.y, 2.5)))
    const chevrons = mix(withCurb, inks.markInk, marked.mul(0.92))
    // The finish: three rows of checks.
    const toEnd = inks.finishM.sub(s)
    const checks = step(0.5, fract(n.div(2.2).add(floor(toEnd.div(1.4)).mul(0.5))))
    const atEnd = step(0, toEnd).mul(step(toEnd, 4.2)).mul(step(past, 0))
    material.colorNode = hazed(inks, mix(chevrons, mix(inks.shade, inks.paper, checks), atEnd))
    material.side = DoubleSide
    return material
}

/** Land in two inks with furrows across it, so that the ground tells speed as well. */
export function createLandMaterial(inks: Inks): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const kind = attribute<'vec2'>('land', 'vec2')
    const across = positionWorld.x.mul(inks.furrow.x).add(positionWorld.z.mul(inks.furrow.y))
    const stripe = step(0.5, fract(across.div(inks.furrow.z)))
    const field = mix(inks.landA, inks.landB, stripe)
    // Water or sand, where the land falls below a line: `kind.x` is the ink, `kind.y` how much of it.
    const waves = step(0.86, fract(positionWorld.z.div(7).add(sin(positionWorld.x.mul(0.08)).mul(0.8))))
    const water = mix(inks.skyTop, inks.paper, waves.mul(0.55))
    const ink = mix(field, water, step(0.5, kind.x))
    const shaded = mix(printed(inks, ink, normalWorld, 0.5), ink, step(0.5, kind.x))
    material.colorNode = hazed(inks, shaded)
    return material
}

/** The sky: a flat wash, a huge sun with rings around it, and dots toward the horizon. */
export function createSkyMaterial(inks: Inks): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const way = normalize(positionLocal)
    const up = way.y
    const wash = mix(inks.skyLow, inks.skyTop, dots(inks, smoothstep(0.02, 0.62, up)))
    const flat = normalize(vec3(inks.sun.x, 0.17, inks.sun.z))
    const away = length(way.sub(flat))
    const rings = step(0.5, fract(away.mul(9)))
        .mul(smoothstep(1.15, 0.3, away))
        .mul(0.5)
    const glow = mix(wash, inks.skyLow, rings)
    material.colorNode = mix(glow, inks.sunInk, smoothstep(0.262, 0.258, away))
    material.side = DoubleSide
    material.depthWrite = false
    return material
}

/** Hills far away: one ink each, cut out of paper. */
export function createHillMaterial(inks: Inks): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const ink = attribute<'vec3'>('color', 'vec3')
    material.colorNode = mix(ink, inks.skyLow, dots(inks, smoothstep(60, -10, positionWorld.y).mul(0.6)))
    material.side = DoubleSide
    return material
}

/** Lines drawn on the road after a drive, and tire marks: flat ink from the vertices. `reveal` draws them in. */
export function createLineMaterial(dashed: boolean): { material: MeshBasicNodeMaterial; reveal: { value: number } } {
    const reveal = uniform(1e6)
    const material = new MeshBasicNodeMaterial()
    const along = attribute<'float'>('along', 'float')
    material.colorNode = attribute<'vec3'>('color', 'vec3')
    const shown = along.lessThan(reveal)
    material.maskNode = dashed ? shown.and(fract(along.div(3.4)).lessThan(0.62)) : shown
    material.side = DoubleSide
    material.depthTest = true
    material.polygonOffset = true
    material.polygonOffsetFactor = -4
    material.polygonOffsetUnits = -8
    return { material, reveal }
}

/** Smoke, dust and spray: discs of dots. `puff` is ink (0 paper, 1 land) and age from 0 to 1. */
export function createPuffMaterial(inks: Inks): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const puff = attribute<'vec2'>('puff', 'vec2')
    const round = length(attribute<'vec2'>('uv', 'vec2').sub(0.5)).mul(2)
    material.colorNode = mix(inks.paper, inks.landB, puff.x)
    material.maskNode = dots(
        inks,
        float(1)
            .sub(round)
            .mul(min(1, float(1.15).sub(puff.y))),
    ).greaterThan(0.5)
    material.side = DoubleSide
    return material
}

/** Rain: thin strokes, all the same ink. */
export function createRainMaterial(inks: Inks): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    material.colorNode = mix(inks.paper, inks.skyLow, 0.35)
    material.side = DoubleSide
    return material
}

/** The shadow under a car: dots that melt away from its middle. */
export function createShadowMaterial(inks: Inks): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const round = length(attribute<'vec2'>('uv', 'vec2').sub(0.5).mul(vec2(2.1, 2)))
    material.colorNode = inks.roadShade.mul(0.45)
    material.maskNode = dots(inks, smoothstep(1, 0.42, round)).greaterThan(0.5)
    material.side = DoubleSide
    material.polygonOffset = true
    material.polygonOffsetFactor = -6
    material.polygonOffsetUnits = -12
    return material
}
