import { createRng } from './rng.ts'
import type { Rng } from './rng.ts'
import { TOWN_KINDS } from './town.ts'
import type { LoosePlacement } from './town.ts'

/**
 * The streamed world: a seeded generator that makes one chunk at a time.
 *
 * Every chunk is a self-contained city tile with half a street along each edge, so any chunk
 * fits beside any other. That is what lets the world wrap: chunk (cx, cz) is generated from
 * its coordinates modulo the world's size, and the seam is just another street.
 *
 * Distances are in kit units (a building lot is about two units wide).
 */
export const WORLD_KINDS = [...TOWN_KINDS, 'car_sedan', 'car_taxi'] as const

export type WorldKind = (typeof WORLD_KINDS)[number]

export interface WorldSpec {
    readonly seed: number
    /** The world is `sizeChunks` x `sizeChunks` and wraps at its edges. */
    readonly sizeChunks: number
    readonly chunkSizeM: number
}

/** The world the streaming exhibits share. Its size and the reason it wraps are in D22. */
export const WORLD: WorldSpec = { seed: 12, sizeChunks: 32, chunkSizeM: 24 }

export const DISTRICTS = ['park', 'residential', 'downtown', 'industrial'] as const

/** Street geometry inside a chunk. The ground shader paints from the same numbers. */
export const WORLD_STREET = {
    /** Half the width of the street that runs along each chunk edge. */
    halfWidthM: 1.25,
    /** Width of the alley that splits a chunk's interior into two blocks. */
    alleyM: 2,
    sidewalkM: 0.5,
} as const

export interface ChunkContent extends LoosePlacement {
    /** Index into `DISTRICTS`. */
    readonly district: number
    readonly count: number
}

const K = {
    watertower: 8,
    streetlight: 9,
    bench: 10,
    dumpster: 11,
    firehydrant: 12,
    bush: 13,
    boxA: 14,
    boxB: 15,
    trashA: 16,
    trashB: 17,
    sedan: 18,
    taxi: 19,
} as const

const LOT = 2.2
const LOTS_PER_ROW = 9
const HALF_PI = Math.PI / 2
const TAU = Math.PI * 2

