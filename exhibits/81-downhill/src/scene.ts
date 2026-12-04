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
import type { KitSwatch } from '@cutaway/core'
import type { ExhibitGfx } from '@cutaway/kit'

import { createArrowMaterial, createRibbonMaterial, createTerrainMaterial, createWaterMaterial } from './scene.tsl.ts'
import { CELLS, NONE, SIDE, pathFrom } from './technique.ts'
import type { Drainage } from './technique.ts'

const HALF_M = (SIDE - 1) / 2
/** The diorama's radius, as E51's: the square of terrain fades to the dark stage before its corners. */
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

function bandOf(heightM: number, seaLevelM: number, normalY: number): readonly [KitSwatch, number] {
    if (heightM < seaLevelM - 0.3) {
        return ['sand', 0.95]
    }
    if (heightM < seaLevelM + 0.4) {
        return ['sand', 0.15]
    }
    if (normalY < 0.72) {
        return ['rock', 0.5]
    }
    if (heightM > seaLevelM + 9) {
        return ['white', 0.2]
    }
    return heightM > seaLevelM + 4.5 ? ['forest', 0.3] : ['grass', 0.35]
}

/** Where a ribbon lies at a cell: on the ground, a lake or the sea, whichever is highest. */
function surfaceY(drainage: Drainage, seaLevelM: number, cell: number): number {
    return Math.max(drainage.filled[cell] ?? 0, seaLevelM) + RIBBON_LIFT_M
}

/** A flat strip of quads, six vertices a segment, each vertex with the `flow` number its pulse rides on. */
class Ribbon {
    readonly mesh: Mesh
    readonly #position: BufferAttribute
    readonly #flow: BufferAttribute
    #segments = 0

