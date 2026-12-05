import { SOLID } from './dungeon.ts'
import type { Dungeon, Rect } from './dungeon.ts'
import { hashCell, hashToFloat, nextHash } from './hash.ts'
import { writeKitSwatchUv } from './palette.ts'
import type { KitSwatch } from './palette.ts'

/** Width of one tile, and how tall the walls stand. */
export const TILE_M = 1
export const WALL_HEIGHT_M = 1

/**
 * A dungeon as triangles: plain arrays, no graphics library. The floor of every room and
 * corridor, and a block of wall on every solid tile that borders one.
 *
 * It is built cell by cell (a cell is a room or a corridor: rooms first, then corridors) and
 * each cell's triangles sit together in `indices`, from `cellStart[c]` to `cellStart[c + 1]`.
 * Whoever draws it can therefore draw any set of cells by copying their runs of indices.
 */
export interface DungeonMesh {
    readonly positions: Float32Array
    readonly normals: Float32Array
    readonly uvs: Float32Array
    /**
     * Two numbers per vertex. The first is when the vertex appears as the dungeon assembles,
     * 0..1. The second is 1 on the floor of a room the flood fill never reached.
     */
    readonly aux: Float32Array
    readonly indices: Uint32Array
    /** Rooms plus corridors. */
    readonly cells: number
    /**
     * Door slabs, two per corridor, when they were asked for. Door d is run `cells + d` of
     * `cellStart`: corridor c's door into its first room is door 2c, into its second 2c + 1.
     */
    readonly doors: number
    readonly cellStart: Uint32Array
}

export interface DungeonMeshOptions {
    /** One per room: 1 hatches the room's floor as sealed off. E6.5's flood fill supplies it. */
    readonly sealed?: Uint8Array
    /** Also build a slab for every doorway, for whoever wants to close some. */
    readonly doors?: boolean
}

/** World position of a tile coordinate. The dungeon is centered on the origin. */
export function tileToWorldX(dungeon: { readonly width: number }, tileX: number): number {
    return (tileX - dungeon.width / 2) * TILE_M
}

export function tileToWorldZ(dungeon: { readonly height: number }, tileZ: number): number {
    return (tileZ - dungeon.height / 2) * TILE_M
}

/** When a cell appears while the dungeon assembles: rooms rise one after another, then corridors run. */
export function cellBorn(dungeon: Dungeon, cell: number): number {
    const rooms = dungeon.rooms.length
    return cell < rooms
        ? 0.3 + (0.36 * cell) / rooms
        : 0.7 + (0.24 * (cell - rooms)) / Math.max(1, dungeon.corridors.length)
}

