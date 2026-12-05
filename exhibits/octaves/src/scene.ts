import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, PlaneGeometry } from 'three'

import { hashCell, hashToFloat, nextHash, writeKitSwatchUv } from '@cutaway/core'
import type { KitSwatch } from '@cutaway/core'
import { INSTANCE_STRIDE, InstanceSet } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import { createSeaMaterial, createSheetMaterial, createTerrainMaterial } from './scene.tsl.ts'
import {
    BUILDING,
    MAX_OCTAVES,
    NOTHING,
    fillOctave,
    meanSlope,
    octaveAmplitudeM,
    slopeAt,
    sumOctaves,
    whatFits,
} from './technique.ts'

/** Grid points along one side of the terrain, and the distance between them. */
export const SIDE = 129
export const SPACING_M = 1
const HALF_M = ((SIDE - 1) * SPACING_M) / 2
/** The diorama's radius: the square of terrain fades to the dark stage before its corners. */
export const ISLAND_RADIUS_M = 66
/** A sheet uses every grid point: the finest octave's hills are only two points wide. */
const SHEET_STEP = 1
const SHEET_SIDE = (SIDE - 1) / SHEET_STEP + 1
/** Where the stack of sheets hangs when fully lifted: the first sheet's height, and the gap between sheets. */
export const SHEET_BASE_M = 32
export const SHEET_GAP_M = 27
/** The town is laid out on a coarser grid: one lot every two meters. */
const LOT_STEP = 2
const LOTS = (SIDE - 1) / LOT_STEP
/** Share of the lots that hold anything at all. */
const LOT_DENSITY = 0.42

const TOWN: readonly (readonly [name: string, size: number])[] = [
    ['building_A_withoutBase', 0.8],
    ['building_B_withoutBase', 0.7],
    ['building_C_withoutBase', 0.8],
    ['building_D_withoutBase', 0.7],
    ['bush', 2.4],
]
const BUSH_KIND = 4

export interface TerrainSettings {
    readonly seed: number
    readonly octaves: number
    readonly roughness: number
    readonly smooth: boolean
    readonly seaLevelM: number
}

export interface TerrainStats {
    /** Noise values computed: grid points times octaves. */
    samples: number
    meanSlope: number
    /** Share of the grid above the sea, 0..100. */
    landPct: number
    placed: number
}

export interface TerrainScene {
    readonly stats: TerrainStats
    /** Recompute every layer, their sum, the mesh and the town. */
    rebuild: (settings: TerrainSettings) => void
    /** 0 is the terrain as one piece; 1 is every octave lifted into the stack. */
    setLift: (lift: number, octaves: number) => void
    dispose: () => void
}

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

