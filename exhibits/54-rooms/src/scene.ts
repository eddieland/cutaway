import { BufferAttribute, BufferGeometry, Mesh, PlaneGeometry } from 'three'

import { INSTANCE_STRIDE, InstanceSet } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import { TILE_M, buildDungeonMesh, placeProps } from './mesh.ts'
import { createDungeonMaterial, createSlabMaterial } from './scene.tsl.ts'
import type { Dungeon } from './technique.ts'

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
    /** Replace the dungeon on show. */
    show: (dungeon: Dungeon, seed: number) => void
    /** 0..1: how far the dungeon has assembled. */
    setProgress: (progress: number) => void
    dispose: () => void
}

/** The slab, the dungeon's one mesh, and the props in its rooms. */
export function buildRoomsScene(gfx: ExhibitGfx, widthTiles: number, heightTiles: number): RoomsScene {
    const { material, progress } = createDungeonMaterial(gfx.stage, gfx.artKit.texture)
    let geometry = new BufferGeometry()
    const mesh = new Mesh(geometry, material)
    mesh.name = 'e54-dungeon'
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false

    const slabGeometry = new PlaneGeometry(widthTiles * TILE_M, heightTiles * TILE_M)
    slabGeometry.rotateX(-Math.PI / 2)
    const slabMaterial = createSlabMaterial(gfx.stage)
    const slab = new Mesh(slabGeometry, slabMaterial)
    slab.name = 'e54-slab'
    slab.frustumCulled = false
    slab.position.y = -0.02
    slab.updateMatrix()
    slab.matrixAutoUpdate = false
    slab.renderOrder = -1

    const models = PROPS.map(([name]) => gfx.artKit.model(name))
    const instances = new InstanceSet({
        kit: gfx.artKit,
        stage: gfx.stage,
        runs: models.map((model) => ({ model, start: 0, count: 0 })),
        data: new Float32Array(MAX_PROPS * INSTANCE_STRIDE),
    })
    instances.object.name = 'e54-props'
    const runFirst = new Uint32Array(PROPS.length)
    const runCount = new Uint32Array(PROPS.length)
    let propsShown = false

    gfx.scene.add(slab, mesh, instances.object)

    const showProps = (on: boolean): void => {
        propsShown = on
        for (let kind = 0; kind < PROPS.length; kind++) {
            instances.setDrawn(kind, runFirst[kind] ?? 0, on ? (runCount[kind] ?? 0) : 0)
        }
    }

    return {
        show(dungeon, seed) {
            const built = buildDungeonMesh(dungeon)
            geometry.dispose()
            geometry = new BufferGeometry()
            geometry.setAttribute('position', new BufferAttribute(built.positions, 3))
            geometry.setAttribute('normal', new BufferAttribute(built.normals, 3))
            geometry.setAttribute('uv', new BufferAttribute(built.uvs, 2))
            geometry.setAttribute('aux', new BufferAttribute(built.aux, 2))
            geometry.setIndex(new BufferAttribute(built.indices, 1))
            mesh.geometry = geometry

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
            progress.value = value
            // Furniture arrives once the rooms have risen.
            const wanted = value >= 0.7
            if (wanted !== propsShown) {
                showProps(wanted)
            }
        },
        dispose() {
            gfx.scene.remove(slab, mesh, instances.object)
            instances.dispose()
            geometry.dispose()
            material.dispose()
            slabGeometry.dispose()
            slabMaterial.dispose()
        },
    }
}
