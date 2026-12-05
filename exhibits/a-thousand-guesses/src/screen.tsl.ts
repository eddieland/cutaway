import type { Texture } from 'three'
import { texture, uv, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

/**
 * A traced picture on its rectangle: each traced pixel a flat square. The trace stores the square root of its
 * color, since its target holds bytes; this squares it again.
 */
export function createScreenMaterial(picture: Texture): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    material.name = 'a-thousand-guesses-screen'
    material.fog = false
    // A target's first row is its top one, so v is turned over, as `ScaledFrame` does.
    const stored = texture(picture, uv().flipY()).rgb
    material.colorNode = vec4(stored.mul(stored), 1)
    return material
}
