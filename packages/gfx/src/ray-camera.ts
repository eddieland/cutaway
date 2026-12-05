import type { PerspectiveCamera } from 'three'

import type { RayCamera } from '@cutaway/core'

const f = Math.fround

/**
 * A camera as the rays take it: an eye and three vectors, the last two scaled by the lens, each rounded as a shader
 * holds it. Script and shader are both given this one, so both make the same ray for a pixel.
 */
export function rayCameraOf(camera: PerspectiveCamera, widthPx: number, heightPx: number): RayCamera {
    const m = camera.matrixWorld.elements
    const tan = Math.tan((camera.fov * Math.PI) / 360)
    const wide = tan * camera.aspect
    return {
        widthPx,
        heightPx,
        eye: [f(m[12]), f(m[13]), f(m[14])],
        forward: [f(-m[8]), f(-m[9]), f(-m[10])],
        right: [f(m[0] * wide), f(m[1] * wide), f(m[2] * wide)],
        up: [f(m[4] * tan), f(m[5] * tan), f(m[6] * tan)],
    }
}
