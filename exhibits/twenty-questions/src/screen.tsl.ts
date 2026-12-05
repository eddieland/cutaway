import type { Texture } from 'three'
import { abs, float, mix, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { lensMask, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/** Box tests at which the heat map is fully hot. */
export const HEAT_FULL_TESTS = 200

export interface ScreenControls {
    /** The strip where every box is asked, as shares of the picture's width; (-1, -1) for none. */
    readonly strip: { value: { set: (x: number, y: number) => unknown } }
}

/**
 * A traced picture on its rectangle. Outside the Lens it is the picture. Inside, each pixel is the number of box
 * tests its ray made, from cool for a few to hot for many: the trace keeps that count in the picture's alpha.
 * The strip the break-it switch makes is marked by a line down each side.
 */
export function createScreenMaterial(
    stage: StageUniforms,
    picture: Texture,
): { material: MeshBasicNodeMaterial; controls: ScreenControls } {
    const strip = uniform(vec2(-1, -1))
    const material = new MeshBasicNodeMaterial()
    material.name = 'twenty-questions-screen'
    material.fog = false
    // A target's first row is its top one, so v is turned over, as `ScaledFrame` does.
    const stored = texture(picture, uv().flipY())
    const seen = stored.rgb.mul(stored.rgb)
    // Alpha is tests over 255.
    const heat = stored.a.mul(255 / HEAT_FULL_TESTS).clamp(0, 1)
    const cool = vec3(0.02, 0.05, 0.16)
    const warm = swatch(PALETTE.nodeSplit.hex)
    const hot = swatch(PALETTE.nodeRejected.hex)
    const map = mix(mix(cool, warm, smoothstep(0.1, 0.6, heat)), hot, smoothstep(0.6, 1, heat))
    const shown = mix(seen, map, lensMask(stage))
    const edge = float(0.0015)
    const onEdge = abs(uv().x.sub(strip.x))
        .lessThan(edge)
        .or(abs(uv().x.sub(strip.y)).lessThan(edge))
    material.colorNode = vec4(mix(shown, swatch(PALETTE.falsePositive.hex), onEdge.select(float(1), float(0))), 1)
    return { material, controls: { strip } }
}
