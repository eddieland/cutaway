import { Mesh, PlaneGeometry } from 'three'

import { INSTANCE_STRIDE, InstanceSet } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import type { LivePark } from './park.ts'
import { createParkGround } from './scene.tsl.ts'
import { CELL_M, TILE, TILE_CELLS } from './technique.ts'

/** What stands on a kept point: name, share of the points, and a size that reads from the air. */
const KINDS: readonly (readonly [name: string, share: number, size: number])[] = [
    ['bush', 0.82, 3.1],
    ['bench', 0.11, 2.2],
    ['streetlight', 0.07, 1.2],
]

export interface ParkScene {
    /** Rewrite the instances from the live tiles. Returns how many objects there are. */
    sync: (park: LivePark) => number
    /** Where the ground exists: center and radius in meters. */
    setIsland: (xM: number, zM: number, radiusM: number) => void
    dispose: () => void
}

/** The lawn and one instance set big enough for a full disk of tiles. */
export function buildParkScene(gfx: ExhibitGfx, maxObjects: number): ParkScene {
    const models = KINDS.map(([name]) => gfx.artKit.model(name))
    const upTo: number[] = []
    let total = 0
    for (const [, share] of KINDS) {
        total += share
        upTo.push(total)
    }
    const kindOf = (pick: number): number => {
        let kind = 0
        while (kind < upTo.length - 1 && pick * total >= (upTo[kind] ?? 0)) {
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
    instances.object.name = 'elbow-room-objects'
    models.forEach((_model, kind) => instances.setDrawn(kind, 0, 0))

    const { material: groundMaterial, island } = createParkGround(gfx.stage, CELL_M, TILE * CELL_M)
    const groundGeometry = new PlaneGeometry(2400, 2400)
    groundGeometry.rotateX(-Math.PI / 2)
    const ground = new Mesh(groundGeometry, groundMaterial)
    ground.name = 'elbow-room-ground'
    ground.frustumCulled = false
    ground.renderOrder = -1
    ground.matrixAutoUpdate = false
    gfx.scene.add(ground, instances.object)

    const start = new Uint32Array(KINDS.length + 1)
    const cursor = new Uint32Array(KINDS.length)

    return {
        sync(park) {
            // Two passes over the tiles: count each kind, then write each object into its kind's run.
            start.fill(0)
            for (const { tile } of park.live.values()) {
                for (let n = 0; n < TILE_CELLS; n++) {
                    if (tile.kept[n] === 1) {
                        const kind = kindOf(tile.pick[n] ?? 0) + 1
                        start[kind] = (start[kind] ?? 0) + 1
                    }
                }
            }
            for (let kind = 0; kind < KINDS.length; kind++) {
                start[kind + 1] = (start[kind + 1] ?? 0) + (start[kind] ?? 0)
                cursor[kind] = start[kind] ?? 0
            }
            const { data, slots } = instances
            let id = 0
            for (const { tile } of park.live.values()) {
                for (let n = 0; n < TILE_CELLS && id < maxObjects; n++) {
                    if (tile.kept[n] !== 1) {
                        continue
                    }
                    const kind = kindOf(tile.pick[n] ?? 0)
                    const size = KINDS[kind]?.[2] ?? 1
                    const at = id * INSTANCE_STRIDE
                    data[at] = tile.x[n] ?? 0
                    data[at + 1] = -(models[kind]?.min[1] ?? 0) * size
                    data[at + 2] = tile.z[n] ?? 0
                    data[at + 3] = size
                    data[at + 4] = (tile.turn[n] ?? 0) * Math.PI * 2
                    data[at + 5] = kind === 0 ? 0.12 : 0
                    data[at + 6] = kind
                    const to = cursor[kind] ?? 0
                    slots[to] = id
                    cursor[kind] = to + 1
                    id += 1
                }
            }
            for (let kind = 0; kind < KINDS.length; kind++) {
                const first = start[kind] ?? 0
                instances.setDrawn(kind, first, Math.min(maxObjects, start[kind + 1] ?? first) - first)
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
