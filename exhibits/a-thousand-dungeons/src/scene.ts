import {
    BufferAttribute,
    BufferGeometry,
    DataTexture,
    DynamicDrawUsage,
    LinearFilter,
    LinearMipmapLinearFilter,
    Mesh,
    RedFormat,
} from 'three'

import { SOLID } from '@cutaway/core'
import type { Dungeon } from '@cutaway/core'
import type { ExhibitGfx } from '@cutaway/kit'

import { TEXEL_PER_KIND, createPlanMaterial } from './scene.tsl.ts'
import { BINS_ACROSS, BINS_UP, FLOOR_SIDE, PLANS, PLAN_TILES, sortIntoBins } from './technique.ts'
import type { Floor } from './technique.ts'

/** A card is this wide, and cards on the floor are this far apart, center to center. */
export const CARD_M = 3
const FLOOR_PITCH_M = 3.4
export const CHART_PITCH_M = 3.7
/** The chart's lowest row of cards stands this far off the ground. */
export const CHART_BASE_M = 3
/** A bin's stack runs back from the chart's face, and the deepest stack is this long. */
const STACK_DEPTH_M = 42
const STACK_STEP_M = 0.45
const ATLAS = FLOOR_SIDE * PLAN_TILES
/** The plan a tap opened: one card, this wide. */
const OPENED_M = 18

/** Corners of a card, as (across, down) in 0..1: two triangles. */
const CORNERS = [0, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1, 1] as const

export const chartX = (across: number): number => (across - (BINS_ACROSS - 1) / 2) * CHART_PITCH_M
export const chartY = (up: number): number => CHART_BASE_M + CARD_M / 2 + up * CHART_PITCH_M

const floorX = (index: number): number => ((index % FLOOR_SIDE) - (FLOOR_SIDE - 1) / 2) * FLOOR_PITCH_M
const floorZ = (index: number): number => (Math.floor(index / FLOOR_SIDE) - (FLOOR_SIDE - 1) / 2) * FLOOR_PITCH_M

export interface FloorScene {
    /** Draw one plan's tiles into the atlas. */
    drawPlan: (index: number, dungeon: Dungeon) => void
    /** After plans were drawn or the floor's numbers changed: upload the atlas, and sort the cards into the chart. */
    commit: (floor: Floor) => void
    /** 0 is the floor, 1 is the chart. */
    setSort: (sort: number) => void
    /** Where a plan's card is, between floor and chart, into `out` as x, y, z. */
    cardCenter: (index: number, sort: number, out: Float32Array) => void
    /** The plan under a line of sight (origin then direction), or -1. */
    pick: (sight: Float32Array, sort: number, made: number) => number
    /** Open a plan full size beside the floor, or -1 for none. Returns where its label goes. */
    open: (index: number, sort: number, out: Float32Array) => void
    dispose: () => void
}

