import { DataTexture, Mesh, NearestFilter, PlaneGeometry, RGBAFormat } from 'three'

import { ISLAND_CELLS, ISLAND_SIDE, NO_RECEIVER, writeKitSwatchUv } from '@cutaway/core'
import type { Drainage } from '@cutaway/core'
import {
    HeightTerrain,
    INSTANCE_STRIDE,
    InstanceSet,
    LakeSurface,
    Ribbon,
    createRibbonMaterial,
    createWaterMaterial,
} from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import { MAX_VILLAGES } from './network.ts'
import type { RoadNetwork } from './network.ts'
import { createTerrainMaterial } from './scene.tsl.ts'
import type { RoadSearch } from './technique.ts'

const HALF_M = (ISLAND_SIDE - 1) / 2
/** The diorama's radius, as E6.2's. */
export const ISLAND_RADIUS_M = 66
const RIVER_HEX = 0x2f8bff
// Clay, to be told from the beach's sand and from the grass.
const ROAD_HEX = 0xb5562f
const NEW_ROAD_HEX = 0xffffff
const RIVER_LIFT_M = 0.22
/** A road lies over the river it crosses: that is the bridge. */
const ROAD_LIFT_M = 0.34
/** The Lens draws the cost so far in bands this many meters of level road wide. */
const RIPPLE_BAND_M = 12
/** A village is three houses round the cell its roads run to. */
const HOUSES = [
    [2.6, 1.8, 0.4],
    [-2.8, 1.2, 2.1],
    [0.4, -3, 4.3],
] as const
const HOUSE_SIZE = 1.5

export const cellX = (cell: number): number => (cell % ISLAND_SIDE) - HALF_M
export const cellZ = (cell: number): number => Math.floor(cell / ISLAND_SIDE) - HALF_M

/** One stretch of road between two cells, laid on the ground. */
function roadSegment(to: Ribbon, heights: Float32Array, a: number, b: number, widthM: number): void {
    const ay = (heights[a] ?? 0) + ROAD_LIFT_M
    const by = (heights[b] ?? 0) + ROAD_LIFT_M
    to.add(cellX(a), ay, cellZ(a), cellX(b), by, cellZ(b), widthM, 0, 0)
}

export interface RoadScene {
    /** Draw a new island: its ground, lakes and rivers. */
    setIsland: (heights: Float32Array, drainage: Drainage, seaLevelM: number, riverAt: number) => void
    /** Draw the network as it stands: every stretch of road, the newest road bold, a house group a village. */
    setNetwork: (network: RoadNetwork, heights: Float32Array) => void
    /** Write the search's cost so far into the Lens's ripple. */
    setRipple: (search: RoadSearch) => void
    pick: (heights: Float32Array, seaLevelM: number, sight: Float32Array) => number
    dispose: () => void
}

