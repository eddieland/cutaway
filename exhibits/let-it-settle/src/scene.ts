import {
    BufferAttribute,
    BufferGeometry,
    DataTexture,
    LatheGeometry,
    Mesh,
    NearestFilter,
    RGFormat,
    SphereGeometry,
    UnsignedByteType,
    Vector2,
} from 'three'

import type { ExhibitGfx } from '@cutaway/kit'

import {
    STATE_ASLEEP,
    STATE_AWAKE,
    STATE_MOVED,
    createSandMaterial,
    createSteelMaterial,
    createWoodMaterial,
} from './sand.tsl.ts'
import { BALL_RADIUS_CELLS, CELL_M, GRAIN_M, GRID, TABLE_RADIUS_CELLS } from './technique.ts'
import type { SandTable } from './technique.ts'

const CENTER = (GRID - 1) / 2
export const BALL_RADIUS_M = BALL_RADIUS_CELLS * CELL_M
/** The frame's inner wall stands a little inside the sand's edge, so the grid's stepped rim is never seen. */
const RIM_INNER_M = (TABLE_RADIUS_CELLS - 1.5) * CELL_M
const RIM_OUTER_M = RIM_INNER_M + 0.05
const RIM_TOP_M = 0.024
const TABLE_DEPTH_M = 0.07

export interface SandScene {
    /** Copy heights and what was awake into the bed's texture. `everyCell` marks every cell as checked. */
    sync: (table: SandTable, everyCell: boolean) => void
    dispose: () => void
}

/** A grid with a vertex per cell and two triangles per square of four table cells. Positions are cell numbers. */
function createBedGeometry(table: SandTable): BufferGeometry {
    const positions = new Float32Array(GRID * GRID * 3)
    for (let y = 0; y < GRID; y++) {
        for (let x = 0; x < GRID; x++) {
            const at = (y * GRID + x) * 3
            positions[at] = x
            positions[at + 2] = y
        }
    }
    const { solid } = table
    const indices: number[] = []
    for (let y = 0; y < GRID - 1; y++) {
        for (let x = 0; x < GRID - 1; x++) {
            const a = y * GRID + x
            const b = a + 1
            const c = a + GRID
            const d = c + 1
            if (solid[a] === 0 && solid[b] === 0 && solid[c] === 0 && solid[d] === 0) {
                // Wound so the faces look up.
                indices.push(a, c, b, b, c, d)
            }
        }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(positions, 3))
    geometry.setIndex(new BufferAttribute(new Uint32Array(indices), 1))
    return geometry
}

/** The frame: an inner wall, a flat top, an outer wall and a base, turned on a lathe. */
function createRimGeometry(): LatheGeometry {
    // Inside to out: down the inner wall, across the top, down the outer wall and in under the base. The
    // lathe's faces look outward for a profile in this order.
    const profile = [
        new Vector2(RIM_INNER_M, -0.002),
        new Vector2(RIM_INNER_M, RIM_TOP_M - 0.004),
        new Vector2(RIM_INNER_M + 0.004, RIM_TOP_M),
        new Vector2(RIM_OUTER_M - 0.004, RIM_TOP_M),
        new Vector2(RIM_OUTER_M, RIM_TOP_M - 0.004),
        new Vector2(RIM_OUTER_M, -TABLE_DEPTH_M),
        new Vector2(0, -TABLE_DEPTH_M),
    ]
    return new LatheGeometry(profile, 160)
}

export function buildSandScene(gfx: ExhibitGfx, table: SandTable): SandScene {
    const texels = new Uint8Array(GRID * GRID * 2)
    const bed = new DataTexture(texels, GRID, GRID, RGFormat, UnsignedByteType)
    bed.minFilter = NearestFilter
    bed.magFilter = NearestFilter
    bed.generateMipmaps = false
    bed.needsUpdate = true

    const bedGeometry = createBedGeometry(table)
    const sandMaterial = createSandMaterial(gfx.stage, bed, GRID, CELL_M, GRAIN_M)
    const sand = new Mesh(bedGeometry, sandMaterial)
    sand.name = 'let-it-settle-sand'

    const rimGeometry = createRimGeometry()
    const woodMaterial = createWoodMaterial(gfx.stage)
    const rim = new Mesh(rimGeometry, woodMaterial)
    rim.name = 'let-it-settle-frame'

    const ballGeometry = new SphereGeometry(BALL_RADIUS_M, 32, 16)
    const steelMaterial = createSteelMaterial(gfx.stage)
    const ball = new Mesh(ballGeometry, steelMaterial)
    ball.name = 'let-it-settle-ball'

    for (const mesh of [sand, rim, ball]) {
        // Rule 4: three's culling stays off.
        mesh.frustumCulled = false
        mesh.matrixAutoUpdate = false
        mesh.updateMatrix()
    }
    gfx.scene.add(sand, rim, ball)

    return {
        sync(t, everyCell) {
            const { heights, listedTick, movedTick, solid } = t
            // After a tick, `tick` is the next one: its list is the awake cells, and moves are stamped one back.
            const now = t.tick
            const last = t.tick - 1
            for (let c = 0; c < heights.length; c++) {
                const at = c * 2
                texels[at] = Math.min(255, heights[c] ?? 0)
                let state = STATE_ASLEEP
                if (movedTick[c] === last) {
                    state = STATE_MOVED
                } else if (solid[c] === 0 && (everyCell || listedTick[c] === now)) {
                    state = STATE_AWAKE
                }
                texels[at + 1] = state
            }
            bed.needsUpdate = true
            ball.position.set((t.ballX - CENTER) * CELL_M, BALL_RADIUS_M, (t.ballY - CENTER) * CELL_M)
            ball.updateMatrix()
        },

        dispose() {
            gfx.scene.remove(sand, rim, ball)
            bedGeometry.dispose()
            rimGeometry.dispose()
            ballGeometry.dispose()
            sandMaterial.dispose()
            woodMaterial.dispose()
            steelMaterial.dispose()
            bed.dispose()
        },
    }
}
