import { buildDungeonMesh, placeProps } from '@cutaway/core'
import type { Dungeon } from '@cutaway/core'
import { DungeonView, INSTANCE_STRIDE, InstanceSet } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import { cellAtTile } from './portals.ts'
import type { PortalWorld } from './portals.ts'

/** Kit pieces that furnish the rooms: name and size. */
const PROPS: readonly (readonly [name: string, size: number])[] = [
    ['box_A', 2.1],
    ['box_B', 2.3],
    ['bench', 1.5],
    ['dumpster', 1.05],
    ['trash_A', 2.6],
]
const PROP_SHARE = 0.14

export interface DoorwaysScene {
    /** One per tile: the cell standing there, or -1 for rock. The walker's collision reads it. */
    readonly tileCell: Int16Array
    /** Triangles of dungeon in the index list right now. */
    triangles: number
    /**
     * Draw the cells flagged in `visible`, the closed doors that border one of them, and the
     * props of the visible rooms. Does nothing when the set is the same as last time.
     */
    apply: (visible: Uint8Array) => void
    dispose: () => void
}

/** The dungeon's one mesh with a slab for every doorway, and the props, both drawn by list. */
export function buildDoorwaysScene(gfx: ExhibitGfx, dungeon: Dungeon, world: PortalWorld, seed: number): DoorwaysScene {
    const view = new DungeonView(gfx.stage, gfx.artKit.texture, dungeon.width, dungeon.height)
    view.object.name = 'doorways-dungeon'
    view.slab.name = 'doorways-slab'
    const mesh = buildDungeonMesh(dungeon, { doors: true })
    view.show(mesh)

    const models = PROPS.map(([name]) => gfx.artKit.model(name))
    const props = placeProps(dungeon, seed, PROPS.length, PROP_SHARE)
    const data = new Float32Array(Math.max(1, props.count) * INSTANCE_STRIDE)
    for (let i = 0; i < props.count; i++) {
        const kind = props.kind[i] ?? 0
        const size = PROPS[kind]?.[1] ?? 1
        const at = i * INSTANCE_STRIDE
        data[at] = props.x[i] ?? 0
        data[at + 1] = -(models[kind]?.min[1] ?? 0) * size
        data[at + 2] = props.z[i] ?? 0
        data[at + 3] = size
        data[at + 4] = props.yawRad[i] ?? 0
        data[at + 6] = kind
    }
    const instances = new InstanceSet({
        kit: gfx.artKit,
        stage: gfx.stage,
        runs: models.map((model, kind) => {
            const start = props.kindStart[kind] ?? 0
            return { model, start, count: (props.kindStart[kind + 1] ?? start) - start }
        }),
        data,
    })
    instances.object.name = 'doorways-props'
    gfx.scene.add(view.slab, view.object, instances.object)

    const tileCell = new Int16Array(dungeon.width * dungeon.height)
    for (let z = 0; z < dungeon.height; z++) {
        for (let x = 0; x < dungeon.width; x++) {
            tileCell[z * dungeon.width + x] = cellAtTile(dungeon, x, z)
        }
    }

    /** One flag per run of the mesh: cells, then doors. */
    const flags = new Uint8Array(mesh.cells + mesh.doors)
    const previous = new Uint8Array(flags.length).fill(255)

    const scene: DoorwaysScene = {
        tileCell,
        triangles: 0,
        apply(visible) {
            let changed = false
            for (let c = 0; c < world.cells; c++) {
                flags[c] = visible[c] ?? 0
            }
            for (let p = 0; p < world.portals; p++) {
                // A closed door is drawn with whichever side of it is drawn.
                const a = world.portalCells[p * 2] ?? 0
                const b = world.portalCells[p * 2 + 1] ?? 0
                flags[world.cells + p] = world.open[p] === 0 && (visible[a] === 1 || visible[b] === 1) ? 1 : 0
            }
            for (let i = 0; i < flags.length && !changed; i++) {
                changed = flags[i] !== previous[i]
            }
            if (!changed) {
                return
            }
            previous.set(flags)
            scene.triangles = view.drawRuns(flags)
            // Props: the slot list names the props whose room is drawn, kind by kind (D12).
            let at = 0
            for (let kind = 0; kind < PROPS.length; kind++) {
                const first = at
                for (let i = props.kindStart[kind] ?? 0; i < (props.kindStart[kind + 1] ?? 0); i++) {
                    if (visible[props.room[i] ?? 0] === 1) {
                        instances.slots[at++] = i
                    }
                }
                instances.setDrawn(kind, first, at - first)
            }
            instances.commit()
        },
        dispose() {
            gfx.scene.remove(view.slab, view.object, instances.object)
            instances.dispose()
            view.dispose()
        },
    }
    return scene
}