export function buildDungeonMesh(dungeon: Dungeon, options: DungeonMeshOptions = {}): DungeonMesh {
    const { width, height, tiles, rooms, corridors } = dungeon
    const positions: number[] = []
    const normals: number[] = []
    const uvs: number[] = []
    const aux: number[] = []
    const indices: number[] = []
    const uv = new Float32Array(2)
    const solid = (x: number, z: number): boolean =>
        x < 0 || z < 0 || x >= width || z >= height || tiles[z * width + x] === SOLID

    /** One flat rectangle from four corners, given in order round its edge as seen from the side it faces. */
    const quad = (
        corners: readonly number[],
        nx: number,
        ny: number,
        nz: number,
        swatch: KitSwatch,
        shade: number,
        born: number,
        sealed: number,
    ): void => {
        const first = positions.length / 3
        writeKitSwatchUv(uv, 0, swatch, shade)
        for (let c = 0; c < 4; c++) {
            positions.push(
                tileToWorldX(dungeon, corners[c * 3] ?? 0),
                corners[c * 3 + 1] ?? 0,
                tileToWorldZ(dungeon, corners[c * 3 + 2] ?? 0),
            )
            normals.push(nx, ny, nz)
            uvs.push(uv[0] ?? 0, uv[1] ?? 0)
            aux.push(born, sealed)
        }
        indices.push(first, first + 1, first + 2, first, first + 2, first + 3)
    }

    const H = WALL_HEIGHT_M
    const cells: Rect[] = [...rooms, ...corridors]
    const doors = options.doors === true ? corridors.length * 2 : 0
    const cellStart = new Uint32Array(cells.length + doors + 1)
    cells.forEach((cell, c) => {
        cellStart[c] = indices.length
        const isRoom = c < rooms.length
        const sealed = isRoom ? (options.sealed?.[c] ?? 0) : 0
        const corridor = corridors[c - rooms.length]
        const length = Math.max(1, cell.x1 - cell.x0 + cell.z1 - cell.z0 - 1)
        // Along a corridor each tile appears a little after the last, so it runs from one room to the other.
        const bornAt = (x: number, z: number): number =>
            cellBorn(dungeon, c) + (isRoom ? 0 : (0.05 * (x - cell.x0 + z - cell.z0)) / length)

        // The floor. A room's is one rectangle; a corridor's is a tile at a time, so that it can run.
        if (isRoom) {
            const { x0, z0, x1, z1 } = cell
            quad([x0, 0, z0, x0, 0, z1, x1, 0, z1, x1, 0, z0], 0, 1, 0, 'stone', 0.5, bornAt(x0, z0), sealed)
        } else {
            for (let z = cell.z0; z < cell.z1; z++) {
                for (let x = cell.x0; x < cell.x1; x++) {
                    quad([x, 0, z, x, 0, z + 1, x + 1, 0, z + 1, x + 1, 0, z], 0, 1, 0, 'slate', 0.3, bornAt(x, z), 0)
                }
            }
        }

        // Walls. Every solid tile that touches this cell, corners included, gets a block's top...
        for (let z = cell.z0 - 1; z <= cell.z1; z++) {
            for (let x = cell.x0 - 1; x <= cell.x1; x++) {
                if (!solid(x, z)) {
                    continue
                }
                const born = bornAt(
                    Math.min(cell.x1 - 1, Math.max(cell.x0, x)),
                    Math.min(cell.z1 - 1, Math.max(cell.z0, z)),
                )
                quad([x, H, z, x, H, z + 1, x + 1, H, z + 1, x + 1, H, z], 0, 1, 0, 'rock', 0.12, born, 0)
            }
        }
        // ...and every floor tile on the cell's edge gets the face of the block beside it. A face that would
        // sit between two solid tiles is never built: nothing could ever see it. (E6.3 is about that.)
        for (let z = cell.z0; z < cell.z1; z++) {
            for (let x = cell.x0; x < cell.x1; x++) {
                const born = bornAt(x, z)
                const shade = corridor === undefined ? 0.3 : 0.48
                if (solid(x - 1, z)) {
                    quad([x, 0, z, x, H, z, x, H, z + 1, x, 0, z + 1], 1, 0, 0, 'earth', shade, born, 0)
                }
                if (solid(x + 1, z)) {
                    quad(
                        [x + 1, 0, z + 1, x + 1, H, z + 1, x + 1, H, z, x + 1, 0, z],
                        -1,
                        0,
                        0,
                        'earth',
                        shade,
                        born,
                        0,
                    )
                }
                if (solid(x, z - 1)) {
                    quad([x + 1, 0, z, x + 1, H, z, x, H, z, x, 0, z], 0, 0, 1, 'earth', shade, born, 0)
                }
                if (solid(x, z + 1)) {
                    quad(
                        [x, 0, z + 1, x, H, z + 1, x + 1, H, z + 1, x + 1, 0, z + 1],
                        0,
                        0,
                        -1,
                        'earth',
                        shade,
                        born,
                        0,
                    )
                }
            }
        }
    })
    // Doors: a thin slab across each end of each corridor, standing in the plane of the room's wall.
    const T = 0.07
    for (let door = 0; door < doors; door++) {
        cellStart[cells.length + door] = indices.length
        const corridor = corridors[door >> 1]
        if (corridor === undefined) {
            continue
        }
        const atStart = door % 2 === 0
        if (corridor.alongX) {
            const x = atStart ? corridor.x0 : corridor.x1
            const z = corridor.z0
            quad([x - T, 0, z, x - T, H, z, x - T, H, z + 1, x - T, 0, z + 1], -1, 0, 0, 'clay', 0.45, 0, 0)
            quad([x + T, 0, z + 1, x + T, H, z + 1, x + T, H, z, x + T, 0, z], 1, 0, 0, 'clay', 0.45, 0, 0)
            quad([x - T, H, z, x + T, H, z, x + T, H, z + 1, x - T, H, z + 1], 0, 1, 0, 'clay', 0.2, 0, 0)
        } else {
            const z = atStart ? corridor.z0 : corridor.z1
            const x = corridor.x0
            quad([x + 1, 0, z - T, x + 1, H, z - T, x, H, z - T, x, 0, z - T], 0, 0, -1, 'clay', 0.45, 0, 0)
            quad([x, 0, z + T, x, H, z + T, x + 1, H, z + T, x + 1, 0, z + T], 0, 0, 1, 'clay', 0.45, 0, 0)
            quad([x, H, z - T, x, H, z + T, x + 1, H, z + T, x + 1, H, z - T], 0, 1, 0, 'clay', 0.2, 0, 0)
        }
    }
    cellStart[cells.length + doors] = indices.length

    return {
        positions: new Float32Array(positions),
        normals: new Float32Array(normals),
        uvs: new Float32Array(uvs),
        aux: new Float32Array(aux),
        indices: new Uint32Array(indices),
        cells: cells.length,
        doors,
        cellStart,
    }
}

