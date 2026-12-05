import { buildDungeonMesh, placeProps } from '@cutaway/core'
import type { Dungeon } from '@cutaway/core'
import { DungeonView, INSTANCE_STRIDE, InstanceSet } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

/** Kit pieces that furnish the rooms: name and size. */
const PROPS: readonly (readonly [name: string, size: number])[] = [
    ['box_A', 2.1],
    ['box_B', 2.3],
    ['bench', 1.5],
    ['dumpster', 1.05],
    ['trash_A', 2.6],
]
const MAX_PROPS = 2048
/** Share of a room's inner tiles that hold a prop. */
const PROP_SHARE = 0.14

export interface RoomsScene {
    /** Replace the dungeon on show. `sealed` has a 1 for every room the flood fill did not reach. */
    show: (dungeon: Dungeon, sealed: Uint8Array, seed: number) => void
    /** 0..1: how far the dungeon has assembled. */
    setProgress: (progress: number) => void
    dispose: () => void
}

/** The dungeon's mesh on its slab, and the props in its rooms. */
export function buildRoomsScene(gfx: ExhibitGfx, widthTiles: number, heightTiles: number): RoomsScene {
    const view = new DungeonView(gfx.stage, gfx.artKit.texture, widthTiles, heightTiles)
    view.object.name = 'rooms-dungeon'
    view.slab.name = 'rooms-slab'

    const models = PROPS.map(([name]) => gfx.artKit.model(name))
    const instances = new InstanceSet({
        kit: gfx.artKit,
        stage: gfx.stage,
        runs: models.map((model) => ({ model, start: 0, count: 0 })),
        data: new Float32Array(MAX_PROPS * INSTANCE_STRIDE),
    })
    instances.object.name = 'rooms-props'
    const runFirst = new Uint32Array(PROPS.length)
    const runCount = new Uint32Array(PROPS.length)
    let propsShown = false

    gfx.scene.add(view.slab, view.object, instances.object)

    const showProps = (on: boolean): void => {
        propsShown = on
        for (let kind = 0; kind < PROPS.length; kind++) {
            instances.setDrawn(kind, runFirst[kind] ?? 0, on ? (runCount[kind] ?? 0) : 0)
        }
    }

    return {
        show(dungeon, sealed, seed) {
            view.show(buildDungeonMesh(dungeon, { sealed }))

            const props = placeProps(dungeon, seed, PROPS.length, PROP_SHARE)
            const count = Math.min(MAX_PROPS, props.count)
            const { data, slots } = instances
            for (let i = 0; i < count; i++) {
                const kind = props.kind[i] ?? 0
                const size = PROPS[kind]?.[1] ?? 1
                const at = i * INSTANCE_STRIDE
                data[at] = props.x[i] ?? 0
                data[at + 1] = -(models[kind]?.min[1] ?? 0) * size
                data[at + 2] = props.z[i] ?? 0
                data[at + 3] = size
                data[at + 4] = props.yawRad[i] ?? 0
                data[at + 5] = 0
                data[at + 6] = kind
                slots[i] = i
            }
            for (let kind = 0; kind < PROPS.length; kind++) {
                const first = Math.min(count, props.kindStart[kind] ?? 0)
                runFirst[kind] = first
                runCount[kind] = Math.min(count, props.kindStart[kind + 1] ?? 0) - first
            }
            instances.commitData()
            instances.commit()
            showProps(propsShown)
        },
        setProgress(value) {
            view.setProgress(value)
            // Furniture arrives once the rooms have risen.
            const wanted = value >= 0.7
            if (wanted !== propsShown) {
                showProps(wanted)
            }
        },
        dispose() {
            gfx.scene.remove(view.slab, view.object, instances.object)
            instances.dispose()
            view.dispose()
        },
    }
}
