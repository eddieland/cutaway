import { Matrix4, Vector2 } from 'three'
import type { DepthTexture, Texture } from 'three'
import {
    clamp,
    dot,
    float,
    floor,
    ivec2,
    max,
    mix,
    normalWorld,
    normalize,
    positionGeometry,
    positionView,
    positionWorld,
    screenUV,
    select,
    smoothstep,
    step,
    texture,
    textureLoad,
    uniform,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { fogged, hatch, lensMask, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/** What the scene pass reads from the shadow pass. */
export function createShadowUniforms() {
    return {
        /** World to the sun's clip space. */
        viewProjection: uniform(new Matrix4()),
        /** 1 while the shadow pass runs; 0 and the map is not read at all. */
        on: uniform(1),
        /** The map's side in texels. */
        sizePx: uniform(1024),
    }
}
export type ShadowUniforms = ReturnType<typeof createShadowUniforms>

/** The shadow pass's picture: depth from the sun, nearer is lighter. What the exploded view shows of it. */
export function createShadowCasterMaterial(nearM: number, farM: number): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const near = float(1).sub(
        clamp(
            positionView.z
                .negate()
                .sub(nearM)
                .div(farM - nearM),
            0,
            1,
        ),
    )
    material.colorNode = vec4(vec3(near.mul(near)), 1)
    material.fog = false
    return material
}

/**
 * Is this point lit by the sun? Four texels of the shadow map around where the point lands in it, each compared with
 * the point's own depth from the sun. Outside the map, or with shadows off, everything is lit.
 */
function sunlit(shadow: ShadowUniforms, map: DepthTexture): Node<'float'> {
    const clip = shadow.viewProjection.mul(vec4(positionWorld, 1))
    // Orthographic: w is 1. WebGPU's depth runs 0..1 and its texture rows run top to bottom.
    const inMap = vec2(clip.x.mul(0.5).add(0.5), float(0.5).sub(clip.y.mul(0.5)))
    const texel = inMap.mul(shadow.sizePx).sub(0.5)
    const base = floor(texel)
    const depth = clip.z.sub(0.0015)
    const last = shadow.sizePx.sub(1)
    const tap = (dx: number, dy: number): Node<'float'> => {
        const x = clamp(base.x.add(dx), 0, last).toInt()
        const y = clamp(base.y.add(dy), 0, last).toInt()
        return step(depth, textureLoad(map, ivec2(x, y)).x)
    }
    const lit = tap(0, 0).add(tap(1, 0)).add(tap(0, 1)).add(tap(1, 1)).mul(0.25)
    const outside = inMap.x
        .lessThan(0)
        .or(inMap.x.greaterThan(1))
        .or(inMap.y.lessThan(0))
        .or(inMap.y.greaterThan(1))
        .or(clip.z.greaterThan(1))
    return select(outside.or(shadow.on.lessThan(0.5)), float(1), lit).toVar()
}

/**
 * The town: the kit's palette, the stage's warm key and cool fill, the key darkened where the shadow map says the sun
 * cannot see. Under the Lens, the shadow pass's answer alone: blueprint ink where lit, hatched where in shadow.
 */
export function createWorldMaterial(
    stage: StageUniforms,
    palette: Texture,
    shadow: ShadowUniforms,
    map: DepthTexture,
    /** A flat colour instead of the palette, for the ground. */
    flat?: readonly [number, number, number],
): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const albedo = flat === undefined ? texture(palette, uv()).rgb : vec3(...flat)
    const n = normalize(normalWorld)
    const lit = sunlit(shadow, map)
    const key = max(dot(n, stage.keyDirection), 0).mul(lit)
    const fill = mix(stage.groundColor, stage.skyColor, n.y.mul(0.5).add(0.5))
    const shaded = albedo.mul(stage.keyColor.mul(key).mul(1.4).add(fill))
    const coloured = fogged(stage, shaded, positionWorld)
    const blueprint = mix(swatch(PALETTE.stage.hex), swatch(PALETTE.ink.hex), lit.mul(0.8).add(0.1))
    const diagnostic = mix(blueprint, blueprint.mul(0.35), float(1).sub(lit).mul(hatch(7)))
    material.colorNode = vec4(mix(coloured, diagnostic, lensMask(stage)), 1)
    material.fog = false
    return material
}

