/**
 * Bay four: a block world. The world is a 3D grid of block numbers, and nothing in it is a mesh until the engine
 * makes one. It cuts the grid into chunks and, for each chunk, keeps only the faces of blocks that touch air: a
 * hill of a thousand blocks shows a few hundred faces. When a block changes, only its chunk's mesh is made again
 * and sent to the card. Each frame, a chunk is one frustum test and one request.
 */
import { boxInFrustum, hashCell, hashToFloat, valueNoise2 } from '@cutaway/core'

import { Boxes, FATE_DRAWN, FATE_OFF_SCREEN, createReport, resetReport, tallyFate } from './game.ts'
import type { Game } from './game.ts'
import { BOX_FACES, Eye, clearToSky, drawFace } from './raster.ts'
import type { Haze } from './raster.ts'
import { rgb } from './sprites.ts'
import type { Rgb } from './sprites.ts'

export const WORLD = { across: 32, up: 16 } as const
export const CHUNK = 8
const CHUNKS_ACROSS = WORLD.across / CHUNK
const CHUNK_COUNT = CHUNKS_ACROSS * CHUNKS_ACROSS

export const AIR = 0
const GRASS = 1
const DIRT = 2
const STONE = 3
const SAND = 4
const WOOD = 5
const LEAVES = 6

/** Per kind of block: its top, and its sides and bottom. */
const PAINT: readonly (readonly [Rgb, Rgb])[] = [
    [rgb(0), rgb(0)],
    [rgb(0x6cbf45), rgb(0x8a6a42)],
    [rgb(0x8a6a42), rgb(0x8a6a42)],
    [rgb(0x8c8c8c), rgb(0x7a7a7a)],
    [rgb(0xe0cf94), rgb(0xd6c286)],
    [rgb(0x9c7a4a), rgb(0x6e4f2e)],
    [rgb(0x3f9a3a), rgb(0x358a32)],
]

/** A face of a mesh on the card: four corners of three floats and a normal, and six indices. */
export const FACE_BYTES = 4 * (3 + 3) * 4 + 6 * 2
const MATRIX_BYTES = 64
const WALK = { radiusM: 9, mPerS: 2.2, eyeM: 1.7 } as const
const EDIT_EVERY_S = 1.1
const SKY_TOP = rgb(0x5b8fe0)
const SKY_LOW = rgb(0xcfe3f5)
const HAZE: Haze = { color: SKY_LOW, nearM: 9, farM: 26 }
const faceColor = new Float32Array(3)

/** The grid of blocks, and the chunks' meshes made from it. Separate from the game so that tests can use it. */
export class BlockWorld {
    readonly blocks = new Uint8Array(WORLD.across * WORLD.up * WORLD.across)
    /** Per chunk: its faces, 12 corner floats each, and per face which way it points and its block's kind. */
    readonly faces: Float32Array[] = []
    readonly faceDir: Uint8Array[] = []
    readonly faceKind: Uint8Array[] = []
    readonly faceCount = new Int32Array(CHUNK_COUNT)

    constructor(seed: number) {
        for (let x = 0; x < WORLD.across; x++) {
            for (let z = 0; z < WORLD.across; z++) {
                const rolling = valueNoise2(seed, x / 9, z / 9) * 7 + valueNoise2(seed + 1, x / 4, z / 4) * 2
                const top = 3 + Math.floor(rolling)
                for (let y = 0; y < top; y++) {
                    const kind = y === top - 1 ? (top <= 4 ? SAND : GRASS) : y > top - 4 ? DIRT : STONE
                    this.set(x, y, z, kind)
                }
                const roll = hashToFloat(hashCell(seed, x, z))
                if (top > 5 && roll < 0.025 && x > 1 && z > 1 && x < WORLD.across - 2 && z < WORLD.across - 2) {
                    this.tree(x, top, z)
                }
            }
        }
        for (let chunk = 0; chunk < CHUNK_COUNT; chunk++) {
            this.faces.push(new Float32Array(0))
            this.faceDir.push(new Uint8Array(0))
            this.faceKind.push(new Uint8Array(0))
            this.mesh(chunk)
        }
    }

