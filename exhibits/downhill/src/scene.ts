import {
    BufferAttribute,
    BufferGeometry,
    DataTexture,
    DynamicDrawUsage,
    LineSegments,
    Mesh,
    NearestFilter,
    PlaneGeometry,
    RGBAFormat,
} from 'three'

import { PALETTE, writeKitSwatchUv } from '@cutaway/core'
import { HeightTerrain, LakeSurface, Ribbon, createRibbonMaterial, createWaterMaterial } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import { createArrowMaterial, createTerrainMaterial } from './scene.tsl.ts'
import { CELLS, NONE, SIDE, pathFrom } from './technique.ts'
import type { Drainage } from './technique.ts'

const HALF_M = (SIDE - 1) / 2
/** The diorama's radius, as E6.2's: the square of terrain fades to the dark stage before its corners. */
export const ISLAND_RADIUS_M = 66
/** Room for river segments, lake squares and one drop's path. More than any island on the slider needs. */
const MAX_RIVER = 8192
const MAX_LAKE = 8192
const MAX_PATH = 1024
const RIVER_HEX = 0x2f8bff
const PATH_HEX = 0xffffff
/** How far over the ground a ribbon and an arrow float. */
const RIBBON_LIFT_M = 0.22
const TREE_LIFT_M = 0.14
const ARROW_LIFT_M = 0.3

export const cellX = (cell: number): number => (cell % SIDE) - HALF_M
export const cellZ = (cell: number): number => Math.floor(cell / SIDE) - HALF_M

/** Where a ribbon lies at a cell: on the ground, a lake or the sea, whichever is highest. */
function surfaceY(drainage: Drainage, seaLevelM: number, cell: number): number {
    return Math.max(drainage.filled[cell] ?? 0, seaLevelM) + RIBBON_LIFT_M
}

export interface IslandScene {
    /** Draw an island and everything worked out about it. Rivers are cells that carry `riverAt` or more. */
    rebuild: (heights: Float32Array, drainage: Drainage, seaLevelM: number, riverAt: number) => void
    /** Show one drop: its path, and its catchment lit. -1 clears it. Returns the path's length in meters. */
    setDrop: (drainage: Drainage, seaLevelM: number, cell: number) => number
    /** The land cell under a line of sight (origin and direction, six numbers), or -1. */
    pick: (heights: Float32Array, seaLevelM: number, sight: Float32Array) => number
    /** What the Lens adds: the drainage tree, and from close enough to tell them apart, the arrows. */
    setLens: (on: boolean, arrowsToo: boolean) => void
    dispose: () => void
}