export function buildRoadScene(gfx: ExhibitGfx): RoadScene {
    const markBytes = new Uint8Array(ISLAND_CELLS * 4)
    const marks = new DataTexture(markBytes, ISLAND_SIDE, ISLAND_SIDE, RGBAFormat)
    marks.minFilter = NearestFilter
    marks.magFilter = NearestFilter
    marks.needsUpdate = true

    const terrainMaterial = createTerrainMaterial(gfx.stage, gfx.artKit.texture, marks, HALF_M)
    const terrain = new HeightTerrain('switchbacks-terrain', ISLAND_SIDE, terrainMaterial)

    const waterUv = new Float32Array(2)
    writeKitSwatchUv(waterUv, 0, 'water', 0.3)
    const [waterU = 0, waterV = 0] = waterUv
    const seaGeometry = new PlaneGeometry(ISLAND_RADIUS_M * 2.2, ISLAND_RADIUS_M * 2.2)
    seaGeometry.rotateX(-Math.PI / 2)
    const seaMaterial = createWaterMaterial(gfx.stage, gfx.artKit.texture, waterU, waterV, 0.82)
    const sea = new Mesh(seaGeometry, seaMaterial)
    sea.name = 'switchbacks-sea'
    sea.frustumCulled = false
    sea.renderOrder = 2
    const lakeMaterial = createWaterMaterial(gfx.stage, gfx.artKit.texture, waterU, waterV, 1)
    const lakes = new LakeSurface('switchbacks-lakes', 8192, lakeMaterial)

    const riverMaterial = createRibbonMaterial(gfx.stage, RIVER_HEX, 0.16, false)
    const roadMaterial = createRibbonMaterial(gfx.stage, ROAD_HEX, 0, false)
    const newRoadMaterial = createRibbonMaterial(gfx.stage, NEW_ROAD_HEX, 0, true)
    const rivers = new Ribbon('switchbacks-rivers', 8192, riverMaterial)
    const roads = new Ribbon('switchbacks-roads', 8192, roadMaterial)
    roads.mesh.renderOrder = 1
    // The road the last search found, bold, inside the Lens.
    const newRoad = new Ribbon('switchbacks-newest-road', 1024, newRoadMaterial)
    newRoad.mesh.renderOrder = 3
    newRoad.mesh.position.y = 0.1
    newRoad.mesh.updateMatrix()

    const house = gfx.artKit.model('building_A_withoutBase')
    const houses = new InstanceSet({
        kit: gfx.artKit,
        stage: gfx.stage,
        runs: [{ model: house, start: 0, count: 0 }],
        data: new Float32Array(MAX_VILLAGES * HOUSES.length * INSTANCE_STRIDE),
    })
    houses.object.name = 'switchbacks-villages'

    gfx.scene.add(terrain.mesh, sea, lakes.mesh, rivers.mesh, roads.mesh, newRoad.mesh, houses.object)
    gfx.stage.islandRadiusM.value = ISLAND_RADIUS_M

    return {
        setIsland(heights, drainage, seaLevelM, riverAt) {
            terrain.write(heights, seaLevelM)
            lakes.write(heights, drainage.filled, ISLAND_SIDE)
            sea.position.y = seaLevelM
            rivers.clear()
            for (let cell = 0; cell < ISLAND_CELLS; cell++) {
                const to = drainage.receiver[cell] ?? NO_RECEIVER
                const count = drainage.count[cell] ?? 0
                if (to === NO_RECEIVER || count < riverAt) {
                    continue
                }
                const ay = Math.max(drainage.filled[cell] ?? 0, seaLevelM) + RIVER_LIFT_M
                const by = Math.max(drainage.filled[to] ?? 0, seaLevelM) + RIVER_LIFT_M
                const widthM = Math.min(2, 0.7 + 0.25 * Math.log2(count / riverAt))
                rivers.add(cellX(cell), ay, cellZ(cell), cellX(to), by, cellZ(to), widthM, cell, cell - 1)
            }
            rivers.commit()
        },

        setNetwork(network, heights) {
            roads.clear()
            for (let n = 0; n < network.segmentCount; n++) {
                roadSegment(roads, heights, network.segments[n * 2] ?? 0, network.segments[n * 2 + 1] ?? 0, 1.1)
            }
            roads.commit()
            newRoad.clear()
            for (let n = 0; n + 1 < network.lastPathLength; n++) {
                roadSegment(newRoad, heights, network.lastPath[n] ?? 0, network.lastPath[n + 1] ?? 0, 1.5)
            }
            newRoad.commit()

            const { data, slots } = houses
            let id = 0
            for (let village = 0; village < network.villageCount; village++) {
                const cell = network.villages[village] ?? 0
                for (const [dx, dz, yaw] of HOUSES) {
                    const x = cellX(cell) + dx
                    const z = cellZ(cell) + dz
                    const under = Math.round(z + HALF_M) * ISLAND_SIDE + Math.round(x + HALF_M)
                    const at = id * INSTANCE_STRIDE
                    data[at] = x
                    data[at + 1] = (heights[under] ?? 0) - house.min[1] * HOUSE_SIZE - 0.1
                    data[at + 2] = z
                    data[at + 3] = HOUSE_SIZE
                    data[at + 4] = yaw
                    data[at + 5] = 0
                    data[at + 6] = 0
                    slots[id] = id
                    id += 1
                }
            }
            houses.setDrawn(0, 0, id)
            houses.commitData()
            houses.commit()
        },

        setRipple(search) {
            for (let cell = 0; cell < ISLAND_CELLS; cell++) {
                const cost = search.cost[cell] ?? Infinity
                const reached = cost < Infinity
                markBytes[cell * 4] = reached && Math.floor(cost / RIPPLE_BAND_M) % 2 === 1 ? 255 : 0
                markBytes[cell * 4 + 1] = reached ? 255 : 0
            }
            marks.needsUpdate = true
        },

        pick(heights, seaLevelM, sight) {
            return terrain.pick(heights, seaLevelM, sight)
        },

        dispose() {
            gfx.scene.remove(terrain.mesh, sea, lakes.mesh, rivers.mesh, roads.mesh, newRoad.mesh, houses.object)
            terrain.dispose()
            terrainMaterial.dispose()
            seaGeometry.dispose()
            seaMaterial.dispose()
            lakes.dispose()
            lakeMaterial.dispose()
            rivers.dispose()
            roads.dispose()
            newRoad.dispose()
            riverMaterial.dispose()
            roadMaterial.dispose()
            newRoadMaterial.dispose()
            houses.dispose()
            marks.dispose()
            gfx.stage.islandRadiusM.value = 1e6
        },
    }
}
