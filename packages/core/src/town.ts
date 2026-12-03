import { createRng } from './rng.ts'
import type { Rng } from './rng.ts'

/**
 * Seeded world scatter: a function from a seed to tens of thousands of placed objects.
 * The same seed and count always give the same town, on any machine.
 *
 * Distances are in kit units (one building lot is about two units wide).
 */

/** Model names from the art kit that the scatter knows how to place. */
export const TOWN_KINDS = [
    'building_A_withoutBase',
    'building_B_withoutBase',
    'building_C_withoutBase',
    'building_D_withoutBase',
    'building_E_withoutBase',
    'building_F_withoutBase',
    'building_G_withoutBase',
    'building_H_withoutBase',
    'watertower',
    'streetlight',
    'bench',
    'dumpster',
    'firehydrant',
    'bush',
    'box_A',
    'box_B',
    'trash_A',
    'trash_B',
] as const

export type TownKind = (typeof TOWN_KINDS)[number]

const BUILDING_KINDS = 8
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
} as const

export interface TownLayout {
    readonly blocksX: number
    readonly blocksZ: number
    /** Distance from one block's corner to the next block's, street included. */
    readonly pitchX: number
    readonly pitchZ: number
    /** Block size including its sidewalk. */
    readonly blockW: number
    readonly blockD: number
    readonly sidewalkW: number
    readonly streetW: number
    /** World position of block (0, 0)'s minimum corner. The town is centered on the origin. */
    readonly originX: number
    readonly originZ: number
}

/** Objects standing on the ground, sorted by kind so each kind is one contiguous run. */
export interface Placement {
    readonly count: number
    readonly x: Float32Array
    readonly z: Float32Array
    readonly yawRad: Float32Array
    readonly scale: Float32Array
    readonly kind: Uint8Array
    /** `kindStart[k]..kindStart[k + 1]` is the run of objects of kind k. */
    readonly kindStart: Uint32Array
}

export interface Town extends Placement {
    readonly seed: number
    readonly layout: TownLayout
}

/** A scratch list of placed objects, turned into a sorted `Placement` by `sortByKind`. */
export interface LoosePlacement {
    readonly x: number[]
    readonly z: number[]
    readonly yaw: number[]
    readonly scale: number[]
    readonly kind: number[]
}

/**
 * Counting sort by kind. The culling loop and the renderer both want one run per kind, and
 * a stable sort keeps the result independent of the JS engine.
 */
export function sortByKind(loose: LoosePlacement, kinds: number, count: number): Placement {
    const kindStart = new Uint32Array(kinds + 1)
    for (let i = 0; i < count; i++) {
        const k = (loose.kind[i] ?? 0) + 1
        kindStart[k] = (kindStart[k] ?? 0) + 1
    }
    for (let k = 0; k < kinds; k++) {
        kindStart[k + 1] = (kindStart[k + 1] ?? 0) + (kindStart[k] ?? 0)
    }
    const cursor = kindStart.slice(0, kinds)
    const out = {
        count,
        x: new Float32Array(count),
        z: new Float32Array(count),
        yawRad: new Float32Array(count),
        scale: new Float32Array(count),
        kind: new Uint8Array(count),
        kindStart,
    }
    for (let i = 0; i < count; i++) {
        const k = loose.kind[i] ?? 0
        const at = cursor[k] ?? 0
        cursor[k] = at + 1
        out.x[at] = loose.x[i] ?? 0
        out.z[at] = loose.z[i] ?? 0
        out.yawRad[at] = loose.yaw[i] ?? 0
        out.scale[at] = loose.scale[i] ?? 1
        out.kind[at] = k
    }
    return out
}

const LOT = 2.2
const LOTS_X = 4
const LOTS_Z = 2
const SIDEWALK_W = 0.55
const STREET_W = 2
/** Roughly how many objects one block holds. Sets how many blocks a given count needs. */
const OBJECTS_PER_BLOCK = 125

export function townLayout(count: number): TownLayout {
    const blockW = LOTS_X * LOT + SIDEWALK_W * 2
    const blockD = LOTS_Z * LOT + SIDEWALK_W * 2
    const pitchX = blockW + STREET_W
    const pitchZ = blockD + STREET_W
    const blocks = Math.max(1, Math.round(count / OBJECTS_PER_BLOCK))
    // Pick a grid whose footprint is close to square.
    const blocksX = Math.max(1, Math.round(Math.sqrt((blocks * pitchZ) / pitchX)))
    const blocksZ = Math.max(1, Math.ceil(blocks / blocksX))
    return {
        blocksX,
        blocksZ,
        pitchX,
        pitchZ,
        blockW,
        blockD,
        sidewalkW: SIDEWALK_W,
        streetW: STREET_W,
        originX: -(blocksX * pitchX - STREET_W) / 2,
        originZ: -(blocksZ * pitchZ - STREET_W) / 2,
    }
}