    get(x: number, y: number, z: number): number {
        if (x < 0 || y < 0 || z < 0 || x >= WORLD.across || y >= WORLD.up || z >= WORLD.across) {
            return AIR
        }
        return this.blocks[(y * WORLD.across + z) * WORLD.across + x] ?? AIR
    }

    set(x: number, y: number, z: number, kind: number): void {
        this.blocks[(y * WORLD.across + z) * WORLD.across + x] = kind
    }

    /** The height of the highest block in a column: where something standing on it has its feet. */
    top(x: number, z: number): number {
        for (let y = WORLD.up - 1; y >= 0; y--) {
            if (this.get(x, y, z) !== AIR) {
                return y + 1
            }
        }
        return 0
    }

    tree(x: number, y: number, z: number): void {
        for (let k = 0; k < 3; k++) {
            this.set(x, y + k, z, WOOD)
        }
        for (let dx = -1; dx <= 1; dx++) {
            for (let dz = -1; dz <= 1; dz++) {
                for (let dy = 2; dy <= 3; dy++) {
                    if (this.get(x + dx, y + dy, z + dz) === AIR) {
                        this.set(x + dx, y + dy, z + dz, LEAVES)
                    }
                }
            }
        }
    }

    /**
     * Make a chunk's mesh: every face of every block whose neighbor on that side is air. A face between two solid
     * blocks can never be seen, so it is never made. Returns how many faces it made.
     */
    mesh(chunk: number): number {
        const fromX = (chunk % CHUNKS_ACROSS) * CHUNK
        const fromZ = Math.floor(chunk / CHUNKS_ACROSS) * CHUNK
        // Count first, so that the arrays are made once, at their size.
        let count = 0
        for (let y = 0; y < WORLD.up; y++) {
            for (let z = fromZ; z < fromZ + CHUNK; z++) {
                for (let x = fromX; x < fromX + CHUNK; x++) {
                    count += this.#openFaces(x, y, z, -1, chunk)
                }
            }
        }
        this.faces[chunk] = new Float32Array(count * 12)
        this.faceDir[chunk] = new Uint8Array(count)
        this.faceKind[chunk] = new Uint8Array(count)
        let made = 0
        for (let y = 0; y < WORLD.up; y++) {
            for (let z = fromZ; z < fromZ + CHUNK; z++) {
                for (let x = fromX; x < fromX + CHUNK; x++) {
                    made += this.#openFaces(x, y, z, made, chunk)
                }
            }
        }
        this.faceCount[chunk] = made
        return made
    }

    /**
     * The faces of block (x, y, z) that touch air: how many, and, unless `writeAt` is -1, each one written into the
     * chunk's mesh from face `writeAt` on.
     */
    #openFaces(x: number, y: number, z: number, writeAt: number, chunk: number): number {
        const kind = this.get(x, y, z)
        if (kind === AIR) {
            return 0
        }
        const faces = this.faces[chunk]
        const dirs = this.faceDir[chunk]
        const kinds = this.faceKind[chunk]
        let made = 0
        for (let dir = 0; dir < BOX_FACES.length; dir++) {
            const face = BOX_FACES[dir] ?? BOX_FACES[0]
            const [nx, ny, nz] = face.normal
            // A face against a solid block can never be seen: it is never made.
            if (this.get(x + nx, y + ny, z + nz) !== AIR) {
                continue
            }
            if (writeAt >= 0 && faces !== undefined && dirs !== undefined && kinds !== undefined) {
                const at = writeAt + made
                for (let k = 0; k < 12; k++) {
                    const base = k % 3 === 0 ? x : k % 3 === 1 ? y : z
                    faces[at * 12 + k] = base + 0.5 + (face.corners[k] ?? 0) * 0.5
                }
                dirs[at] = dir
                kinds[at] = kind
            }
            made += 1
        }
        return made
    }

    /** The chunk a block is in. */
    chunkOf(x: number, z: number): number {
        return Math.floor(z / CHUNK) * CHUNKS_ACROSS + Math.floor(x / CHUNK)
    }

    /**
     * The chunks whose meshes a change to block (x, z) can alter: its own, and a neighbor's when the block is on the
     * chunk's edge, because the neighbor's face against it may now touch air. Written into `out`; returns how many.
     */
    touchedBy(x: number, z: number, out: Int32Array): number {
        let count = 0
        const add = (bx: number, bz: number): void => {
            if (bx < 0 || bz < 0 || bx >= WORLD.across || bz >= WORLD.across) {
                return
            }
            const chunk = this.chunkOf(bx, bz)
            for (let i = 0; i < count; i++) {
                if (out[i] === chunk) {
                    return
                }
            }
            out[count++] = chunk
        }
        add(x, z)
        add(x - 1, z)
        add(x + 1, z)
        add(x, z - 1)
        add(x, z + 1)
        return count
    }
}

