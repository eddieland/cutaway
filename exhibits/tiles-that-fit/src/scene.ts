import { BufferAttribute, BufferGeometry, Mesh } from 'three'

import { hashCell, hashToFloat, writeKitSwatchUv } from '@cutaway/core'
import type { KitSwatch, WaveCollapse } from '@cutaway/core'
import { INSTANCE_STRIDE, InstanceSet } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import { createGroundMaterial } from './scene.tsl.ts'
import { CELL_M, KIND, SOCKET } from './technique.ts'
import type { TownTiles } from './technique.ts'

/** Each cell is drawn as a 3 x 3 patch: the middle, an edge square on each side, and the corners. */
const PATCH = 3
const QUADS_PER_CELL = PATCH * PATCH
/** The edge squares, north, east, south, west, as (column, row) in the patch. */
const EDGE_SQUARE = [
    [1, 0],
    [2, 1],
    [1, 2],
    [0, 1],
] as const

/** The swatch for each socket on an edge square. */
const SOCKET_SWATCH: Record<number, KitSwatch> = {
    [SOCKET.road]: 'charcoal',
    [SOCKET.curb]: 'stone',
    [SOCKET.front]: 'stone',
    [SOCKET.lot]: 'grass',
    [SOCKET.park]: 'forest',
    [SOCKET.water]: 'water',
    [SOCKET.bank]: 'sand',
}
/** The swatch for the middle of each kind of tile. */
const MIDDLE_SWATCH: Record<number, KitSwatch> = {
    [KIND.house]: 'grass',
    [KIND.corner]: 'grass',
    [KIND.park]: 'forest',
    [KIND.road]: 'charcoal',
    [KIND.river]: 'water',
    [KIND.bridge]: 'clay',
}

/** Kit pieces: houses stand on house tiles, bushes and a bench in parks, a light on some street corners. */
const BUILDINGS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((letter) => `building_${letter}_withoutBase`)
const PIECES = [...BUILDINGS, 'bush', 'bench', 'streetlight', 'car_sedan', 'car_taxi'] as const
const BUSH = BUILDINGS.length
const BENCH = BUSH + 1
const LIGHT = BUSH + 2
const SEDAN = BUSH + 3
/** Most pieces a cell can hold: three bushes and a bench. */
const MOST_PER_CELL = 4
/** Seconds a newly decided piece takes to grow to full size. */
const GROW_S = 0.35

export interface TownScene {
    /** Redraw the cells that changed, and the pieces. `nowS` animates new pieces. Returns how many pieces stand. */
    sync: (wave: WaveCollapse, nowS: number) => number
    /** Forget what is drawn: for a new town. */
    reset: () => void
    dispose: () => void
}