/** Center line of the street that runs along Z after block column `column` (-1 is the west edge). */
export function streetCenterX(layout: TownLayout, column: number): number {
    return layout.originX + column * layout.pitchX + layout.blockW + layout.streetW / 2
}

/** Center line of the street that runs along X after block row `row`. */
export function streetCenterZ(layout: TownLayout, row: number): number {
    return layout.originZ + row * layout.pitchZ + layout.blockD + layout.streetW / 2
}

/** Growable scratch list used only while generating. */
class Placer {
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

const HALF_PI = Math.PI / 2

/** Buildings, yards and street furniture for one block. */
function placeBlock(out: Placer, rng: Rng, x0: number, z0: number, layout: TownLayout): void {
    const lotsX0 = x0 + SIDEWALK_W
    const lotsZ0 = z0 + SIDEWALK_W

    for (let lz = 0; lz < LOTS_Z; lz++) {
        for (let lx = 0; lx < LOTS_X; lx++) {
            const cx = lotsX0 + (lx + 0.5) * LOT
            const cz = lotsZ0 + (lz + 0.5) * LOT
            // Front doors face the nearest street.
            const facing = lz === 0 ? Math.PI : 0
            if (rng.chance(0.82)) {
                out.add(rng.int(BUILDING_KINDS), cx, cz, facing, rng.range(0.92, 1.04))
            } else if (rng.chance(0.45)) {
                out.add(K.watertower, cx, cz, rng.range(0, Math.PI * 2), rng.range(1.4, 1.9))
                out.add(K.dumpster, cx + 0.6, cz - 0.6, rng.range(0, Math.PI * 2), 1)
            } else {
                // A pocket park: a hedge ring with benches inside.
                const ring = 10
                for (let i = 0; i < ring; i++) {
                    const a = (i / ring) * Math.PI * 2
                    const r = LOT * 0.4
                    out.add(K.bush, cx + Math.cos(a) * r, cz + Math.sin(a) * r, a, rng.range(0.8, 1.2))
                }
                out.add(K.bench, cx - 0.3, cz, HALF_PI, 1.2)
                out.add(K.bench, cx + 0.3, cz, -HALF_PI, 1.2)
            }
        }
    }

    // Street furniture on the sidewalk ring.
    const w = layout.blockW
    const d = layout.blockD
    const inset = SIDEWALK_W * 0.35
    for (let i = 0; i < 4; i++) {
        const t = (i + 0.5) / 4
        out.add(K.streetlight, x0 + t * w, z0 + inset, HALF_PI, 1)
        out.add(K.streetlight, x0 + t * w, z0 + d - inset, -HALF_PI, 1)
    }
    out.add(K.streetlight, x0 + inset, z0 + d / 2, Math.PI, 1)
    out.add(K.streetlight, x0 + w - inset, z0 + d / 2, 0, 1)
    out.add(K.firehydrant, x0 + inset + 0.2, z0 + inset + 0.2, rng.range(0, 6.28), 1)
    out.add(K.bench, x0 + w * rng.range(0.2, 0.8), z0 + inset * 1.2, 0, 1)
    out.add(K.bench, x0 + w * rng.range(0.2, 0.8), z0 + d - inset * 1.2, Math.PI, 1)
    out.add(K.dumpster, x0 + w - 0.5, z0 + d - inset * 1.4, 0, 0.8)
}

/** One piece of small clutter somewhere on a random block's sidewalk ring. */
function placeClutter(out: Placer, rng: Rng, layout: TownLayout): void {
    const bx = rng.int(layout.blocksX)
    const bz = rng.int(layout.blocksZ)
    const x0 = layout.originX + bx * layout.pitchX
    const z0 = layout.originZ + bz * layout.pitchZ
    const along = rng.next()
    const across = rng.range(0.08, 0.92) * SIDEWALK_W
    const side = rng.int(4)
    let x: number
    let z: number
    if (side === 0) {
        x = x0 + along * layout.blockW
        z = z0 + across
    } else if (side === 1) {
        x = x0 + along * layout.blockW
        z = z0 + layout.blockD - across
    } else if (side === 2) {
        x = x0 + across
        z = z0 + along * layout.blockD
    } else {
        x = x0 + layout.blockW - across
        z = z0 + along * layout.blockD
    }
    const roll = rng.next()
    const yaw = rng.range(0, Math.PI * 2)
    // Hedges are the bulk: cheap to draw and they sway, which keeps the street alive.
    if (roll < 0.5) {
        out.add(K.bush, x, z, yaw, rng.range(0.55, 0.95))
    } else if (roll < 0.68) {
        out.add(K.boxA, x, z, yaw, rng.range(0.6, 1))
    } else if (roll < 0.84) {
        out.add(K.boxB, x, z, yaw, rng.range(0.6, 1))
    } else if (roll < 0.92) {
        out.add(K.trashA, x, z, yaw, rng.range(0.9, 1.4))
    } else {
        out.add(K.trashB, x, z, yaw, rng.range(2, 3))
    }
}

/** Build a town of exactly `count` objects. */
export function scatterTown(seed: number, count: number): Town {
    const layout = townLayout(count)
    const rng = createRng(seed).fork('town')
    const out = new Placer()

    for (let bz = 0; bz < layout.blocksZ; bz++) {
        for (let bx = 0; bx < layout.blocksX; bx++) {
            placeBlock(out, rng, layout.originX + bx * layout.pitchX, layout.originZ + bz * layout.pitchZ, layout)
        }
    }
    while (out.kind.length < count) {
        placeClutter(out, rng, layout)
    }

    return { seed, layout, ...sortByKind(out, TOWN_KINDS.length, count) }
}

/** A model's local bounding box, as the art kit reports it. */
export interface KindBox {
    readonly min: readonly [number, number, number]
    readonly max: readonly [number, number, number]
}

/**
 * World-space bounding volumes for every object, in the flat layout a culling loop wants.
 * Each object gets both a sphere and an axis-aligned box so the two tests can be compared.
 */
export interface TownBounds {
    readonly count: number
    /** xyz per object: the center shared by the sphere and the box. */
    readonly center: Float32Array
    /** Sphere radius per object. */
    readonly radius: Float32Array
    /** xyz per object: half the box's size along each world axis. */
    readonly half: Float32Array
    /** Height the model must be raised by so that it stands on the ground. */
    readonly groundY: Float32Array
}

export function computeTownBounds(town: Placement, boxes: readonly KindBox[]): TownBounds {
    const n = town.count
    const bounds = {
        count: n,
        center: new Float32Array(n * 3),
        radius: new Float32Array(n),
        half: new Float32Array(n * 3),
        groundY: new Float32Array(n),
    }
    for (let i = 0; i < n; i++) {
        const box = boxes[town.kind[i] ?? 0]
        if (box === undefined) {
            throw new Error(`No box for kind ${town.kind[i]}`)
        }
        const s = town.scale[i] ?? 1
        const yaw = town.yawRad[i] ?? 0
        const cos = Math.cos(yaw)
        const sin = Math.sin(yaw)
        // Local box center and half size, scaled.
        const lx = ((box.min[0] + box.max[0]) / 2) * s
        const ly = ((box.min[1] + box.max[1]) / 2) * s
        const lz = ((box.min[2] + box.max[2]) / 2) * s
        const hx = ((box.max[0] - box.min[0]) / 2) * s
        const hy = ((box.max[1] - box.min[1]) / 2) * s
        const hz = ((box.max[2] - box.min[2]) / 2) * s
        const groundY = -box.min[1] * s
        // Rotate the center about Y (the same rotation the vertex shader applies).
        bounds.center[i * 3] = (town.x[i] ?? 0) + lx * cos + lz * sin
        bounds.center[i * 3 + 1] = groundY + ly
        bounds.center[i * 3 + 2] = (town.z[i] ?? 0) + lz * cos - lx * sin
        // A rotated box's axis-aligned bound: each world axis takes |cos| and |sin| shares.
        bounds.half[i * 3] = hx * Math.abs(cos) + hz * Math.abs(sin)
        bounds.half[i * 3 + 1] = hy
        bounds.half[i * 3 + 2] = hz * Math.abs(cos) + hx * Math.abs(sin)
        bounds.radius[i] = Math.hypot(hx, hy, hz)
        bounds.groundY[i] = groundY
    }
    return bounds
}