function hash2(seed: number, x: number, z: number): number {
    let h = Math.imul(x ^ seed, 0x27d4eb2d) ^ Math.imul(z + seed, 0x165667b1)
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function wrap(c: number, size: number): number {
    return ((c % size) + size) % size
}

/**
 * Which district a chunk belongs to. Smooth noise on a coarse lattice that itself wraps, so
 * districts form patches a few chunks across and the patches line up across the seam.
 */
export function districtAt(spec: WorldSpec, cx: number, cz: number): number {
    const cell = 4
    const period = Math.max(1, Math.round(spec.sizeChunks / cell))
    const x = wrap(cx, spec.sizeChunks) / cell
    const z = wrap(cz, spec.sizeChunks) / cell
    const x0 = Math.floor(x)
    const z0 = Math.floor(z)
    const tx = x - x0
    const tz = z - z0
    const sx = tx * tx * (3 - 2 * tx)
    const sz = tz * tz * (3 - 2 * tz)
    const at = (ix: number, iz: number): number => hash2(spec.seed, wrap(ix, period), wrap(iz, period))
    const top = at(x0, z0) * (1 - sx) + at(x0 + 1, z0) * sx
    const bottom = at(x0, z0 + 1) * (1 - sx) + at(x0 + 1, z0 + 1) * sx
    const value = top * (1 - sz) + bottom * sz
    if (value < 0.36) {
        return 0
    }
    if (value < 0.52) {
        return 1
    }
    if (value < 0.68) {
        return 2
    }
    return 3
}

class Placer implements LoosePlacement {
    x: number[] = []
    z: number[] = []
    yaw: number[] = []
    scale: number[] = []
    kind: number[] = []

    add(kind: number, x: number, z: number, yawRad: number, scale: number): void {
        this.kind.push(kind)
        this.x.push(x)
        this.z.push(z)
        this.yaw.push(yawRad)
        this.scale.push(scale)
    }
}

/** What stands on one building lot, by district. */
function placeLot(out: Placer, rng: Rng, district: number, x: number, z: number, facing: number) {
    const roll = rng.next()
    if (district === 2) {
        // Downtown: dense, and the tall kinds (E to H) are common.
        if (roll < 0.3) {
            out.add(2 + rng.int(6), x, z, facing, rng.range(0.94, 1.06))
        } else if (roll < 0.4) {
            out.add(K.bush, x, z, rng.range(0, TAU), rng.range(1.6, 2.4))
        }
    } else if (district === 1) {
        // Residential: small houses with a hedge or two in the gaps.
        if (roll < 0.2) {
            out.add(rng.int(4), x, z, facing, rng.range(0.9, 1.02))
        } else if (roll < 0.62) {
            out.add(K.bush, x - 0.5, z + rng.range(-0.4, 0.4), rng.range(0, TAU), rng.range(1.4, 2.6))
            if (rng.chance(0.5)) {
                out.add(K.bush, x + 0.5, z, rng.range(0, TAU), rng.range(1.2, 2))
            }
        } else if (roll < 0.7) {
            out.add(K.bench, x, z, facing + HALF_PI, 1.2)
        }
    } else if (district === 0) {
        // Park: trees (the kit's one bush, scaled up), benches, the odd pavilion.
        if (roll < 0.5) {
            out.add(K.bush, x, z, rng.range(0, TAU), rng.range(2, 4.2))
        } else if (roll < 0.58) {
            out.add(K.bench, x, z, rng.range(0, TAU), 1.3)
        } else if (roll < 0.61) {
            out.add(rng.int(2), x, z, facing, 0.9)
        }
    } else if (roll < 0.14) {
        // Industrial, from here down: sheds, water towers and stacks of crates.
        out.add(1 + rng.int(3), x, z, facing, rng.range(0.95, 1.1))
    } else if (roll < 0.34) {
        out.add(K.watertower, x, z, rng.range(0, TAU), rng.range(1.5, 2.3))
    } else if (roll < 0.6) {
        const crates = 2 + rng.int(4)
        for (let i = 0; i < crates; i++) {
            const kind = rng.chance(0.5) ? K.boxA : K.boxB
            out.add(kind, x + rng.range(-0.7, 0.7), z + rng.range(-0.7, 0.7), rng.range(0, TAU), 1.8)
        }
    } else if (roll < 0.68) {
        out.add(K.dumpster, x, z, facing, 1.1)
    }
}

/** Small things between the two rows of lots: the life of a block. */
function placeYard(out: Placer, rng: Rng, district: number, x0: number, z0: number, w: number) {
    const depth = 3.6
    const count = [10, 7, 4, 6][district] ?? 4
    for (let i = 0; i < count; i++) {
        const x = x0 + rng.range(0.6, w - 0.6)
        const z = z0 + rng.range(0.2, depth - 0.2)
        const roll = rng.next()
        const yaw = rng.range(0, TAU)
        if (district === 0 || roll < 0.45) {
            out.add(K.bush, x, z, yaw, rng.range(1, 2.2))
        } else if (roll < 0.65) {
            out.add(K.boxA, x, z, yaw, rng.range(0.9, 1.5))
        } else if (roll < 0.8) {
            out.add(K.boxB, x, z, yaw, rng.range(0.9, 1.5))
        } else if (roll < 0.9) {
            out.add(K.trashA, x, z, yaw, rng.range(1, 1.6))
        } else {
            out.add(K.trashB, x, z, yaw, rng.range(2, 3))
        }
    }
}

/**
 * Generate chunk (cx, cz). Positions are local to the chunk: x and z in [0, chunkSizeM).
 * The same seed and coordinates always give the same chunk, on any machine.
 */
export function generateChunk(spec: WorldSpec, cx: number, cz: number): ChunkContent {
    const wx = wrap(cx, spec.sizeChunks)
    const wz = wrap(cz, spec.sizeChunks)
    const rng = createRng(spec.seed).fork(`chunk ${wx} ${wz}`)
    const district = districtAt(spec, wx, wz)
    const out = new Placer()
    const size = spec.chunkSizeM
    const edge = WORLD_STREET.halfWidthM
    const walk = WORLD_STREET.sidewalkM
    const blockW = size - edge * 2
    const blockD = (blockW - WORLD_STREET.alleyM) / 2
    const lotsX0 = edge + (blockW - LOTS_PER_ROW * LOT) / 2

    for (let block = 0; block < 2; block++) {
        const z0 = edge + block * (blockD + WORLD_STREET.alleyM)
        const frontZ = z0 + walk + LOT / 2
        const backZ = z0 + blockD - walk - LOT / 2
        for (let lot = 0; lot < LOTS_PER_ROW; lot++) {
            const x = lotsX0 + (lot + 0.5) * LOT
            placeLot(out, rng, district, x, frontZ, Math.PI)
            placeLot(out, rng, district, x, backZ, 0)
        }
        placeYard(out, rng, district, edge, frontZ + LOT / 2 + 0.3, blockW)

        // Street furniture on the sidewalk that faces the street (not the alley).
        const kerbZ = block === 0 ? z0 + walk * 0.4 : z0 + blockD - walk * 0.4
        const lampYaw = block === 0 ? HALF_PI : -HALF_PI
        for (let i = 0; i < 3; i++) {
            out.add(K.streetlight, edge + ((i + 0.5) / 3) * blockW, kerbZ, lampYaw, 1.15)
        }
        out.add(K.firehydrant, edge + rng.range(1, blockW - 1), kerbZ, rng.range(0, TAU), 1)
        if (district !== 3 && rng.chance(0.7)) {
            out.add(K.bench, edge + rng.range(2, blockW - 2), kerbZ, block === 0 ? 0 : Math.PI, 1.1)
        }
    }
    // The alley gets the bins.
    const alleyZ = edge + blockD + WORLD_STREET.alleyM / 2
    out.add(K.dumpster, edge + rng.range(2, blockW - 2), alleyZ + 0.5, HALF_PI, 1)
    if (rng.chance(0.5)) {
        out.add(K.trashB, edge + rng.range(2, blockW - 2), alleyZ, 0, 2.5)
    }

    // Parked cars on this chunk's half of the streets along its low-x and low-z edges.
    const cars = [0, 1, 2, 1][district] ?? 1
    for (let i = 0; i < cars; i++) {
        if (!rng.chance(0.5)) {
            continue
        }
        const kind = rng.chance(0.25) ? K.taxi : K.sedan
        const along = edge + 1.5 + rng.next() * (blockW - 3)
        if (rng.chance(0.5)) {
            out.add(kind, along, edge * 0.62, rng.chance(0.5) ? HALF_PI : -HALF_PI, 1.5)
        } else {
            out.add(kind, edge * 0.62, along, rng.chance(0.5) ? 0 : Math.PI, 1.5)
        }
    }

    return {
        district,
        count: out.kind.length,
        x: out.x,
        z: out.z,
        yaw: out.yaw,
        scale: out.scale,
        kind: out.kind,
    }
}