/** A street lamp's bulb: far brighter than white, which is what the bloom pass looks for. */
export function createBulbMaterial(stage: StageUniforms): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const flicker = stage.timeS.mul(3.1).add(positionWorld.x.mul(1.7)).sin().mul(0.08).add(1)
    material.colorNode = vec4(vec3(1, 0.72, 0.38).mul(5.5).mul(flicker), 1)
    material.fog = false
    return material
}

/** Full-screen passes draw a 1 x 1 plane straight into clip space; the camera they are given does not matter. */
function fullScreen(material: MeshBasicNodeMaterial): MeshBasicNodeMaterial {
    material.vertexNode = vec4(positionGeometry.xy.mul(2), 0, 1)
    material.depthTest = false
    material.depthWrite = false
    material.fog = false
    return material
}

/** Bloom, first pass: keep only what is brighter than white, at half resolution. */
export function createBrightMaterial(scene: Texture): MeshBasicNodeMaterial {
    const material = fullScreen(new MeshBasicNodeMaterial())
    const colour = texture(scene, screenUV).rgb
    material.colorNode = vec4(max(colour.sub(1), 0), 1)
    return material
}

/** Bloom, second and third passes: a nine-tap blur along one axis. */
export function createBlurMaterial(source: Texture, direction: Vector2) {
    const material = fullScreen(new MeshBasicNodeMaterial())
    const texelStep = uniform(new Vector2())
    // Binomial weights for nine taps, every other texel: wide for its cost.
    const weights = [0.0703, 0.1406, 0.1641, 0.25]
    let sum: Node<'vec3'> = texture(source, screenUV).rgb.mul(0.2734)
    weights.forEach((weight, i) => {
        const offset = texelStep.mul((4 - i) * 2)
        sum = sum.add(texture(source, screenUV.add(offset)).rgb.mul(weight * 0.5))
        sum = sum.add(texture(source, screenUV.sub(offset)).rgb.mul(weight * 0.5))
    })
    material.colorNode = vec4(sum, 1)
    return {
        material,
        /** One texel of the source, along the blur's direction. */
        setTexel: (widthPx: number, heightPx: number) => {
            texelStep.value.set(direction.x / Math.max(1, widthPx), direction.y / Math.max(1, heightPx))
        },
    }
}

/** A filmic curve (Narkowicz's fit of ACES): squeezes what is brighter than white back into the screen's range. */
function toneMap(colour: Node<'vec3'>): Node<'vec3'> {
    const c = colour.mul(1.25)
    return clamp(c.mul(c.mul(2.51).add(0.03)).div(c.mul(c.mul(2.43).add(0.59)).add(0.14)), 0, 1)
}

/**
 * The composite: the scene plus its glow, tone mapped, the corners darkened. Under the Lens, the bloom pass's
 * contribution alone, over the scene dimmed to a quarter.
 */
export function createCompositeMaterial(stage: StageUniforms, scene: Texture, bloom: Texture): MeshBasicNodeMaterial {
    const material = fullScreen(new MeshBasicNodeMaterial())
    const base = texture(scene, screenUV).rgb
    const glow = texture(bloom, screenUV).rgb
    const graded = toneMap(base.add(glow.mul(0.9)))
    const corner = screenUV.sub(0.5).length()
    const vignette = float(1).sub(smoothstep(0.35, 0.85, corner).mul(0.45))
    const diagnostic = toneMap(base)
        .mul(0.25)
        .add(glow.mul(swatch(PALETTE.ink.hex)).mul(1.5))
    material.colorNode = vec4(mix(graded.mul(vignette), diagnostic, lensMask(stage)), 1)
    return material
}

/** One layer of the exploded frame: a pass's picture on a card. `gain` lifts a dim buffer into view. */
export function createLayerMaterial(picture: Texture, gain = 1, curve = false): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const colour = texture(picture, uv()).rgb.mul(gain)
    material.colorNode = vec4(curve ? toneMap(colour) : colour, 1)
    material.fog = false
    material.transparent = false
    return material
}