export function createBlocks(seed: number): Game {
    const world = new BlockWorld(seed)
    const boxes = new Boxes(WORLD.across * WORLD.across * 4)
    const fate = new Uint8Array(CHUNK_COUNT)
    const uploaded = new Uint8Array(CHUNK_COUNT)
    const list = new Int32Array(CHUNK_COUNT)
    const listKey = new Float32Array(CHUNK_COUNT)
    const dirty = new Uint8Array(CHUNK_COUNT).fill(1)
    const touched = new Int32Array(5)
    const report = createReport()
    const eye = new Eye(1.15, 0.1, 40)
    const middle = WORLD.across / 2
    let angleRad = 0
    let sinceEditS = 0
    /** Columns dug out, oldest first: each is filled back in later, so the world stays about the same. */
    const dug: number[] = []

    /** The plinth shows every block that has a face in some mesh: the ones that touch air. */
    const rebuildBoxes = (): void => {
        boxes.count = 0
        for (let y = 0; y < WORLD.up; y++) {
            for (let z = 0; z < WORLD.across; z++) {
                for (let x = 0; x < WORLD.across; x++) {
                    const kind = world.get(x, y, z)
                    if (kind === AIR) {
                        continue
                    }
                    const open =
                        world.get(x + 1, y, z) === AIR ||
                        world.get(x - 1, y, z) === AIR ||
                        world.get(x, y + 1, z) === AIR ||
                        world.get(x, y, z + 1) === AIR ||
                        world.get(x, y, z - 1) === AIR
                    if (open) {
                        const paint = PAINT[kind]?.[0] ?? SKY_LOW
                        boxes.add(world.chunkOf(x, z), x + 0.5, y + 0.5, z + 0.5, 0.5, 0.5, 0.5, paint)
                    }
                }
            }
        }
    }
    rebuildBoxes()

    const change = (x: number, z: number, dig: boolean): void => {
        const top = world.top(x, z)
        if (dig && top > 2) {
            world.set(x, top - 1, z, AIR)
        } else if (!dig && top < WORLD.up - 1) {
            world.set(x, top, z, GRASS)
            if (top > 0 && world.get(x, top - 1, z) === GRASS) {
                world.set(x, top - 1, z, DIRT)
            }
        }
        const count = world.touchedBy(x, z, touched)
        for (let i = 0; i < count; i++) {
            dirty[touched[i] ?? 0] = 1
        }
    }

    const game: Game = {
        id: 'blocks',
        boxes,
        thingCount: CHUNK_COUNT,
        fate,
        uploaded,
        list,
        listLength: 0,
        report,
        fit: { scale: 3 / WORLD.across, x: middle, y: 0, z: middle },
        view: new Float32Array(12 * 6),
        viewLength: 0,

        step(dtS) {
            angleRad += (WALK.mPerS / WALK.radiusM) * dtS
            sinceEditS += dtS
            if (sinceEditS < EDIT_EVERY_S) {
                return
            }
            sinceEditS = 0
            // Dig the column a few steps ahead; after six, fill the oldest hole back in.
            const aheadRad = angleRad + 0.5
            const x = Math.floor(middle + Math.cos(aheadRad) * (WALK.radiusM - 2))
            const z = Math.floor(middle + Math.sin(aheadRad) * (WALK.radiusM - 2))
            change(x, z, true)
            dug.push(z * WORLD.across + x)
            if (dug.length > 6) {
                const oldest = dug.shift() ?? 0
                change(oldest % WORLD.across, Math.floor(oldest / WORLD.across), false)
            }
        },

        plan() {
            resetReport(report, CHUNK_COUNT)
            // The walker: round a circle, eyes at head height above the ground underfoot, looking along the way.
            const x = middle + Math.cos(angleRad) * WALK.radiusM
            const z = middle + Math.sin(angleRad) * WALK.radiusM
            const ground = world.top(Math.floor(x), Math.floor(z))
            const lookRad = angleRad + 0.9
            eye.lookFrom(
                x,
                ground + WALK.eyeM,
                z,
                middle + Math.cos(lookRad) * WALK.radiusM,
                ground + 0.4,
                middle + Math.sin(lookRad) * WALK.radiusM,
            )
            // Changed chunks first: a new mesh for each, sent across in full.
            uploaded.fill(0)
            let changed = false
            for (let chunk = 0; chunk < CHUNK_COUNT; chunk++) {
                if (dirty[chunk] === 1) {
                    dirty[chunk] = 0
                    const faces = world.mesh(chunk)
                    uploaded[chunk] = 1
                    report.uploads += 1
                    report.uploadBytes += faces * FACE_BYTES
                    changed = true
                }
            }
            if (changed) {
                rebuildBoxes()
            }
            // One box test a chunk, then nearest first: near chunks fill the depth buffer early, so the pixels of
            // far ones behind them fail the depth test before their program runs.
            let length = 0
            for (let chunk = 0; chunk < CHUNK_COUNT; chunk++) {
                const cx = (chunk % CHUNKS_ACROSS) * CHUNK + CHUNK / 2
                const cz = Math.floor(chunk / CHUNKS_ACROSS) * CHUNK + CHUNK / 2
                const seen = boxInFrustum(eye.planes, cx, WORLD.up / 2, cz, CHUNK / 2, WORLD.up / 2, CHUNK / 2)
                fate[chunk] = seen ? FATE_DRAWN : FATE_OFF_SCREEN
                tallyFate(report, fate[chunk] ?? FATE_OFF_SCREEN)
                if (!seen) {
                    continue
                }
                const key = Math.hypot(cx - eye.x, cz - eye.z)
                let at = length++
                while (at > 0 && (listKey[at - 1] ?? 0) > key) {
                    list[at] = list[at - 1] ?? 0
                    listKey[at] = listKey[at - 1] ?? 0
                    at -= 1
                }
                list[at] = chunk
                listKey[at] = key
            }
            game.listLength = length
            report.drawCalls = length
            report.bytes = length * MATRIX_BYTES + report.uploadBytes
            game.viewLength = eye.writeLines(game.view, 14)
        },

        draw(picture, upTo, tally) {
            clearToSky(picture, SKY_TOP, SKY_LOW)
            for (let entry = 0; entry < Math.min(upTo, game.listLength); entry++) {
                const chunk = list[entry] ?? 0
                const faces = world.faces[chunk]
                const dirs = world.faceDir[chunk]
                const kinds = world.faceKind[chunk]
                if (faces === undefined || dirs === undefined || kinds === undefined) {
                    continue
                }
                for (let face = 0; face < (world.faceCount[chunk] ?? 0); face++) {
                    const box = BOX_FACES[dirs[face] ?? 0] ?? BOX_FACES[0]
                    const [nx, ny, nz] = box.normal
                    const at = face * 12
                    // Facing away from the eye: skipped before any work.
                    const toEye =
                        nx * (eye.x - (faces[at] ?? 0)) +
                        ny * (eye.y - (faces[at + 1] ?? 0)) +
                        nz * (eye.z - (faces[at + 2] ?? 0))
                    if (toEye <= 0) {
                        continue
                    }
                    const paint = PAINT[kinds[face] ?? 0] ?? PAINT[0]
                    const color = paint === undefined ? SKY_LOW : ny > 0 ? paint[0] : paint[1]
                    // Each block a shade lighter or darker than its neighbors, so blocks read as blocks.
                    const corner = (faces[at] ?? 0) * 7 + (faces[at + 1] ?? 0) * 131 + (faces[at + 2] ?? 0) * 13
                    const tint = 0.88 + 0.24 * hashToFloat(hashCell(dirs[face] ?? 0, Math.floor(corner), 3))
                    faceColor[0] = color[0] * tint
                    faceColor[1] = color[1] * tint
                    faceColor[2] = color[2] * tint
                    drawFace(picture, eye, faces, at, box.normal, faceColor, HAZE, tally)
                }
            }
        },
    }
    return game
}
