import { Matrix4, Vector3 } from 'three'
import type { DepthTexture, Texture } from 'three'
import {
    attribute,
    clamp,
    dot,
    float,
    floor,
    fract,
    instanceIndex,
    int,
    ivec2,
    max,
    mix,
    normalView,
    normalWorld,
    normalize,
    positionLocal,
    positionWorld,
    select,
    step,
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

import { BOUNCE_LIGHT, PALETTE } from '@cutaway/core'
import { fogged, hatch, lensMask, litByProbes, probeIrradiance, probeIrradianceAt, swatch } from '@cutaway/gfx'
import type { ProbeField, StageUniforms } from '@cutaway/gfx'

/** How bright the picture is made: dusk is dim, and the screen is not. */
const EXPOSURE = 1.5
/** A ball's radius, in probe spacings. */
const BALL_RADIUS = 0.085

/** The sun, and what the scene reads from its shadow pass. */
export function createSunUniforms() {
    return {
        direction: uniform(new Vector3(...BOUNCE_LIGHT.sun)),
        color: uniform(new Vector3(...BOUNCE_LIGHT.sunColor)),
        /** World to the sun's clip space. */
        viewProjection: uniform(new Matrix4()),
        /** The shadow map's side in texels. */
        sizePx: uniform(2048),
    }
}
export type SunUniforms = ReturnType<typeof createSunUniforms>

/** The shadow pass draws depth only; its colour is never looked at. */
export function createCasterMaterial(): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    material.colorNode = vec4(0, 0, 0, 1)
    material.fog = false
    return material
}

/**
 * Does the sun reach this point? The four texels of the shadow map round where the point lands in it, each compared
 * with the point's own depth from the sun, and blended by how near each texel is. Outside the map everything is lit.
 */
function sunlit(sun: SunUniforms, map: DepthTexture, normal: Node<'vec3'>, clipZeroToOne: boolean): Node<'float'> {
    // Asked from a little off the surface, so that a surface does not shadow itself.
    const clip = sun.viewProjection.mul(vec4(positionWorld.add(normal.mul(0.04)), 1))
    // Orthographic: w is 1. Rows run top to bottom, as WebGPU's do; three turns the read over on WebGL.
    const inMap = vec2(clip.x.mul(0.5).add(0.5), float(0.5).sub(clip.y.mul(0.5)))
    const texel = inMap.mul(sun.sizePx).sub(0.5)
    const base = floor(texel)
    const part = fract(texel)
    // WebGPU's clip depth runs 0 to 1; WebGL's runs -1 to 1 and is stored as 0 to 1.
    const depth = (clipZeroToOne ? clip.z : clip.z.mul(0.5).add(0.5)).sub(0.0006)
    const last = sun.sizePx.sub(1)
    const tap = (dx: number, dy: number): Node<'float'> => {
        const x = clamp(base.x.add(dx), 0, last).toInt()
        const y = clamp(base.y.add(dy), 0, last).toInt()
        return step(depth, textureLoad(map, ivec2(x, y)).x)
    }
    const lit = mix(mix(tap(0, 0), tap(1, 0), part.x), mix(tap(0, 1), tap(1, 1), part.x), part.y)
    const outside = inMap.x
        .lessThan(0)
        .or(inMap.x.greaterThan(1))
        .or(inMap.y.lessThan(0))
        .or(inMap.y.greaterThan(1))
        .or(depth.greaterThan(1))
    return select(outside, float(1), lit).toVar()
}

/** A filmic curve (Narkowicz's fit of ACES): squeezes bright light into the screen's range without clipping it. */
function toneMap(colour: Node<'vec3'>): Node<'vec3'> {
    const c = colour.mul(EXPOSURE)
    return clamp(c.mul(c.mul(2.51).add(0.03)).div(c.mul(c.mul(2.43).add(0.59)).add(0.14)), 0, 1)
}

/**
 * A surface of the town. Two lights reach it and nothing else does: the sun, where the shadow map says it can see
 * the surface, and whatever the probes hold for this spot (the sky, and everything the sun has bounced off).
 * Under the Lens, the probes' share alone, on a white surface.
 */
export function createWorldMaterial(
    stage: StageUniforms,
    field: ProbeField,
    sun: SunUniforms,
    map: DepthTexture,
    clipZeroToOne: boolean,
    /** The kit's palette, or one flat colour for the paving and the wall. */
    surface: Texture | readonly [number, number, number],
): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const albedo = 'isTexture' in surface ? texture(surface, uv()).rgb : vec3(...surface)
    const n = normalize(normalWorld).toVar()
    const facing = max(dot(n, sun.direction), 0)
    const sunlight = sun.color.mul(facing.mul(sunlit(sun, map, n, clipZeroToOne)))
    const probeLight = probeIrradiance(field, positionWorld, n)
    const shaded = toneMap(litByProbes(field, albedo, sunlight, probeLight))
    const diagnostic = toneMap(probeLight.div(Math.PI))
    material.colorNode = vec4(fogged(stage, mix(shaded, diagnostic, lensMask(stage)), positionWorld), 1)
    material.fog = false
    return material
}

/**
 * The probes, drawn: one ball each, seen only inside the Lens, painted with the light the probe holds for a surface
 * facing the way that part of the ball faces. The ball's place comes from the probe's number, as the shader that
 * reads the grid finds it; `probeState` says what else to show: 1 is stale (a yellow rim), 2 is inside a building
 * (small, red, hatched).
 */
export function createBallMaterial(stage: StageUniforms, field: ProbeField): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const { origin, size, spacingM } = field.uniforms
    const state = attribute<'float'>('probeState', 'float')
    const probe = int(instanceIndex)
    const nx = size.x.toInt()
    const ny = size.y.toInt()
    const cell = vec3(probe.mod(nx).toFloat(), probe.div(nx).mod(ny).toFloat(), probe.div(nx.mul(ny)).toFloat())
    const radius = spacingM.mul(BALL_RADIUS).mul(select(state.greaterThan(1.5), 0.6, 1))
    material.positionNode = positionLocal.mul(radius).add(origin).add(cell.mul(spacingM))

    // A whole number carried to the fragment stage; the half keeps it whole after interpolation.
    const which = varying(float(probe)).add(0.5).toInt()
    const held = toneMap(probeIrradianceAt(field, which, normalize(normalWorld)).div(Math.PI))
    const rim = step(normalView.z, 0.62)
    const stale = mix(held, swatch(PALETTE.probeStale.hex), rim)
    const solid = swatch(PALETTE.probeSolid.hex).mul(mix(0.35, 1, hatch(5)))
    material.colorNode = vec4(select(state.greaterThan(1.5), solid, select(state.greaterThan(0.5), stale, held)), 1)
    material.maskNode = lensMask(stage).greaterThan(0.5)
    material.fog = false
    return material
}