export function buildFloorScene(gfx: ExhibitGfx): FloorScene {
    const texels = new Uint8Array(ATLAS * ATLAS)
    const atlas = new DataTexture(texels, ATLAS, ATLAS, RedFormat)
    // Mipmaps: from across the floor a plan is a dozen pixels wide, and forty-eight tiles have to fit in them.
    atlas.generateMipmaps = true
    atlas.minFilter = LinearMipmapLinearFilter
    atlas.magFilter = LinearFilter
    atlas.unpackAlignment = 1
    atlas.needsUpdate = true

    // ----- The cards: six vertices a plan, each with a place on the floor and a place in the chart -----
    const position = new BufferAttribute(new Float32Array(PLANS * 18), 3)
    const chart = new BufferAttribute(new Float32Array(PLANS * 18), 3)
    const uv = new BufferAttribute(new Float32Array(PLANS * 12), 2)
    const corner = new BufferAttribute(new Float32Array(PLANS * 12), 2)
    const mark = new BufferAttribute(new Float32Array(PLANS * 12), 2)
    chart.setUsage(DynamicDrawUsage)
    mark.setUsage(DynamicDrawUsage)
    for (let index = 0; index < PLANS; index++) {
        for (let c = 0; c < 6; c++) {
            const across = CORNERS[c * 2] ?? 0
            const down = CORNERS[c * 2 + 1] ?? 0
            const v = index * 6 + c
            position.setXYZ(v, floorX(index) + (across - 0.5) * CARD_M, 0, floorZ(index) + (down - 0.5) * CARD_M)
            uv.setXY(
                v,
                ((index % FLOOR_SIDE) + across) / FLOOR_SIDE,
                (Math.floor(index / FLOOR_SIDE) + down) / FLOOR_SIDE,
            )
            corner.setXY(v, across, down)
        }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', position)
    geometry.setAttribute('chart', chart)
    geometry.setAttribute('uv', uv)
    geometry.setAttribute('corner', corner)
    geometry.setAttribute('mark', mark)
    geometry.setDrawRange(0, 0)
    const plans = createPlanMaterial(gfx.stage, atlas, false)
    const cards = new Mesh(geometry, plans.material)
    cards.name = 'a-thousand-dungeons-plans'
    cards.frustumCulled = false
    cards.matrixAutoUpdate = false

    // ----- The opened plan: one more card, drawn from the same atlas -----
    const openedPosition = new BufferAttribute(new Float32Array(18), 3)
    const openedUv = new BufferAttribute(new Float32Array(12), 2)
    const openedCorner = new BufferAttribute(new Float32Array(12), 2)
    const openedMark = new BufferAttribute(new Float32Array(12), 2)
    for (const attribute of [openedPosition, openedUv, openedMark]) {
        attribute.setUsage(DynamicDrawUsage)
    }
    for (let c = 0; c < 6; c++) {
        openedCorner.setXY(c, CORNERS[c * 2] ?? 0, CORNERS[c * 2 + 1] ?? 0)
    }
    const openedGeometry = new BufferGeometry()
    openedGeometry.setAttribute('position', openedPosition)
    openedGeometry.setAttribute('uv', openedUv)
    openedGeometry.setAttribute('corner', openedCorner)
    openedGeometry.setAttribute('mark', openedMark)
    const openedPlan = createPlanMaterial(gfx.stage, atlas, true)
    const opened = new Mesh(openedGeometry, openedPlan.material)
    opened.name = 'a-thousand-dungeons-opened-plan'
    opened.frustumCulled = false
    opened.matrixAutoUpdate = false
    opened.visible = false

    const counts = new Uint16Array(BINS_ACROSS * BINS_UP)
    const places = new Uint16Array(PLANS * 3)
    let stackStepM = STACK_STEP_M

    gfx.scene.add(cards, opened)

    const cardCenter = (index: number, sort: number, out: Float32Array): void => {
        const cx = chartX(places[index * 3] ?? 0)
        const cy = chartY(places[index * 3 + 1] ?? 0)
        const cz = -(places[index * 3 + 2] ?? 0) * stackStepM
        out[0] = floorX(index) + (cx - floorX(index)) * sort
        out[1] = cy * sort
        out[2] = floorZ(index) + (cz - floorZ(index)) * sort
    }

    return {
        drawPlan(index, dungeon) {
            const left = (index % FLOOR_SIDE) * PLAN_TILES
            const top = Math.floor(index / FLOOR_SIDE) * PLAN_TILES
            for (let z = 0; z < PLAN_TILES; z++) {
                for (let x = 0; x < PLAN_TILES; x++) {
                    const tile = dungeon.tiles[z * PLAN_TILES + x] ?? SOLID
                    texels[(top + z) * ATLAS + left + x] = tile * TEXEL_PER_KIND
                }
            }
        },

        commit(floor) {
            atlas.needsUpdate = true
            const tallest = sortIntoBins(floor, counts, places)
            stackStepM = Math.min(STACK_STEP_M, STACK_DEPTH_M / Math.max(1, tallest))
            for (let index = 0; index < floor.made; index++) {
                const cx = chartX(places[index * 3] ?? 0)
                const cy = chartY(places[index * 3 + 1] ?? 0)
                const cz = -(places[index * 3 + 2] ?? 0) * stackStepM
                for (let c = 0; c < 6; c++) {
                    const across = CORNERS[c * 2] ?? 0
                    const down = CORNERS[c * 2 + 1] ?? 0
                    // In the chart a card stands up and faces the camera: down the plan is down the card.
                    chart.setXYZ(index * 6 + c, cx + (across - 0.5) * CARD_M, cy - (down - 0.5) * CARD_M, cz)
                    mark.setXY(index * 6 + c, floor.unfit[index] ?? 0, floor.farthest[index] ?? 0)
                }
            }
            chart.needsUpdate = true
            mark.needsUpdate = true
            geometry.setDrawRange(0, floor.made * 6)
        },

        setSort(sort) {
            plans.sort.value = sort
        },

        cardCenter,

        pick(sight, sort, made) {
            const [ox = 0, oy = 0, oz = 0, dx = 0, dy = 0, dz = 0] = sight
            const center = new Float32Array(3)
            let best = -1
            let bestT = Infinity
            for (let index = 0; index < made; index++) {
                cardCenter(index, sort, center)
                // A card lies flat on the floor and stands up in the chart: cross its plane, then ask how far off.
                const flatCard = sort < 0.5
                const t = flatCard ? ((center[1] ?? 0) - oy) / dy : ((center[2] ?? 0) - oz) / dz
                const offA = Math.abs(ox + dx * t - (center[0] ?? 0))
                const offB = flatCard
                    ? Math.abs(oz + dz * t - (center[2] ?? 0))
                    : Math.abs(oy + dy * t - (center[1] ?? 0))
                if (t > 0 && t < bestT && offA <= CARD_M / 2 && offB <= CARD_M / 2) {
                    best = index
                    bestT = t
                }
            }
            return best
        },

        open(index, sort, out) {
            opened.visible = index !== -1
            if (index === -1) {
                return
            }
            // Behind the floor, or beside the chart: standing, facing the camera's side.
            const x = sort * (chartX(BINS_ACROSS - 1) + CARD_M + OPENED_M / 2 + 2)
            const y = OPENED_M / 2 + 2
            const z = (1 - sort) * (-(FLOOR_SIDE / 2) * FLOOR_PITCH_M - 4)
            for (let c = 0; c < 6; c++) {
                const across = CORNERS[c * 2] ?? 0
                const down = CORNERS[c * 2 + 1] ?? 0
                openedPosition.setXYZ(c, x + (across - 0.5) * OPENED_M, y - (down - 0.5) * OPENED_M, z)
                openedUv.setXY(c, uv.getX(index * 6 + c), uv.getY(index * 6 + c))
                openedMark.setXY(c, mark.getX(index * 6), mark.getY(index * 6))
            }
            openedPosition.needsUpdate = true
            openedUv.needsUpdate = true
            openedMark.needsUpdate = true
            out[0] = x
            out[1] = y + OPENED_M / 2 + 1.5
            out[2] = z
        },

        dispose() {
            gfx.scene.remove(cards, opened)
            geometry.dispose()
            openedGeometry.dispose()
            plans.material.dispose()
            openedPlan.material.dispose()
            atlas.dispose()
        },
    }
}
