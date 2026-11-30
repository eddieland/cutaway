import { Vector3 } from 'three'
import type { PerspectiveCamera } from 'three'

import { PALETTE } from '@cutaway/core'
import type { DebugDraw } from '@cutaway/gfx'

const eye = new Vector3()
const ray = new Vector3()

/**
 * The line of sight through a point on screen, as an origin and a direction written into
 * `out` (six numbers). `ndcX` and `ndcY` run -1..1.
 */
export function screenRay(camera: PerspectiveCamera, ndcX: number, ndcY: number, out: Float32Array): void {
    eye.setFromMatrixPosition(camera.matrixWorld)
    ray.set(ndcX, ndcY, 0.5).unproject(camera).sub(eye).normalize()
    out.set([eye.x, eye.y, eye.z, ray.x, ray.y, ray.z])
}

/** Blocks along the cut, and up and down it, that are looked at for ghosts. */
const ALONG = 5
const UP_DOWN = 4

/**
 * Under the Lens, on the plane where the terrain is cut open: every block that exists and
 * has no face at all, because all six of its neighbours are solid, as a blue wire box. They
 * are drawn around the point the Lens centre looks at. Returns how many were drawn.
 *
 * (px, pz) is a point on the cut and (nx, nz) its normal, pointing at the camera.
 */
export function drawHiddenBlocks(
    draw: DebugDraw,
    sight: Float32Array,
    px: number,
    pz: number,
    nx: number,
    nz: number,
    solid: (x: number, y: number, z: number) => boolean,
): number {
    // Where the line of sight meets the cut plane.
    const [ox = 0, oy = 0, oz = 0, dx = 0, dy = 0, dz = 0] = sight
    const towards = dx * nx + dz * nz
    if (Math.abs(towards) < 1e-6) {
        return 0
    }
    const t = ((px - ox) * nx + (pz - oz) * nz) / towards
    if (t <= 0) {
        return 0
    }
    const hitX = ox + dx * t
    const hitY = oy + dy * t
    const hitZ = oz + dz * t
    let drawn = 0
    for (let along = -ALONG; along <= ALONG; along++) {
        // Step along the cut, and half a block behind it, into the terrain that is still drawn.
        const x = Math.floor(hitX + nz * along - nx * 0.5)
        const z = Math.floor(hitZ - nx * along - nz * 0.5)
        for (let up = -UP_DOWN; up <= UP_DOWN; up++) {
            const y = Math.floor(hitY) + up
            const buried =
                solid(x, y, z) &&
                solid(x + 1, y, z) &&
                solid(x - 1, y, z) &&
                solid(x, y + 1, z) &&
                solid(x, y - 1, z) &&
                solid(x, y, z + 1) &&
                solid(x, y, z - 1)
            if (buried) {
                draw.box(x + 0.08, y + 0.08, z + 0.08, x + 0.92, y + 0.92, z + 0.92, PALETTE.faceHidden.hex)
                drawn += 1
            }
        }
    }
    return drawn
}
