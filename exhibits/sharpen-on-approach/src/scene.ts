import { BoxGeometry, Mesh, PlaneGeometry } from 'three'
import type { DataTexture, Object3D, Scene } from 'three'

import type { StageUniforms } from '@cutaway/gfx'

import { createBackdropMaterial, createPanelMaterial } from './scene.tsl.ts'
import type { PanelMaterial } from './scene.tsl.ts'
import { GAP_M, PANEL_BOTTOM_M, PANEL_M, panelCenterX } from './technique.ts'

export interface WallScene {
    readonly panels: readonly PanelMaterial[]
    /** Point panel `i` at a new texture, after its held levels changed. */
    setTexture: (i: number, texture: DataTexture, finest: number) => void
    dispose: () => void
}

function place(scene: Scene, object: Mesh, name: string): void {
    object.name = name
    // Culling is not this exhibit's lesson, and three's own is off in every exhibit.
    object.frustumCulled = false
    object.matrixAutoUpdate = false
    object.updateMatrix()
    scene.add(object)
}

/** Eight photographs on a dark board, standing on a dark floor. */
export function buildWall(
    scene: Scene,
    stage: StageUniforms,
    count: number,
    placeholder: DataTexture,
    texels: number,
): WallScene {
    const objects: Object3D[] = []
    const panelGeometry = new PlaneGeometry(PANEL_M, PANEL_M)
    const panels: PanelMaterial[] = []
    for (let i = 0; i < count; i++) {
        const panel = createPanelMaterial(stage, placeholder, texels)
        const mesh = new Mesh(panelGeometry, panel.material)
        mesh.position.set(panelCenterX(i), PANEL_BOTTOM_M + PANEL_M / 2, 0)
        place(scene, mesh, `sharpen-on-approach-panel-${i}`)
        panels.push(panel)
        objects.push(mesh)
    }
    const lengthM = count * (PANEL_M + GAP_M) + GAP_M
    const middleX = panelCenterX(count - 1) / 2
    const boardGeometry = new BoxGeometry(lengthM, PANEL_M + PANEL_BOTTOM_M * 2 + 0.4, 0.3)
    const boardMaterial = createBackdropMaterial(stage, 0x2a2f3a)
    const board = new Mesh(boardGeometry, boardMaterial)
    board.position.set(middleX, (PANEL_M + PANEL_BOTTOM_M * 2 + 0.4) / 2, -0.16)
    place(scene, board, 'sharpen-on-approach-board')
    const floorGeometry = new PlaneGeometry(lengthM + 120, 140)
    floorGeometry.rotateX(-Math.PI / 2)
    const floorMaterial = createBackdropMaterial(stage, 0x1a1d24)
    const floor = new Mesh(floorGeometry, floorMaterial)
    floor.position.set(middleX, 0, 50)
    place(scene, floor, 'sharpen-on-approach-floor')
    objects.push(board, floor)

    return {
        panels,
        setTexture(i, texture, finest) {
            const panel = panels[i]
            if (panel === undefined) {
                return
            }
            panel.map.value = texture
            panel.finest.value = finest
        },
        dispose() {
            for (const object of objects) {
                scene.remove(object)
            }
            panelGeometry.dispose()
            boardGeometry.dispose()
            floorGeometry.dispose()
            boardMaterial.dispose()
            floorMaterial.dispose()
            for (const panel of panels) {
                panel.material.dispose()
            }
        },
    }
}
