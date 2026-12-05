import type { Texture } from 'three'
import {
    float,
    floor,
    fwidth,
    min,
    mix,
    positionWorld,
    smoothstep,
    texture,
    uniform,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { fogged, lensMask } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

export interface WallMaterial {
    readonly material: MeshBasicNodeMaterial
    /** Pixels across and down that the picture now has; the texture may be larger. */
    readonly sizePx: { value: { set: (x: number, y: number) => unknown } }
}

/**
 * A screen in the hall: a picture shown as the grid it is, each pixel a lit square with a dark line round it.
 * Under the Lens a pixel comes apart into what it holds. For most screens that is its three numbers, as red, green
 * and blue stripes, the way a real panel shows them. For a screen with `lensShowsDepth` it is the fourth number
 * the 3D rooms keep for every pixel: how far away the thing it shows is, near bright and far dark.
 *
 * `cutout` drops pixels whose fourth number is zero: a layer of a 2D picture, empty where nothing was copied.
 */
export function createWallMaterial(
    stage: StageUniforms,
    picture: Texture,
    maxWidthPx: number,
    maxHeightPx: number,
    lensShowsDepth: boolean,
    cutout: boolean,
): WallMaterial {
    const material = new MeshBasicNodeMaterial()
    const sizePx = uniform(vec2(maxWidthPx, maxHeightPx))
    // Row 0 of the picture is its top; the quad's v runs upwards.
    const at = vec2(uv().x, float(1).sub(uv().y)).mul(sizePx)
    const texel = texture(picture, floor(at).add(0.5).div(vec2(maxWidthPx, maxHeightPx)))
    const inCell = at.fract()
    // The dark line round each pixel, faded out once a pixel is too small on screen to carry one.
    const toEdge = min(min(inCell.x, float(1).sub(inCell.x)), min(inCell.y, float(1).sub(inCell.y)))
    const cellsPerScreenPx = fwidth(at.x).add(fwidth(at.y))
    const lineStrength = float(1).sub(smoothstep(0.08, 0.3, cellsPerScreenPx))
    const body = mix(float(1), smoothstep(0.02, 0.1, toEdge), lineStrength.mul(0.85))
    const shown = texel.rgb.mul(body)

    let underLens = vec3(texel.a.oneMinus().pow(1.6)).mul(body)
    if (!lensShowsDepth) {
        // Three stripes a pixel: how much red, how much green, how much blue.
        const stripe = floor(inCell.x.mul(3))
        const only = vec3(stripe.equal(0).select(1, 0), stripe.equal(1).select(1, 0), stripe.equal(2).select(1, 0))
        const stripeBody = smoothstep(0, 0.12, inCell.x.mul(3).fract()).mul(body)
        underLens = texel.rgb
            .mul(only)
            .mul(1.8)
            .mul(mix(float(1), stripeBody, lineStrength))
    }
    const color = mix(shown, underLens, lensMask(stage))
    material.colorNode = vec4(fogged(stage, color, positionWorld), 1)
    if (cutout) {
        material.maskNode = texel.a.greaterThan(0.5)
    }
    material.fog = false
    return { material, sizePx }
}
