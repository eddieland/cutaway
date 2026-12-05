import { BoxGeometry, ConeGeometry, Mesh, OctahedronGeometry, TetrahedronGeometry } from 'three'
import type { BufferGeometry } from 'three'

import { WALL_HEIGHT_M, buildDungeonMesh, tileToWorldX, tileToWorldZ } from '@cutaway/core'
import type { Dungeon } from '@cutaway/core'
import { DungeonView } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import { doorTile, roomTile } from './explorer.ts'
import type { Explorer } from './explorer.ts'
import { createMarkerMaterial } from './scene.tsl.ts'
import { MAX_LOCKS } from './technique.ts'
import type { Level } from './technique.ts'

/**
 * Each key and its door share a color and a shape, so that the pair can be told by either: a diamond, a cube, a
 * pyramid. These are names for three pairs, not states; no color here means what the gallery's palette means.
 */
export const PAIR_HEX = [0xffd54a, 0x3de0e0, 0xff4dd2] as const
export const PAIR_NAME = ['diamond', 'cube', 'pyramid'] as const
const EXPLORER_HEX = 0xffffff

export const tileX = (dungeon: Dungeon, tile: number): number => tileToWorldX(dungeon, (tile % dungeon.width) + 0.5)
export const tileZ = (dungeon: Dungeon, tile: number): number =>
    tileToWorldZ(dungeon, Math.floor(tile / dungeon.width) + 0.5)

export interface LevelScene {
    /** Replace the dungeon on show. `sealed` has a 1 for every room the player can never stand in. */
    show: (dungeon: Dungeon, level: Level, sealed: Uint8Array) => void
    /** Put the explorer, the keys and the doors where the walk has them. */
    place: (dungeon: Dungeon, level: Level, explorer: Explorer, timeS: number) => void
    dispose: () => void
}

function marker(name: string, geometry: BufferGeometry, material: Mesh['material']): Mesh {
    const mesh = new Mesh(geometry, material)
    mesh.name = name
    mesh.frustumCulled = false
    return mesh
}

export function buildLevelScene(gfx: ExhibitGfx, widthTiles: number, heightTiles: number): LevelScene {
    const view = new DungeonView(gfx.stage, gfx.artKit.texture, widthTiles, heightTiles)
    view.object.name = 'keys-before-locks-dungeon'
    view.slab.name = 'keys-before-locks-slab'
    view.setProgress(1)

    const shapes = [new OctahedronGeometry(0.75), new BoxGeometry(1, 1, 1), new TetrahedronGeometry(0.95)]
    const doorGeometry = new BoxGeometry(1, WALL_HEIGHT_M * 1.5, 1)
    const materials = PAIR_HEX.map((hex) => createMarkerMaterial(gfx.stage, hex, 0.35))
    const keys: Mesh[] = []
    const doors: Mesh[] = []
    const signs: Mesh[] = []
    for (let k = 0; k < MAX_LOCKS; k++) {
        const shape = shapes[k] ?? doorGeometry
        const material = materials[k] ?? []
        keys.push(marker(`keys-before-locks-key-${PAIR_NAME[k] ?? k}`, shape, material))
        doors.push(marker(`keys-before-locks-door-${PAIR_NAME[k] ?? k}`, doorGeometry, material))
        // The door wears its key's shape above it.
        signs.push(marker(`keys-before-locks-door-sign-${PAIR_NAME[k] ?? k}`, shape, material))
    }
    const explorerGeometry = new ConeGeometry(0.55, 1.9, 12)
    const explorerMaterial = createMarkerMaterial(gfx.stage, EXPLORER_HEX, 0.2)
    const pawn = marker('keys-before-locks-explorer', explorerGeometry, explorerMaterial)

    gfx.scene.add(view.slab, view.object, pawn, ...keys, ...doors, ...signs)

    return {
        show(dungeon, _level, sealed) {
            view.show(buildDungeonMesh(dungeon, { sealed }))
        },

        place(dungeon, level, explorer, timeS) {
            const px = tileToWorldX(dungeon, explorer.x + 0.5)
            const pz = tileToWorldZ(dungeon, explorer.z + 0.5)
            pawn.position.set(px, 0.95, pz)
            let carried = 0
            for (let k = 0; k < MAX_LOCKS; k++) {
                const key = keys[k]
                const door = doors[k]
                const sign = signs[k]
                if (key === undefined || door === undefined || sign === undefined) {
                    continue
                }
                const placed = k < level.lockCount
                const held = (explorer.held & (1 << k)) !== 0
                const opened = (explorer.opened & (1 << k)) !== 0
                // A key lies in its room, then rides over the explorer's head, then is spent in its door.
                key.visible = placed && !opened
                if (held) {
                    key.position.set(px, 2.6 + carried * 1.3, pz)
                    key.scale.setScalar(0.6)
                    carried += 1
                } else if (placed) {
                    const tile = roomTile(dungeon, level.keyRoom[k] ?? 0, k)
                    key.position.set(tileX(dungeon, tile), 1.3 + 0.2 * Math.sin(timeS * 2.2 + k), tileZ(dungeon, tile))
                    key.scale.setScalar(1)
                }
                key.rotation.y = timeS * 1.1 + k
                door.visible = placed && !opened
                sign.visible = door.visible
                if (placed) {
                    const tile = doorTile(dungeon, level.lockCorridor[k] ?? 0)
                    door.position.set(tileX(dungeon, tile), WALL_HEIGHT_M * 0.75, tileZ(dungeon, tile))
                    sign.position.set(tileX(dungeon, tile), WALL_HEIGHT_M * 1.5 + 1.1, tileZ(dungeon, tile))
                    sign.scale.setScalar(0.8)
                }
            }
        },

        dispose() {
            gfx.scene.remove(view.slab, view.object, pawn, ...keys, ...doors, ...signs)
            view.dispose()
            for (const shape of shapes) {
                shape.dispose()
            }
            doorGeometry.dispose()
            explorerGeometry.dispose()
            explorerMaterial.dispose()
            for (const material of materials) {
                material.dispose()
            }
        },
    }
}