export function buildTown(gfx: ExhibitGfx, town: TownTiles, cells: number, seed: () => number): TownScene {
    const count = cells * cells
    const quads = count * QUADS_PER_CELL
    const sub = CELL_M / PATCH
    const positions = new Float32Array(quads * 4 * 3)
    const normals = new Float32Array(quads * 4 * 3)
    const uvs = new Float32Array(quads * 4 * 2)
    const options = new Float32Array(quads * 4)
    const indices = new Uint32Array(quads * 6)
    for (let c = 0; c < count; c++) {
        const cx = c % cells
        const cz = Math.floor(c / cells)
        for (let q = 0; q < QUADS_PER_CELL; q++) {
            const quad = c * QUADS_PER_CELL + q
            const x0 = cx * CELL_M + (q % PATCH) * sub
            const z0 = cz * CELL_M + Math.floor(q / PATCH) * sub
            const corners = [x0, z0, x0 + sub, z0, x0 + sub, z0 + sub, x0, z0 + sub]
            for (let v = 0; v < 4; v++) {
                positions.set([corners[v * 2] ?? 0, 0, corners[v * 2 + 1] ?? 0], (quad * 4 + v) * 3)
                normals.set([0, 1, 0], (quad * 4 + v) * 3)
            }
            const base = quad * 4
            indices.set([base, base + 2, base + 1, base, base + 3, base + 2], quad * 6)
        }
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(positions, 3))
    geometry.setAttribute('normal', new BufferAttribute(normals, 3))
    const uvAttribute = new BufferAttribute(uvs, 2)
    const optionsAttribute = new BufferAttribute(options, 1)
    geometry.setAttribute('uv', uvAttribute)
    geometry.setAttribute('options', optionsAttribute)
    geometry.setIndex(new BufferAttribute(indices, 1))
    const material = createGroundMaterial(gfx.stage, gfx.artKit.texture, town.set.tiles.length)
    const ground = new Mesh(geometry, material)
    ground.name = 'tiles-that-fit-ground'
    ground.frustumCulled = false
    ground.matrixAutoUpdate = false
    gfx.scene.add(ground)

    const models = PIECES.map((name) => gfx.artKit.model(name))
    // A house fills most of its cell, whatever size the kit made it.
    const buildingScale = BUILDINGS.map((_name, b) => {
        const model = models[b]
        const width = model === undefined ? 1 : Math.max(model.max[0] - model.min[0], model.max[2] - model.min[2])
        return (CELL_M * 0.78) / width
    })
    const pieces = new InstanceSet({
        kit: gfx.artKit,
        stage: gfx.stage,
        runs: models.map((model) => ({ model, start: 0, count: 0 })),
        data: new Float32Array(count * MOST_PER_CELL * INSTANCE_STRIDE),
    })
    pieces.object.name = 'tiles-that-fit-pieces'
    models.forEach((_model, kind) => pieces.setDrawn(kind, 0, 0))
    gfx.scene.add(pieces.object)

    // What each cell was last drawn as: its tile (or -1) and its option count. Only changes are written.
    const drawnTile = new Int16Array(count).fill(-2)
    const drawnOptions = new Uint8Array(count)
    // When each cell was decided, in scene seconds, for the pieces' growth.
    const decidedAtS = new Float64Array(count)
    const start = new Uint32Array(PIECES.length + 1)
    const cursor = new Uint32Array(PIECES.length)

    const paintQuad = (quad: number, swatch: KitSwatch, shade: number, optionCount: number): void => {
        for (let v = 0; v < 4; v++) {
            writeKitSwatchUv(uvs, (quad * 4 + v) * 2, swatch, shade)
            options[quad * 4 + v] = optionCount
        }
    }

    const paintCell = (cell: number, tile: number, optionCount: number): void => {
        const first = cell * QUADS_PER_CELL
        const edges = town.set.tiles[tile]?.edges
        if (tile < 0 || edges === undefined) {
            // Undecided, or a hole: the dark slate the town is built on.
            for (let q = 0; q < QUADS_PER_CELL; q++) {
                paintQuad(first + q, 'slate', (q + Math.floor(q / PATCH)) % 2 === 0 ? 0.92 : 0.98, optionCount)
            }
            return
        }
        const kind = town.kind[tile] ?? 0
        const corner: KitSwatch =
            kind === KIND.road
                ? 'stone'
                : kind === KIND.river || kind === KIND.bridge
                  ? 'olive'
                  : (MIDDLE_SWATCH[kind] ?? 'grass')
        for (let q = 0; q < QUADS_PER_CELL; q++) {
            paintQuad(first + q, corner, 0.4, optionCount)
        }
        paintQuad(first + 4, MIDDLE_SWATCH[kind] ?? 'grass', 0.4, optionCount)
        for (let d = 0; d < 4; d++) {
            const [col, row] = EDGE_SQUARE[d] ?? [1, 1]
            paintQuad(first + row * PATCH + col, SOCKET_SWATCH[edges[d] ?? 0] ?? 'grass', 0.4, optionCount)
        }
    }

    /** Scratch for one cell's pieces: piece, x, z, size, yaw, for each. */
    const scratch = new Float32Array(MOST_PER_CELL * 5)
    let held = 0
    const put = (piece: number, x: number, z: number, size: number, yawRad: number): void => {
        const at = held * 5
        scratch[at] = piece
        scratch[at + 1] = x
        scratch[at + 2] = z
        scratch[at + 3] = size
        scratch[at + 4] = yawRad
        held += 1
    }

    /** The pieces that stand on cell `cell`, into `scratch`. Returns how many. */
    const piecesOf = (wave: WaveCollapse, cell: number): number => {
        held = 0
        const tile = wave.tileAt(cell)
        if (tile < 0) {
            return 0
        }
        const kind = town.kind[tile] ?? 0
        const turns = town.turns[tile] ?? 0
        const cx = (cell % cells) * CELL_M + CELL_M / 2
        const cz = Math.floor(cell / cells) * CELL_M + CELL_M / 2
        const roll = hashToFloat(hashCell(seed(), cell % cells, Math.floor(cell / cells)))
        // A tile's north edge is turned `turns` quarters clockwise; yaw turns the other way about +y.
        const facing = -turns * (Math.PI / 2)
        if (kind === KIND.house || kind === KIND.corner) {
            const building = Math.floor(roll * BUILDINGS.length)
            put(building, cx, cz, buildingScale[building] ?? 1, facing + (kind === KIND.corner ? -Math.PI / 4 : 0))
        } else if (kind === KIND.park) {
            put(BUSH, cx - 0.9, cz - 0.7, 1.6, roll * 6)
            put(BUSH, cx + 0.8, cz + 0.6, 1.3, roll * 9)
            put(BUSH, cx + 0.6, cz - 1, 1.1, roll * 3)
            put(BENCH, cx - 0.4, cz + 0.9, 1, facing)
        } else if (kind === KIND.road && roll < 0.35) {
            // Now and then a light on the curb, or a parked car in a straight street.
            const edges = town.set.tiles[tile]?.edges
            const straight = edges?.[0] === SOCKET.road && edges[1] === SOCKET.curb
            if (straight && roll < 0.15) {
                put(SEDAN + (roll < 0.07 ? 1 : 0), cx + 0.7, cz, 1, 0)
            } else {
                put(LIGHT, cx + 1.5, cz + 1.5, 1, facing)
            }
        }
        return held
    }
    let lastChangeS = -Infinity
    let standing = 0

    return {
        sync(wave, nowS) {
            let changed = false
            for (let c = 0; c < count; c++) {
                const tile = wave.tileAt(c)
                const optionCount = wave.options[c] ?? 0
                if (drawnTile[c] === tile && drawnOptions[c] === optionCount) {
                    continue
                }
                if (tile >= 0 && drawnTile[c] !== tile) {
                    decidedAtS[c] = nowS
                }
                drawnTile[c] = tile
                drawnOptions[c] = optionCount
                paintCell(c, tile, optionCount)
                changed = true
            }
            if (changed) {
                uvAttribute.needsUpdate = true
                optionsAttribute.needsUpdate = true
            }
            if (changed) {
                lastChangeS = nowS
            } else if (nowS - lastChangeS > GROW_S) {
                // Nothing new and nothing still growing: the pieces stand as they are.
                return standing
            }
            // Two passes over the cells: count each piece, then write each into its run of the slot list.
            start.fill(0)
            for (let c = 0; c < count; c++) {
                const n = piecesOf(wave, c)
                for (let k = 0; k < n; k++) {
                    const piece = scratch[k * 5] ?? 0
                    start[piece + 1] = (start[piece + 1] ?? 0) + 1
                }
            }
            for (let p = 0; p < PIECES.length; p++) {
                start[p + 1] = (start[p + 1] ?? 0) + (start[p] ?? 0)
                cursor[p] = start[p] ?? 0
            }
            let id = 0
            for (let c = 0; c < count; c++) {
                const n = piecesOf(wave, c)
                const grow = Math.min(1, (nowS - (decidedAtS[c] ?? 0)) / GROW_S)
                for (let k = 0; k < n; k++) {
                    const piece = scratch[k * 5] ?? 0
                    const scale = (scratch[k * 5 + 3] ?? 1) * grow
                    const at = id * INSTANCE_STRIDE
                    pieces.data[at] = scratch[k * 5 + 1] ?? 0
                    pieces.data[at + 1] = -(models[piece]?.min[1] ?? 0) * scale
                    pieces.data[at + 2] = scratch[k * 5 + 2] ?? 0
                    pieces.data[at + 3] = scale
                    pieces.data[at + 4] = scratch[k * 5 + 4] ?? 0
                    pieces.data[at + 5] = piece === BUSH ? 0.12 : 0
                    pieces.data[at + 6] = piece
                    const to = cursor[piece] ?? 0
                    pieces.slots[to] = id
                    cursor[piece] = to + 1
                    id += 1
                }
            }
            for (let p = 0; p < PIECES.length; p++) {
                const first = start[p] ?? 0
                pieces.setDrawn(p, first, (start[p + 1] ?? first) - first)
            }
            pieces.commitData()
            pieces.commit()
            standing = id
            return id
        },
        reset() {
            drawnTile.fill(-2)
            lastChangeS = -Infinity
        },
        dispose() {
            gfx.scene.remove(ground, pieces.object)
            geometry.dispose()
            material.dispose()
            pieces.dispose()
        },
    }
}