export function buildIslandScene(gfx: ExhibitGfx): IslandScene {
    // ----- Marks: one texel a cell, read by the ground's material -----
    const markBytes = new Uint8Array(CELLS * 4)
    const marks = new DataTexture(markBytes, SIDE, SIDE, RGBAFormat)
    marks.minFilter = NearestFilter
    marks.magFilter = NearestFilter
    marks.needsUpdate = true

    // ----- Terrain: E6.2's, two flat-shaded triangles a grid square -----
    const terrainMaterial = createTerrainMaterial(gfx.stage, gfx.artKit.texture, marks, HALF_M)
    const terrain = new HeightTerrain('downhill-terrain', SIDE, terrainMaterial)

    // ----- Sea and lakes -----
    const waterUv = new Float32Array(2)
    writeKitSwatchUv(waterUv, 0, 'water', 0.3)
    const [waterU = 0, waterV = 0] = waterUv
    const seaGeometry = new PlaneGeometry(ISLAND_RADIUS_M * 2.2, ISLAND_RADIUS_M * 2.2)
    seaGeometry.rotateX(-Math.PI / 2)
    const seaMaterial = createWaterMaterial(gfx.stage, gfx.artKit.texture, waterU, waterV, 0.82)
    const sea = new Mesh(seaGeometry, seaMaterial)
    sea.name = 'downhill-sea'
    sea.frustumCulled = false
    sea.renderOrder = 2

    const lakeMaterial = createWaterMaterial(gfx.stage, gfx.artKit.texture, waterU, waterV, 1)
    const lakes = new LakeSurface('downhill-lakes', MAX_LAKE, lakeMaterial)

    // ----- Rivers, and the tapped drop's path -----
    const riverMaterial = createRibbonMaterial(gfx.stage, RIVER_HEX, 0.16, false)
    const pathMaterial = createRibbonMaterial(gfx.stage, PATH_HEX, 0.16, false)
    const treeMaterial = createRibbonMaterial(gfx.stage, PALETTE.ink.hex, 0, true)
    // The Lens's picture: every cell's line to its receiver, as wide as the count it carries.
    const tree = new Ribbon('downhill-drainage-tree', CELLS, treeMaterial)
    tree.mesh.renderOrder = 3
    const rivers = new Ribbon('downhill-rivers', MAX_RIVER, riverMaterial)
    const drop = new Ribbon('downhill-drop-path', MAX_PATH, pathMaterial)
    drop.mesh.renderOrder = 1
    // Over the river it follows, not in it.
    drop.mesh.position.y = 0.12
    drop.mesh.updateMatrix()
    /** Steps of water left below each cell, for the pulse to ride on. */
    const stepsLeft = new Int32Array(CELLS)
    const path = new Int32Array(MAX_PATH)

    const addSegment = (
        to: Ribbon,
        drainage: Drainage,
        seaLevelM: number,
        from: number,
        next: number,
        widthM: number,
    ): void => {
        const ay = surfaceY(drainage, seaLevelM, from)
        const by = surfaceY(drainage, seaLevelM, next)
        const flowA = stepsLeft[from] ?? 0
        to.add(cellX(from), ay, cellZ(from), cellX(next), by, cellZ(next), widthM, flowA, flowA - 1)
    }

    const writeTree = (drainage: Drainage, seaLevelM: number): void => {
        tree.clear()
        const lower = TREE_LIFT_M - RIBBON_LIFT_M
        for (let cell = 0; cell < CELLS; cell++) {
            const to = drainage.receiver[cell] ?? NONE
            const count = drainage.count[cell] ?? 0
            if (to === NONE || count === 0) {
                continue
            }
            const ay = surfaceY(drainage, seaLevelM, cell) + lower
            const by = surfaceY(drainage, seaLevelM, to) + lower
            const widthM = Math.min(1.2, 0.12 + 0.1 * Math.log2(count))
            tree.add(cellX(cell), ay, cellZ(cell), cellX(to), by, cellZ(to), widthM, 0, 0)
        }
        tree.commit()
    }

    const writeRivers = (drainage: Drainage, seaLevelM: number, riverAt: number): void => {
        // Lowest cells first, so that a cell's receiver is counted before it.
        for (let n = CELLS - 1; n >= 0; n--) {
            const cell = drainage.order[n] ?? 0
            const to = drainage.receiver[cell] ?? NONE
            stepsLeft[cell] = to === NONE ? 0 : (stepsLeft[to] ?? 0) + 1
        }
        rivers.clear()
        for (let cell = 0; cell < CELLS; cell++) {
            const to = drainage.receiver[cell] ?? NONE
            const count = drainage.count[cell] ?? 0
            if (to !== NONE && count >= riverAt) {
                // A river four times the size is one step wider.
                const widthM = Math.min(2, 0.7 + 0.25 * Math.log2(count / riverAt))
                addSegment(rivers, drainage, seaLevelM, cell, to, widthM)
            }
        }
        rivers.commit()
    }

    // ----- The Lens: one arrow a cell, pointing at its receiver -----
    const arrowPosition = new BufferAttribute(new Float32Array(CELLS * 18), 3)
    arrowPosition.setUsage(DynamicDrawUsage)
    const arrowGeometry = new BufferGeometry()
    arrowGeometry.setAttribute('position', arrowPosition)
    const arrowMaterial = createArrowMaterial(gfx.stage)
    const arrows = new LineSegments(arrowGeometry, arrowMaterial)
    arrows.name = 'downhill-arrows'
    arrows.frustumCulled = false
    arrows.matrixAutoUpdate = false
    arrows.renderOrder = 3

    const writeArrows = (drainage: Drainage, seaLevelM: number): void => {
        const p = arrowPosition.array
        let v = 0
        const put = (x: number, y: number, z: number): void => {
            p[v * 3] = x
            p[v * 3 + 1] = y
            p[v * 3 + 2] = z
            v += 1
        }
        for (let cell = 0; cell < CELLS; cell++) {
            const to = drainage.receiver[cell] ?? NONE
            if (to === NONE) {
                continue
            }
            const ax = cellX(cell)
            const az = cellZ(cell)
            const ay = Math.max(drainage.filled[cell] ?? 0, seaLevelM) + ARROW_LIFT_M
            const vx = cellX(to) - ax
            const vz = cellZ(to) - az
            const vy = Math.max(drainage.filled[to] ?? 0, seaLevelM) + ARROW_LIFT_M - ay
            // The shaft, then the two strokes of the head.
            const tipX = ax + vx * 0.8
            const tipY = ay + vy * 0.8
            const tipZ = az + vz * 0.8
            put(ax + vx * 0.1, ay + vy * 0.1, az + vz * 0.1)
            put(tipX, tipY, tipZ)
            put(tipX, tipY, tipZ)
            put(tipX - vx * 0.3 - vz * 0.18, tipY, tipZ - vz * 0.3 + vx * 0.18)
            put(tipX, tipY, tipZ)
            put(tipX - vx * 0.3 + vz * 0.18, tipY, tipZ - vz * 0.3 - vx * 0.18)
        }
        arrowPosition.needsUpdate = true
        arrowGeometry.setDrawRange(0, v)
    }

    const writeStranded = (heights: Float32Array, drainage: Drainage, seaLevelM: number): void => {
        for (let cell = 0; cell < CELLS; cell++) {
            const stranded = (heights[cell] ?? 0) >= seaLevelM && drainage.reaches[cell] === 0
            markBytes[cell * 4] = stranded ? 255 : 0
        }
        marks.needsUpdate = true
    }

    gfx.scene.add(terrain.mesh, sea, lakes.mesh, rivers.mesh, drop.mesh, tree.mesh, arrows)
    gfx.stage.islandRadiusM.value = ISLAND_RADIUS_M

    return {
        rebuild(heights, drainage, seaLevelM, riverAt) {
            terrain.write(heights, seaLevelM)
            lakes.write(heights, drainage.filled, SIDE)
            writeRivers(drainage, seaLevelM, riverAt)
            writeArrows(drainage, seaLevelM)
            writeTree(drainage, seaLevelM)
            writeStranded(heights, drainage, seaLevelM)
            sea.position.y = seaLevelM
        },

        setDrop(drainage, seaLevelM, cell) {
            drop.clear()
            for (let at = 0; at < CELLS; at++) {
                markBytes[at * 4 + 1] = 0
            }
            let lengthM = 0
            if (cell !== NONE) {
                const length = pathFrom(drainage, cell, path)
                for (let n = 0; n + 1 < length; n++) {
                    const from = path[n] ?? 0
                    const next = path[n + 1] ?? 0
                    addSegment(drop, drainage, seaLevelM, from, next, 0.9)
                    lengthM += Math.hypot(cellX(next) - cellX(from), cellZ(next) - cellZ(from))
                }
                // Everything upstream: one walk through the cells lowest first, each asking its receiver.
                markBytes[cell * 4 + 1] = 255
                for (let n = CELLS - 1; n >= 0; n--) {
                    const at = drainage.order[n] ?? 0
                    const to = drainage.receiver[at] ?? NONE
                    if (to !== NONE && markBytes[to * 4 + 1] === 255) {
                        markBytes[at * 4 + 1] = 255
                    }
                }
            }
            drop.commit()
            marks.needsUpdate = true
            return lengthM
        },

        pick(heights, seaLevelM, sight) {
            return terrain.pick(heights, seaLevelM, sight)
        },

        setLens(on, arrowsToo) {
            tree.mesh.visible = on
            arrows.visible = on && arrowsToo
        },

        dispose() {
            gfx.scene.remove(terrain.mesh, sea, lakes.mesh, rivers.mesh, drop.mesh, tree.mesh, arrows)
            terrain.dispose()
            terrainMaterial.dispose()
            seaGeometry.dispose()
            seaMaterial.dispose()
            lakes.dispose()
            lakeMaterial.dispose()
            rivers.dispose()
            drop.dispose()
            riverMaterial.dispose()
            pathMaterial.dispose()
            tree.dispose()
            treeMaterial.dispose()
            arrowGeometry.dispose()
            arrowMaterial.dispose()
            marks.dispose()
            gfx.stage.islandRadiusM.value = 1e6
        },
    }
}