/** The terrain, its octaves as sheets, the sea, and the town that reads the field. */
export function buildTerrainScene(gfx: ExhibitGfx): TerrainScene {
    const layers = Array.from({ length: MAX_OCTAVES }, () => new Float32Array(SIDE * SIDE))
    const heights = new Float32Array(SIDE * SIDE)
    const stats: TerrainStats = { samples: 0, meanSlope: 0, landPct: 0, placed: 0 }

    // ----- Terrain: two triangles per grid square, each flat-shaded and colored by height and slope -----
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
    const terrainMaterial = createTerrainMaterial(gfx.stage, gfx.artKit.texture)
    const terrain = new Mesh(terrainGeometry, terrainMaterial)
    terrain.name = 'octaves-terrain'
    terrain.frustumCulled = false
    terrain.matrixAutoUpdate = false

    /** Corner offsets of a square's two triangles, wound to face up. */
    const CORNERS = [0, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1, 1]
    const writeTerrain = (seaLevelM: number): void => {
        const p = position.array
        const n = normal.array
        const t = uv.array
        if (!(t instanceof Float32Array)) {
            return
        }
        let v = 0
        for (let j = 0; j < SIDE - 1; j++) {
            for (let i = 0; i < SIDE - 1; i++) {
                for (let tri = 0; tri < 2; tri++) {
                    const first = v
                    let sumY = 0
                    for (let c = 0; c < 3; c++) {
                        const ci = i + (CORNERS[tri * 6 + c * 2] ?? 0)
                        const cj = j + (CORNERS[tri * 6 + c * 2 + 1] ?? 0)
                        const y = heights[cj * SIDE + ci] ?? 0
                        p[v * 3] = ci * SPACING_M - HALF_M
                        p[v * 3 + 1] = y
                        p[v * 3 + 2] = cj * SPACING_M - HALF_M
                        sumY += y
                        v += 1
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
            }
        }
        position.needsUpdate = true
        normal.needsUpdate = true
        uv.needsUpdate = true
    }

    // ----- Sheets: one indexed grid per octave, lifted into a stack by the reveal -----
    const sheetMaterial = createSheetMaterial(gfx.stage)
    const sheetIndex: number[] = []
    for (let j = 0; j < SHEET_SIDE - 1; j++) {
        for (let i = 0; i < SHEET_SIDE - 1; i++) {
            const a = j * SHEET_SIDE + i
            sheetIndex.push(a, a + SHEET_SIDE, a + 1, a + 1, a + SHEET_SIDE, a + SHEET_SIDE + 1)
        }
    }
    const sheets = layers.map((_layer, octave) => {
        const geometry = new BufferGeometry()
        const points = new Float32Array(SHEET_SIDE * SHEET_SIDE * 3)
        for (let j = 0; j < SHEET_SIDE; j++) {
            for (let i = 0; i < SHEET_SIDE; i++) {
                points[(j * SHEET_SIDE + i) * 3] = i * SHEET_STEP * SPACING_M - HALF_M
                points[(j * SHEET_SIDE + i) * 3 + 2] = j * SHEET_STEP * SPACING_M - HALF_M
            }
        }
        const attribute = new BufferAttribute(points, 3)
        attribute.setUsage(DynamicDrawUsage)
        geometry.setAttribute('position', attribute)
        geometry.setIndex(sheetIndex)
        const mesh = new Mesh(geometry, sheetMaterial)
        mesh.name = `octaves-octave-${octave + 1}`
        mesh.frustumCulled = false
        mesh.visible = false
        return mesh
    })
    const writeSheets = (roughness: number): void => {
        sheets.forEach((mesh, octave) => {
            const attribute = mesh.geometry.getAttribute('position')
            const layer = layers[octave]
            if (layer === undefined) {
                return
            }
            for (let j = 0; j < SHEET_SIDE; j++) {
                for (let i = 0; i < SHEET_SIDE; i++) {
                    attribute.setY(j * SHEET_SIDE + i, layer[j * SHEET_STEP * SIDE + i * SHEET_STEP] ?? 0)
                }
            }
            attribute.needsUpdate = true
            mesh.geometry.computeVertexNormals()
            // Four contour lines from a sheet's lowest point to its highest, however weak the octave.
            mesh.userData['intervalM'] = octaveAmplitudeM(octave, roughness) / 2
        })
    }

    // ----- Sea -----
    const seaUv = new Float32Array(2)
    writeKitSwatchUv(seaUv, 0, 'water', 0.3)
    const seaGeometry = new PlaneGeometry(ISLAND_RADIUS_M * 2.2, ISLAND_RADIUS_M * 2.2)
    seaGeometry.rotateX(-Math.PI / 2)
    const seaMaterial = createSeaMaterial(gfx.stage, gfx.artKit.texture, seaUv[0] ?? 0, seaUv[1] ?? 0)
    const sea = new Mesh(seaGeometry, seaMaterial)
    sea.name = 'octaves-sea'
    sea.frustumCulled = false
    sea.renderOrder = 2

    // ----- The town: kit pieces wherever the field allows them -----
    const models = TOWN.map(([name]) => gfx.artKit.model(name))
    const instances = new InstanceSet({
        kit: gfx.artKit,
        stage: gfx.stage,
        runs: models.map((model) => ({ model, start: 0, count: 0 })),
        data: new Float32Array(LOTS * LOTS * INSTANCE_STRIDE),
    })
    instances.object.name = 'octaves-town'
    const lotKind = new Int8Array(LOTS * LOTS)
    const start = new Uint32Array(TOWN.length + 1)
    const cursor = new Uint32Array(TOWN.length)
    const writeTown = (seed: number, seaLevelM: number): number => {
        // Pass 1: ask the field about every lot, and count each kind.
        start.fill(0)
        for (let lj = 0; lj < LOTS; lj++) {
            for (let li = 0; li < LOTS; li++) {
                const i = li * LOT_STEP + 1
                const j = lj * LOT_STEP + 1
                let kind = -1
                const hash = hashCell(seed ^ 0x70776e, li, lj)
                const onIsland = Math.hypot(i * SPACING_M - HALF_M, j * SPACING_M - HALF_M) < ISLAND_RADIUS_M * 0.84
                if (onIsland && hashToFloat(hash) < LOT_DENSITY) {
                    const slope = slopeAt(heights, SIDE, SPACING_M, i, j)
                    const fits = whatFits(heights[j * SIDE + i] ?? 0, seaLevelM, slope)
                    if (fits === BUILDING) {
                        kind = Math.floor(hashToFloat(nextHash(hash)) * BUSH_KIND)
                    } else if (fits !== NOTHING) {
                        kind = BUSH_KIND
                    }
                }
                lotKind[lj * LOTS + li] = kind
                if (kind >= 0) {
                    start[kind + 1] = (start[kind + 1] ?? 0) + 1
                }
            }
        }
        for (let kind = 0; kind < TOWN.length; kind++) {
            start[kind + 1] = (start[kind + 1] ?? 0) + (start[kind] ?? 0)
            cursor[kind] = start[kind] ?? 0
        }
        // Pass 2: write each object into its kind's run.
        const { data, slots } = instances
        let id = 0
        for (let lj = 0; lj < LOTS; lj++) {
            for (let li = 0; li < LOTS; li++) {
                const kind = lotKind[lj * LOTS + li] ?? -1
                if (kind < 0) {
                    continue
                }
                const i = li * LOT_STEP + 1
                const j = lj * LOT_STEP + 1
                const size = TOWN[kind]?.[1] ?? 1
                const at = id * INSTANCE_STRIDE
                data[at] = i * SPACING_M - HALF_M
                data[at + 1] = (heights[j * SIDE + i] ?? 0) - (models[kind]?.min[1] ?? 0) * size - 0.08
                data[at + 2] = j * SPACING_M - HALF_M
                data[at + 3] = size
                data[at + 4] = Math.floor(hashToFloat(nextHash(hashCell(seed, li, lj))) * 4) * (Math.PI / 2)
                data[at + 5] = kind === BUSH_KIND ? 0.1 : 0
                data[at + 6] = kind
                const to = cursor[kind] ?? 0
                slots[to] = id
                cursor[kind] = to + 1
                id += 1
            }
        }
        for (let kind = 0; kind < TOWN.length; kind++) {
            const first = start[kind] ?? 0
            instances.setDrawn(kind, first, (start[kind + 1] ?? first) - first)
        }
        instances.commitData()
        instances.commit()
        return id
    }

    gfx.scene.add(terrain, sea, instances.object, ...sheets)
    gfx.stage.islandRadiusM.value = ISLAND_RADIUS_M

    return {
        stats,
        rebuild(settings) {
            const { seed, octaves, roughness, smooth, seaLevelM } = settings
            layers.forEach((layer, octave) => {
                fillOctave(layer, SIDE, SPACING_M, seed, octave, roughness, smooth)
            })
            sumOctaves(layers, octaves, heights)
            writeTerrain(seaLevelM)
            writeSheets(roughness)
            sea.position.y = seaLevelM
            let land = 0
            for (const h of heights) {
                land += h > seaLevelM ? 1 : 0
            }
            stats.samples = SIDE * SIDE * octaves
            stats.meanSlope = meanSlope(heights, SIDE, SPACING_M)
            stats.landPct = (land / heights.length) * 100
            stats.placed = writeTown(seed, seaLevelM)
        },
        setLift(lift, octaves) {
            sheets.forEach((mesh, octave) => {
                mesh.visible = lift > 0.001 && octave < octaves
                mesh.position.y = lift * (SHEET_BASE_M + octave * SHEET_GAP_M)
            })
        },
        dispose() {
            gfx.scene.remove(terrain, sea, instances.object, ...sheets)
            instances.dispose()
            terrainGeometry.dispose()
            terrainMaterial.dispose()
            seaGeometry.dispose()
            seaMaterial.dispose()
            for (const mesh of sheets) {
                mesh.geometry.dispose()
            }
            sheetMaterial.dispose()
            gfx.stage.islandRadiusM.value = 1e6
        },
    }
}