/** Kit pieces standing about in the rooms, sorted by kind so that each kind is one run. */
export interface DungeonProps {
    readonly count: number
    readonly x: Float32Array
    readonly z: Float32Array
    readonly yawRad: Float32Array
    readonly kind: Uint8Array
    readonly room: Uint16Array
    /** `kindStart[k]..kindStart[k + 1]` is the run of props of kind k. */
    readonly kindStart: Uint32Array
}

/**
 * Furnish the rooms: for each tile not against a wall, a hash decides whether something
 * stands there and what. Same seed, same furniture.
 */
export function placeProps(dungeon: Dungeon, seed: number, kinds: number, share: number): DungeonProps {
    const found: { x: number; z: number; yaw: number; kind: number; room: number }[] = []
    dungeon.rooms.forEach((room, r) => {
        for (let z = room.z0 + 1; z < room.z1 - 1; z++) {
            for (let x = room.x0 + 1; x < room.x1 - 1; x++) {
                let h = hashCell(seed ^ 0x70726f70, x, z)
                if (hashToFloat(h) >= share) {
                    continue
                }
                h = nextHash(h)
                const kind = Math.floor(hashToFloat(h) * kinds)
                h = nextHash(h)
                const dx = hashToFloat(h) * 0.5 + 0.25
                h = nextHash(h)
                const dz = hashToFloat(h) * 0.5 + 0.25
                h = nextHash(h)
                found.push({
                    x: tileToWorldX(dungeon, x + dx),
                    z: tileToWorldZ(dungeon, z + dz),
                    yaw: hashToFloat(h) * Math.PI * 2,
                    kind,
                    room: r,
                })
            }
        }
    })
    // A stable sort keeps the order within a kind the same on every engine.
    found.sort((a, b) => a.kind - b.kind)
    const kindStart = new Uint32Array(kinds + 1)
    for (const prop of found) {
        kindStart[prop.kind + 1] = (kindStart[prop.kind + 1] ?? 0) + 1
    }
    for (let k = 0; k < kinds; k++) {
        kindStart[k + 1] = (kindStart[k + 1] ?? 0) + (kindStart[k] ?? 0)
    }
    return {
        count: found.length,
        x: Float32Array.from(found, (prop) => prop.x),
        z: Float32Array.from(found, (prop) => prop.z),
        yawRad: Float32Array.from(found, (prop) => prop.yaw),
        kind: Uint8Array.from(found, (prop) => prop.kind),
        room: Uint16Array.from(found, (prop) => prop.room),
        kindStart,
    }
}