    constructor(name: string, capacity: number, material: Mesh['material']) {
        this.#position = new BufferAttribute(new Float32Array(capacity * 18), 3)
        this.#flow = new BufferAttribute(new Float32Array(capacity * 6), 1)
        this.#position.setUsage(DynamicDrawUsage)
        this.#flow.setUsage(DynamicDrawUsage)
        const geometry = new BufferGeometry()
        geometry.setAttribute('position', this.#position)
        geometry.setAttribute('flow', this.#flow)
        geometry.setDrawRange(0, 0)
        this.mesh = new Mesh(geometry, material)
        this.mesh.name = name
        this.mesh.frustumCulled = false
        this.mesh.matrixAutoUpdate = false
    }

    clear(): void {
        this.#segments = 0
    }

    /** One segment from a to b, `widthM` wide, lying flat. `flowA` and `flowB` are the steps left at each end. */
    add(
        ax: number,
        ay: number,
        az: number,
        bx: number,
        by: number,
        bz: number,
        widthM: number,
        flowA: number,
        flowB: number,
    ): void {
        if ((this.#segments + 1) * 6 > this.#flow.count) {
            return
        }
        const length = Math.hypot(bx - ax, bz - az) || 1
        const px = (-(bz - az) / length) * widthM * 0.5
        const pz = ((bx - ax) / length) * widthM * 0.5
        // Each end reaches half a width past its cell, so that a bend has no notch in it.
        const ex = ((bx - ax) / length) * widthM * 0.5
        const ez = ((bz - az) / length) * widthM * 0.5
        const p = this.#position.array
        const f = this.#flow.array
        let v = this.#segments * 6
        const put = (x: number, y: number, z: number, flow: number): void => {
            p[v * 3] = x
            p[v * 3 + 1] = y
            p[v * 3 + 2] = z
            f[v] = flow
            v += 1
        }
        put(ax - px - ex, ay, az - pz - ez, flowA)
        put(ax + px - ex, ay, az + pz - ez, flowA)
        put(bx - px + ex, by, bz - pz + ez, flowB)
        put(bx - px + ex, by, bz - pz + ez, flowB)
        put(ax + px - ex, ay, az + pz - ez, flowA)
        put(bx + px + ex, by, bz + pz + ez, flowB)
        this.#segments += 1
    }

    commit(): void {
        this.#position.needsUpdate = true
        this.#flow.needsUpdate = true
        this.mesh.geometry.setDrawRange(0, this.#segments * 6)
    }

    dispose(): void {
        this.mesh.geometry.dispose()
    }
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

    // ----- Terrain: E51's, two flat-shaded triangles a grid square -----
    const squares = (SIDE - 1) * (SIDE - 1)
    const position = new BufferAttribute(new Float32Array(squares * 18), 3)
    const normal = new BufferAttribute(new Float32Array(squares * 18), 3)
    const uv = new BufferAttribute(new Float32Array(squares * 12), 2)
    for (const attribute of [position, normal, uv]) {
        attribute.setUsage(DynamicDrawUsage)
    }
    const terrainGeometry = new BufferGeometry()
    terrainGeometry.setAttribute('position', position)
    terrainGeometry.setAttribute('normal', normal)
    terrainGeometry.setAttribute('uv', uv)
    const terrainMaterial = createTerrainMaterial(gfx.stage, gfx.artKit.texture, marks, HALF_M)
    const terrain = new Mesh(terrainGeometry, terrainMaterial)
    terrain.name = 'e81-terrain'
    terrain.frustumCulled = false
    terrain.matrixAutoUpdate = false

    /** Corner offsets of a square's two triangles, wound to face up. */
    const CORNERS = [0, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1, 1]
    const writeTriangle = (heights: Float32Array, seaLevelM: number, i: number, j: number, tri: number): void => {
        const p = position.array
        const n = normal.array
        const t = uv.array
        if (!(t instanceof Float32Array)) {
            return
        }
        const first = ((j * (SIDE - 1) + i) * 2 + tri) * 3
        let sumY = 0
        for (let c = 0; c < 3; c++) {
            const ci = i + (CORNERS[tri * 6 + c * 2] ?? 0)
            const cj = j + (CORNERS[tri * 6 + c * 2 + 1] ?? 0)
            const y = heights[cj * SIDE + ci] ?? 0
            p[(first + c) * 3] = ci - HALF_M
            p[(first + c) * 3 + 1] = y
            p[(first + c) * 3 + 2] = cj - HALF_M
            sumY += y
        }
        // The face normal: the cross product of two edges.
        const a = first * 3
        const ux = (p[a + 3] ?? 0) - (p[a] ?? 0)
        const uy = (p[a + 4] ?? 0) - (p[a + 1] ?? 0)
        const uz = (p[a + 5] ?? 0) - (p[a + 2] ?? 0)
        const wx = (p[a + 6] ?? 0) - (p[a] ?? 0)
        const wy = (p[a + 7] ?? 0) - (p[a + 1] ?? 0)
        const wz = (p[a + 8] ?? 0) - (p[a + 2] ?? 0)
        const nx = uy * wz - uz * wy
        const ny = uz * wx - ux * wz
        const nz = ux * wy - uy * wx
        const length = Math.hypot(nx, ny, nz) || 1
        const [swatch, shade] = bandOf(sumY / 3, seaLevelM, ny / length)
        for (let c = 0; c < 3; c++) {
            n[(first + c) * 3] = nx / length
            n[(first + c) * 3 + 1] = ny / length
            n[(first + c) * 3 + 2] = nz / length
            writeKitSwatchUv(t, (first + c) * 2, swatch, shade)
        }
    }
    const writeTerrain = (heights: Float32Array, seaLevelM: number): void => {
        for (let j = 0; j < SIDE - 1; j++) {
            for (let i = 0; i < SIDE - 1; i++) {
                writeTriangle(heights, seaLevelM, i, j, 0)
                writeTriangle(heights, seaLevelM, i, j, 1)
            }
        }
        position.needsUpdate = true
        normal.needsUpdate = true
        uv.needsUpdate = true
    }

    // ----- Sea and lakes -----
    const waterUv = new Float32Array(2)
    writeKitSwatchUv(waterUv, 0, 'water', 0.3)
    const [waterU = 0, waterV = 0] = waterUv
    const seaGeometry = new PlaneGeometry(ISLAND_RADIUS_M * 2.2, ISLAND_RADIUS_M * 2.2)
    seaGeometry.rotateX(-Math.PI / 2)
    const seaMaterial = createWaterMaterial(gfx.stage, gfx.artKit.texture, waterU, waterV, 0.82)
    const sea = new Mesh(seaGeometry, seaMaterial)
    sea.name = 'e81-sea'
    sea.frustumCulled = false
    sea.renderOrder = 2

    const lakePosition = new BufferAttribute(new Float32Array(MAX_LAKE * 18), 3)
    lakePosition.setUsage(DynamicDrawUsage)
    const lakeGeometry = new BufferGeometry()
    lakeGeometry.setAttribute('position', lakePosition)
    const lakeMaterial = createWaterMaterial(gfx.stage, gfx.artKit.texture, waterU, waterV, 1)
    const lakes = new Mesh(lakeGeometry, lakeMaterial)
    lakes.name = 'e81-lakes'
    lakes.frustumCulled = false
    lakes.matrixAutoUpdate = false

    /**
     * A lake is a hollow filled to its brim: every grid square with a raised corner gets a level quad at the
     * brim, and the ground that stands higher cuts its shore.
     */
    const writeLakes = (heights: Float32Array, drainage: Drainage): void => {
        const p = lakePosition.array
        let v = 0
        for (let j = 0; j < SIDE - 1 && v < MAX_LAKE * 6; j++) {
            for (let i = 0; i < SIDE - 1 && v < MAX_LAKE * 6; i++) {
                let level = -Infinity
                for (let corner = 0; corner < 4; corner++) {
                    const cell = (j + (corner >> 1)) * SIDE + i + (corner & 1)
                    const filled = drainage.filled[cell] ?? 0
                    level = filled > (heights[cell] ?? 0) ? Math.max(level, filled) : level
                }
                if (level === -Infinity) {
                    continue
                }
                for (let c = 0; c < 6; c++) {
                    p[v * 3] = i + (CORNERS[c * 2] ?? 0) - HALF_M
                    p[v * 3 + 1] = level + 0.03
                    p[v * 3 + 2] = j + (CORNERS[c * 2 + 1] ?? 0) - HALF_M
                    v += 1
                }
            }
        }
        lakePosition.needsUpdate = true
        lakeGeometry.setDrawRange(0, v)
    }

    // ----- Rivers, and the tapped drop's path -----
    const riverMaterial = createRibbonMaterial(gfx.stage, RIVER_HEX, false)
    const pathMaterial = createRibbonMaterial(gfx.stage, PATH_HEX, false)
    const treeMaterial = createRibbonMaterial(gfx.stage, PALETTE.ink.hex, true)
    // The Lens's picture: every cell's line to its receiver, as wide as the count it carries.
    const tree = new Ribbon('e81-drainage-tree', CELLS, treeMaterial)
    tree.mesh.renderOrder = 3
    const rivers = new Ribbon('e81-rivers', MAX_RIVER, riverMaterial)
    const drop = new Ribbon('e81-drop-path', MAX_PATH, pathMaterial)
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
    arrows.name = 'e81-arrows'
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

    gfx.scene.add(terrain, sea, lakes, rivers.mesh, drop.mesh, tree.mesh, arrows)
    gfx.stage.islandRadiusM.value = ISLAND_RADIUS_M

    return {
        rebuild(heights, drainage, seaLevelM, riverAt) {
            writeTerrain(heights, seaLevelM)
            writeLakes(heights, drainage)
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
            const [ox = 0, oy = 0, oz = 0, dx = 0, dy = 0, dz = 0] = sight
            // Walk along the line of sight, half a meter at a time, until it is under the ground.
            for (let t = 0; t < 900; t += 0.5) {
                const x = Math.round(ox + dx * t + HALF_M)
                const z = Math.round(oz + dz * t + HALF_M)
                const y = oy + dy * t
                if (y < seaLevelM) {
                    return NONE
                }
                if (x >= 0 && z >= 0 && x < SIDE && z < SIDE && y <= (heights[z * SIDE + x] ?? 0)) {
                    return z * SIDE + x
                }
            }
            return NONE
        },

        setLens(on, arrowsToo) {
            tree.mesh.visible = on
            arrows.visible = on && arrowsToo
        },

        dispose() {
            gfx.scene.remove(terrain, sea, lakes, rivers.mesh, drop.mesh, tree.mesh, arrows)
            terrainGeometry.dispose()
            terrainMaterial.dispose()
            seaGeometry.dispose()
            seaMaterial.dispose()
            lakeGeometry.dispose()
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
