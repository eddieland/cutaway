import { Mesh, PlaneGeometry } from 'three'

import { INSTANCE_STRIDE, InstanceSet } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import type { LiveCells } from './live.ts'
import { createSeedGround } from './scene.tsl.ts'

/** Width of one cell of the world, in meters. */
export const CELL_M = 1.1

/**
 * The kit pieces a cell may hold: name, share of the cells, and a size that makes it read
 * from the air. Most of the island is small, cheap pieces, because all of it is drawn at once.
 */
const KINDS: readonly (readonly [name: string, share: number, size: number])[] = [
    ['bush', 0.44, 2],
    ['box_A', 0.14, 2.2],
    ['box_B', 0.12, 2.4],
    ['bench', 0.08, 1.7],
    ['trash_A', 0.05, 3],
    ['dumpster', 0.05, 1.3],
    ['streetlight', 0.04, 1],
    ['watertower', 0.04, 1.2],
    ['building_A_withoutBase', 0.02, 0.62],
    ['building_C_withoutBase', 0.02, 0.62],
]

export interface SeedScene {
    readonly instances: InstanceSet
    /** Rewrite the instances from the live cells. Returns how many objects there are. */
    sync: (live: LiveCells, focusX: number, focusZ: number, density: number) => number
    /** Where the ground exists: center and radius in meters. */
    setIsland: (xM: number, zM: number, radiusM: number) => void
    dispose: () => void
}

/** The ground and one instance set big enough for a full disk of cells. */
export function buildSeedScene(gfx: ExhibitGfx, maxObjects: number): SeedScene {
    const models = KINDS.map(([name]) => gfx.artKit.model(name))
    // Cumulative shares: a cell's `pick` falls into exactly one kind's band.
    const upTo: number[] = []
    let total = 0
    for (const [, share] of KINDS) {
        total += share
        upTo.push(total)
    }
    const kindOf = (pick: number): number => {
        const p = pick * total
        let kind = 0
        while (kind < upTo.length - 1 && p >= (upTo[kind] ?? 0)) {
            kind += 1
        }
        return kind
    }

    const instances = new InstanceSet({
        kit: gfx.artKit,
        stage: gfx.stage,
        runs: models.map((model) => ({ model, start: 0, count: 0 })),
        data: new Float32Array(maxObjects * INSTANCE_STRIDE),
    })
    instances.object.name = 'seed-objects'
    models.forEach((_model, kind) => instances.setDrawn(kind, 0, 0))

    const { material: groundMaterial, island } = createSeedGround(gfx.stage, CELL_M)
    const groundGeometry = new PlaneGeometry(1400, 1400)
    groundGeometry.rotateX(-Math.PI / 2)
    const ground = new Mesh(groundGeometry, groundMaterial)
    ground.name = 'seed-ground'
    ground.frustumCulled = false
    ground.renderOrder = -1
    ground.matrixAutoUpdate = false
    gfx.scene.add(ground, instances.object)

    const start = new Uint32Array(KINDS.length + 1)
    const cursor = new Uint32Array(KINDS.length)

    return {
        instances,
        sync(live, focusX, focusZ, density) {
            // Two passes over the disk: count each kind, then write each object into its kind's run.
            start.fill(0)
            for (let i = 0; i < live.diskCells; i++) {
                const slot = live.slotOf(focusX + (live.offsets[i * 2] ?? 0), focusZ + (live.offsets[i * 2 + 1] ?? 0))
                if (slot !== -1 && (live.roll[slot] ?? 1) < density) {
                    const kind = kindOf(live.pick[slot] ?? 0) + 1
                    start[kind] = (start[kind] ?? 0) + 1
                }
            }
            for (let kind = 0; kind < KINDS.length; kind++) {
                start[kind + 1] = (start[kind + 1] ?? 0) + (start[kind] ?? 0)
                cursor[kind] = start[kind] ?? 0
            }
            const { data, slots } = instances
            let id = 0
            for (let i = 0; i < live.diskCells; i++) {
                const slot = live.slotOf(focusX + (live.offsets[i * 2] ?? 0), focusZ + (live.offsets[i * 2 + 1] ?? 0))
                // The same rule `fillCell` applies: a cell holds an object when its fraction is under the bar.
                if (slot === -1 || (live.roll[slot] ?? 1) >= density) {
                    continue
                }
                const kind = kindOf(live.pick[slot] ?? 0)
                const model = models[kind]
                const size = (KINDS[kind]?.[2] ?? 1) * (live.scale[slot] ?? 1)
                const at = id * INSTANCE_STRIDE
                // Offsets use the middle 60% of the cell, so a piece never leans into its neighbor's square.
                data[at] = ((live.cellX[slot] ?? 0) + 0.5 + (live.offsetX[slot] ?? 0) * 0.6) * CELL_M
                data[at + 1] = -(model?.min[1] ?? 0) * size
                data[at + 2] = ((live.cellZ[slot] ?? 0) + 0.5 + (live.offsetZ[slot] ?? 0) * 0.6) * CELL_M
                data[at + 3] = size
                data[at + 4] = live.yawRad[slot] ?? 0
                data[at + 5] = kind === 0 ? 0.12 : 0
                data[at + 6] = kind
                const to = cursor[kind] ?? 0
                slots[to] = id
                cursor[kind] = to + 1
                id += 1
            }
            for (let kind = 0; kind < KINDS.length; kind++) {
                const first = start[kind] ?? 0
                instances.setDrawn(kind, first, (start[kind + 1] ?? first) - first)
            }
            instances.commitData()
            instances.commit()
            return id
        },
        setIsland(xM, zM, radiusM) {
            island.value.set(xM, zM, radiusM)
        },
        dispose() {
            gfx.scene.remove(ground, instances.object)
            instances.dispose()
            groundGeometry.dispose()
            groundMaterial.dispose()
        },
    }
}
