import { Vector3 } from 'three'
import type { Matrix4, PerspectiveCamera } from 'three'

import { PALETTE } from '@cutaway/core'
import type { DebugDraw } from '@cutaway/gfx'

import type { PortalWorld } from './portals.ts'
import type { Traversal } from './technique.ts'

const eye = new Vector3()
const forward = new Vector3()
const ray = new Vector3()
const near = new Float32Array(12)
const far = new Float32Array(12)
/** Screen x, y of a window's four corners, as picks from (x0, y0, x1, y1), in loop order. */
const CORNER = [0, 1, 2, 1, 2, 3, 0, 3]

/**
 * The reveal: every step of the walk as a pyramid. Each starts at the doorway it was seen
 * through (the first starts at the eye), is as wide as that step's window of the screen, and
 * runs to the back of the cell it looks into. Together they are the chain of shrinking
 * pyramids that is the whole algorithm.
 */
export function drawChain(
    draw: DebugDraw,
    camera: PerspectiveCamera,
    inverseViewProjection: Matrix4,
    world: PortalWorld,
    walk: Traversal,
): void {
    eye.setFromMatrixPosition(camera.matrixWorld)
    camera.getWorldDirection(forward)
    const hex = PALETTE.frustum.hex
    for (let s = 0; s < walk.steps; s++) {
        const cell = walk.stepCell[s] ?? 0
        const portal = walk.stepPortal[s] ?? -1
        // How far along the view the pyramid starts and ends: at the doorway, and at the cell's far corner.
        let startM = camera.near
        if (portal !== -1) {
            startM = Infinity
            for (let c = 0; c < 4; c++) {
                const at = portal * 12 + c * 3
                ray.set(
                    world.portalCorners[at] ?? 0,
                    world.portalCorners[at + 1] ?? 0,
                    world.portalCorners[at + 2] ?? 0,
                )
                startM = Math.min(startM, ray.sub(eye).dot(forward))
            }
            startM = Math.max(camera.near, startM)
        }
        let endM = 0
        for (let c = 0; c < 8; c++) {
            ray.set(
                world.cellBox[cell * 6 + (c & 1) * 3] ?? 0,
                world.cellBox[cell * 6 + ((c >> 1) & 1) * 3 + 1] ?? 0,
                world.cellBox[cell * 6 + ((c >> 2) & 1) * 3 + 2] ?? 0,
            )
            endM = Math.max(endM, ray.sub(eye).dot(forward))
        }
        endM = Math.min(camera.far, Math.max(startM + 0.2, endM))
        for (let c = 0; c < 4; c++) {
            const sx = walk.stepWindow[s * 4 + (CORNER[c * 2] ?? 0)] ?? 0
            const sy = walk.stepWindow[s * 4 + (CORNER[c * 2 + 1] ?? 0)] ?? 0
            // A point on this corner's line of sight, then the points on it at the two depths.
            ray.set(sx, sy, 0.5).applyMatrix4(inverseViewProjection).sub(eye)
            const perMeter = 1 / ray.dot(forward)
            near[c * 3] = eye.x + ray.x * perMeter * startM
            near[c * 3 + 1] = eye.y + ray.y * perMeter * startM
            near[c * 3 + 2] = eye.z + ray.z * perMeter * startM
            far[c * 3] = eye.x + ray.x * perMeter * endM
            far[c * 3 + 1] = eye.y + ray.y * perMeter * endM
            far[c * 3 + 2] = eye.z + ray.z * perMeter * endM
        }
        for (let c = 0; c < 4; c++) {
            const d = ((c + 1) % 4) * 3
            const a = c * 3
            draw.line(
                near[a] ?? 0,
                near[a + 1] ?? 0,
                near[a + 2] ?? 0,
                far[a] ?? 0,
                far[a + 1] ?? 0,
                far[a + 2] ?? 0,
                hex,
            )
            draw.line(far[a] ?? 0, far[a + 1] ?? 0, far[a + 2] ?? 0, far[d] ?? 0, far[d + 1] ?? 0, far[d + 2] ?? 0, hex)
            if (portal !== -1) {
                // The doorway's outline, as the window it makes.
                draw.line(
                    near[a] ?? 0,
                    near[a + 1] ?? 0,
                    near[a + 2] ?? 0,
                    near[d] ?? 0,
                    near[d + 1] ?? 0,
                    near[d + 2] ?? 0,
                    hex,
                )
            }
        }
    }
    draw.sphere(eye.x, eye.y, eye.z, 0.18, hex)
    draw.line(eye.x, 0, eye.z, eye.x, eye.y + 2.2, eye.z, hex, true)
    draw.label('culling camera', eye.x, eye.y + 2.2, eye.z, hex)
}

/**
 * The rooms that were not drawn, as the boxes the tests saw. Orange and dashed for a room
 * inside the frustum that no chain of doors reached: hidden by walls, which is what this
 * exhibit culls. Red for a room outside the frustum altogether, which E2.2 already culled.
 */
export function drawCulledRooms(
    draw: DebugDraw,
    world: PortalWorld,
    drawn: Uint8Array,
    inWedge: Uint8Array,
    outsideToo: boolean,
): void {
    for (let c = 0; c < world.rooms; c++) {
        if (drawn[c] === 1 || (inWedge[c] !== 1 && !outsideToo)) {
            continue
        }
        const behindWalls = inWedge[c] === 1
        const swatch = behindWalls ? PALETTE.rejectedOcclusion : PALETTE.rejectedFrustum
        const b = c * 6
        draw.box(
            world.cellBox[b] ?? 0,
            0,
            world.cellBox[b + 2] ?? 0,
            world.cellBox[b + 3] ?? 0,
            world.cellBox[b + 4] ?? 0,
            world.cellBox[b + 5] ?? 0,
            swatch.hex,
            behindWalls,
        )
    }
}

/**
 * The doorway nearest a line of sight: the one whose middle the ray passes within half a
 * meter of, closest first. Only doorways of drawn cells count, so a door cannot be worked
 * through a wall. `ndcX` and `ndcY` run -1..1. Returns -1 when the ray meets none.
 */
export function pickPortal(
    camera: PerspectiveCamera,
    ndcX: number,
    ndcY: number,
    world: PortalWorld,
    drawn: Uint8Array,
): number {
    eye.setFromMatrixPosition(camera.matrixWorld)
    ray.set(ndcX, ndcY, 0.5).unproject(camera).sub(eye).normalize()
    let best = -1
    let bestM = Infinity
    for (let p = 0; p < world.portals; p++) {
        if (drawn[world.portalCells[p * 2] ?? 0] !== 1 && drawn[world.portalCells[p * 2 + 1] ?? 0] !== 1) {
            continue
        }
        const at = p * 12
        // The doorway's middle: half-way between two opposite corners.
        const cx = ((world.portalCorners[at] ?? 0) + (world.portalCorners[at + 6] ?? 0)) / 2 - eye.x
        const cy = ((world.portalCorners[at + 1] ?? 0) + (world.portalCorners[at + 7] ?? 0)) / 2 - eye.y
        const cz = ((world.portalCorners[at + 2] ?? 0) + (world.portalCorners[at + 8] ?? 0)) / 2 - eye.z
        const alongM = cx * ray.x + cy * ray.y + cz * ray.z
        const offM = Math.hypot(cx - ray.x * alongM, cy - ray.y * alongM, cz - ray.z * alongM)
        if (alongM > 0 && offM < 0.55 && alongM < bestM) {
            bestM = alongM
            best = p
        }
    }
    return best
}
