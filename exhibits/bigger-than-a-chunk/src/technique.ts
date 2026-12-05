/**
 * E6.16 Bigger Than a Chunk: things larger than one chunk, in a world made one chunk at a time.
 *
 * E3.6's chunks are made alone: any chunk, at any time, in any order, on any thread, from nothing but the seed
 * and where it is. That is what lets them be streamed like files, and it is a problem the moment the world
 * holds something larger than a chunk. A viaduct five chunks long is in five chunks, which are made at five
 * different times, perhaps by three workers, perhaps never all at once. No chunk can build it and hand the rest
 * to its neighbors, because there are no neighbors: only the function.
 *
 * So the structure is not built. It is decided, on a coarser grid, by a function every chunk can ask:
 *
 *   anchorOf         one region of the coarse grid -> the structure it holds, if any: what, where, how big
 *   ringFor          how many regions round its own a chunk must ask, to miss nothing that could reach it
 *   reaching         the structures whose boxes overlap one chunk
 *   claims           is this block part of this structure? A function of position, like the terrain
 *   buildStructures  write into one chunk the part of every reaching structure that lies in it
 *
 * Every chunk a structure touches asks the same question and gets the same answer, so the parts meet exactly,
 * whichever is made first. Nothing is remembered between chunks and nothing is sent.
 *
 * A note on `!`: TypeScript cannot prove an array index is in range, so reads are marked with `!`. It means
 * "this index exists" and costs nothing at run time.
 */
import { CHUNK, MASONRY, hashCell, paddedIndex, surfaceHeight } from '@cutaway/core'

/** A region of the coarse grid is this many chunks on a side: 96 blocks. One structure at most stands in each. */
export const REGION_CHUNKS = 3
export const REGION_M = REGION_CHUNKS * CHUNK
/** A structure's anchor keeps this far inside its region, so that two anchors are never side by side. */
const ANCHOR_MARGIN_M = 12
/** The world is two chunks tall; nothing is built above it. */
const WORLD_TOP = 2 * CHUNK

export const TOWER = 0
export const KEEP = 1
export const VIADUCT = 2
export const KIND_NAME = ['tower', 'keep', 'viaduct'] as const

/** Foundations go this far below the anchor's ground, so that a wall on a slope does not hang in the air. */
const FOUNDATION = 8
/** A viaduct's deck is this far above the ground at its anchor, and its piers go down to this height. */
const DECK_ABOVE = 11
const PIER_FLOOR = 12
/** Blocks from one pier to the next. A pier is two blocks thick. */
const PIER_EVERY = 8

/** One structure, as its region describes it. Everything about it follows from the seed and the region. */
export interface Structure {
    /** The region that holds its anchor. Together they are its name. */
    regionX: number
    regionZ: number
    kind: number
    /** The anchor: a block of the world. The structure stands on the ground here, at height `baseY`. */
    anchorX: number
    anchorZ: number
    baseY: number
    /** Half its size along x and z, in blocks: the anchor's own block, and this many each way. */
    halfX: number
    halfZ: number
    /** How tall it stands above `baseY`. */
    height: number
    /** A seed of its own, for the details. */
    seed: number
}

export function createStructure(): Structure {
    return {
        regionX: 0,
        regionZ: 0,
        kind: TOWER,
        anchorX: 0,
        anchorZ: 0,
        baseY: 0,
        halfX: 0,
        halfZ: 0,
        height: 0,
        seed: 0,
    }
}

/**
 * Step 1. What stands in a region? Hash the region, and read the answer out of the hash: whether there is a
 * structure at all, which kind, where in the region its anchor is, which way it runs and how long it is.
 *
 * `largestChunks` is the play slider: the longest a viaduct may be, in chunks. The height comes from the terrain
 * function at the anchor, one point that every chunk can ask about, so every chunk agrees how high the thing
 * stands, including chunks whose own ground is far above or below it.
 *
 * Writes into `out` and returns true, or returns false for an empty region.
 */
export function anchorOf(
    seed: number,
    regionX: number,
    regionZ: number,
    largestChunks: number,
    out: Structure,
): boolean {
    const h = hashCell(seed + 8601, regionX, regionZ)
    // Three regions in four hold something.
    if (h % 4 === 0) {
        return false
    }
    const room = REGION_M - 2 * ANCHOR_MARGIN_M
    out.regionX = regionX
    out.regionZ = regionZ
    out.anchorX = regionX * REGION_M + ANCHOR_MARGIN_M + ((h >>> 4) % room)
    out.anchorZ = regionZ * REGION_M + ANCHOR_MARGIN_M + ((h >>> 12) % room)
    out.baseY = surfaceHeight(seed, out.anchorX, out.anchorZ)
    out.seed = hashCell(seed + 8602, regionX, regionZ)
    const pick = (h >>> 20) % 10
    const size = out.seed % 4
    if (pick < 3) {
        out.kind = TOWER
        out.halfX = 3 + (size % 2)
        out.halfZ = out.halfX
        out.height = 16 + size * 2
    } else if (pick < 6) {
        out.kind = KEEP
        out.halfX = 11 + size
        out.halfZ = out.halfX
        out.height = 13
    } else {
        out.kind = VIADUCT
        // Between two chunks long and the longest allowed, along x or along z.
        const longest = Math.max(2, largestChunks)
        const half = ((2 + ((out.seed >>> 4) % (longest - 1))) * CHUNK) / 2
        const alongX = (h >>> 28) % 2 === 0
        out.halfX = alongX ? half : 1
        out.halfZ = alongX ? 1 : half
        out.height = DECK_ABOVE + 2
    }
    // Nothing is taller than the world.
    out.height = Math.min(out.height, WORLD_TOP - 1 - out.baseY)
    return true
}

/**
 * Step 2. How far must a chunk ask? A chunk lies inside one region. A structure anchored just outside the ring,
 * `ring + 1` regions away, has `ring` whole regions and its own margin between it and the chunk; so if no
 * structure reaches further than `ring` regions from its anchor, asking the regions within `ring` of the chunk's
 * own misses nothing.
 *
 * One ring is nine regions, two is twenty-five. This is the price of a larger structure: every chunk asks more
 * regions, whether or not anything answers.
 */
export function ringFor(largestChunks: number): number {
    const longestHalfM = (Math.max(2, largestChunks) * CHUNK) / 2
    return Math.max(1, Math.ceil(longestHalfM / REGION_M))
}

/** Does the structure's box overlap the square of blocks from (x0, z0) to (x1, z1), ends included? */
export function overlaps(s: Structure, x0: number, z0: number, x1: number, z1: number): boolean {
    return (
        s.anchorX + s.halfX >= x0 && s.anchorX - s.halfX <= x1 && s.anchorZ + s.halfZ >= z0 && s.anchorZ - s.halfZ <= z1
    )
}

/**
 * Step 3. Which structures reach chunk (cx, cz)? Ask every region in the ring, and keep each structure whose
 * box overlaps the chunk. The chunk's border counts as part of it (one block beyond each side), because the
 * mesher needs to know what stands there to know which of the chunk's own faces are hidden.
 *
 * Fills `out` from the start and returns how many. `out` must hold a structure for every region in the ring.
 */
export function reaching(
    seed: number,
    cx: number,
    cz: number,
    largestChunks: number,
    ring: number,
    out: Structure[],
): number {
    const regionX = Math.floor(cx / REGION_CHUNKS)
    const regionZ = Math.floor(cz / REGION_CHUNKS)
    const x0 = cx * CHUNK - 1
    const z0 = cz * CHUNK - 1
    let count = 0
    for (let rz = regionZ - ring; rz <= regionZ + ring; rz++) {
        for (let rx = regionX - ring; rx <= regionX + ring; rx++) {
            const s = out[count]!
            if (anchorOf(seed, rx, rz, largestChunks, s) && overlaps(s, x0, z0, x0 + CHUNK + 1, z0 + CHUNK + 1)) {
                count += 1
            }
        }
    }
    return count
}

/** Scratch for `reaching`: one structure for each region of the widest ring. */
export function createReach(): Structure[] {
    return Array.from({ length: 25 }, createStructure)
}

/**
 * Step 4. Is block (x, y, z) of the world part of this structure? Like the terrain, a structure is a function of
 * position: it is never stored anywhere whole. Each chunk asks about its own blocks and gets its own part.
 */
export function claims(s: Structure, x: number, y: number, z: number): boolean {
    const dx = Math.abs(x - s.anchorX)
    const dz = Math.abs(z - s.anchorZ)
    const up = y - s.baseY
    if (dx > s.halfX || dz > s.halfZ || up >= s.height) {
        return false
    }
    if (s.kind === TOWER) {
        return towerClaims(s, dx, dz, up)
    }
    if (s.kind === KEEP) {
        return keepClaims(s, x - s.anchorX, z - s.anchorZ, up)
    }
    return s.halfX > s.halfZ ? viaductClaims(s, x - s.anchorX, dz, y) : viaductClaims(s, z - s.anchorZ, dx, y)
}

/** A square tower, a block wider at the top, with a notched parapet. */
function towerClaims(s: Structure, dx: number, dz: number, up: number): boolean {
    const edge = Math.max(dx, dz)
    if (up < -FOUNDATION) {
        return false
    }
    if (up < s.height - 4) {
        return edge < s.halfX
    }
    if (up < s.height - 1) {
        return true
    }
    // The top row: every other block of the rim.
    return edge === s.halfX && (dx + dz) % 2 === 0
}

/** Four walls with a tower at each corner, a gate in one wall, and a tower of its own in the middle. */
function keepClaims(s: Structure, offX: number, offZ: number, up: number): boolean {
    const dx = Math.abs(offX)
    const dz = Math.abs(offZ)
    const edge = Math.max(dx, dz)
    const half = s.halfX
    if (up < -FOUNDATION) {
        return false
    }
    // The corner towers stand the full height.
    if (dx >= half - 3 && dz >= half - 3) {
        return up < s.height - 1 || (dx + dz) % 2 === 0
    }
    // The middle tower is as tall, and thinner.
    if (edge <= 3) {
        return up < s.height - 1 || (edge === 3 && (dx + dz) % 2 === 0)
    }
    // The walls: two blocks thick, a little inside the box, and lower. The gate is a gap in the +z wall.
    const wallTop = s.height - 6
    if (edge < half - 2 || edge > half - 1 || up > wallTop) {
        return false
    }
    if (offZ > 0 && dx <= 1 && up >= 0 && up < 5) {
        return false
    }
    return up < wallTop || (edge === half - 1 && (dx + dz) % 2 === 0)
}

/**
 * A viaduct: a deck three blocks wide with a wall along each side, on piers. `along` is the distance from the
 * anchor down its length and `across` the distance from its middle line. The piers go down to a fixed height,
 * not to the ground under them: the ground is the terrain's business, and whatever a pier passes through below
 * the surface is never seen.
 */
function viaductClaims(s: Structure, along: number, across: number, y: number): boolean {
    const deck = s.baseY + s.height - 2
    if (y === deck + 1) {
        return across === 1
    }
    if (y === deck) {
        return true
    }
    if (y < PIER_FLOOR) {
        return false
    }
    // Where in the span from one pier to the next: 0 and 1 are the pier.
    const inSpan = ((along % PIER_EVERY) + PIER_EVERY) % PIER_EVERY
    if (inSpan < 2) {
        return true
    }
    // The arch: under the deck, stepping down towards each pier.
    const fromPier = Math.min(inSpan - 1, PIER_EVERY - inSpan)
    return deck - y <= 3 - fromPier
}

/**
 * Step 5. Write one structure's part of voxel chunk (cx, cy, cz) into the chunk's padded blocks. Only the blocks
 * where the structure's box and the chunk overlap are visited. Returns how many of the chunk's own blocks (not
 * its border) were written, which is what the tests add up.
 *
 * `border` is whether the border is written too. It always should be: see `buildStructures` for when it is not.
 */
export function writeStructure(
    s: Structure,
    cx: number,
    cy: number,
    cz: number,
    blocks: Uint8Array,
    border: boolean,
): number {
    const pad = border ? 1 : 0
    const originX = cx * CHUNK
    const originY = cy * CHUNK
    const originZ = cz * CHUNK
    const x0 = Math.max(-pad, s.anchorX - s.halfX - originX)
    const x1 = Math.min(CHUNK - 1 + pad, s.anchorX + s.halfX - originX)
    const z0 = Math.max(-pad, s.anchorZ - s.halfZ - originZ)
    const z1 = Math.min(CHUNK - 1 + pad, s.anchorZ + s.halfZ - originZ)
    const y0 = Math.max(-pad, 0 - originY)
    const y1 = Math.min(CHUNK - 1 + pad, s.baseY + s.height - 1 - originY)
    let own = 0
    for (let y = y0; y <= y1; y++) {
        for (let z = z0; z <= z1; z++) {
            for (let x = x0; x <= x1; x++) {
                if (!claims(s, originX + x, originY + y, originZ + z)) {
                    continue
                }
                blocks[paddedIndex(x, y, z)] = MASONRY
                if (x >= 0 && x < CHUNK && y >= 0 && y < CHUNK && z >= 0 && z < CHUNK) {
                    own += 1
                }
            }
        }
    }
    return own
}

export interface BuildSettings {
    /** The longest a viaduct may be, in chunks. */
    readonly largestChunks: number
    /**
     * The break-it switch, on: a structure is built by the chunk that holds its anchor and by no other, as
     * though a chunk could finish what it starts. It cannot. Its blocks end at its own edge, and the chunks
     * beyond know nothing of it.
     */
    readonly onArrival: boolean
}

/**
 * The whole technique, for one voxel chunk: ask the ring, and write every structure that reaches. This is what
 * E3.6's generator calls between filling a chunk with terrain and finding its surface.
 */
export function buildStructures(
    seed: number,
    settings: BuildSettings,
    cx: number,
    cy: number,
    cz: number,
    blocks: Uint8Array,
    reach: Structure[],
): number {
    const ring = ringFor(settings.largestChunks)
    const count = reaching(seed, cx, cz, settings.largestChunks, ring, reach)
    let own = 0
    for (let n = 0; n < count; n++) {
        const s = reach[n]!
        if (!settings.onArrival) {
            own += writeStructure(s, cx, cy, cz, blocks, true)
        } else if (holdsAnchor(s, cx, cz)) {
            // Break it. The chunk that holds the anchor builds what it can reach: its own blocks, and no border,
            // because the chunk next door will not build its side.
            own += writeStructure(s, cx, cy, cz, blocks, false)
        }
    }
    return own
}

export function holdsAnchor(s: Structure, cx: number, cz: number): boolean {
    return Math.floor(s.anchorX / CHUNK) === cx && Math.floor(s.anchorZ / CHUNK) === cz
}

/** Is a structure in more than one chunk? Those are the ones that building on arrival cuts. */
export function spansChunks(s: Structure): boolean {
    return (
        Math.floor((s.anchorX - s.halfX) / CHUNK) !== Math.floor((s.anchorX + s.halfX) / CHUNK) ||
        Math.floor((s.anchorZ - s.halfZ) / CHUNK) !== Math.floor((s.anchorZ + s.halfZ) / CHUNK)
    )
}

/** How many blocks the structure has, made whole: every block of its box asked about once. For the tests. */
export function countBlocks(s: Structure): number {
    let count = 0
    for (let y = 0; y < s.baseY + s.height; y++) {
        for (let z = s.anchorZ - s.halfZ; z <= s.anchorZ + s.halfZ; z++) {
            for (let x = s.anchorX - s.halfX; x <= s.anchorX + s.halfX; x++) {
                count += claims(s, x, y, z) ? 1 : 0
            }
        }
    }
    return count
}

/**
 * The nearest long viaduct to the world's origin: where the exhibit opens, so that the first thing seen is
 * something no single chunk could have made. Regions are tried in rings outward. Returns false if there is none
 * within three regions, which no seed tried has managed.
 */
export function nearestViaduct(seed: number, largestChunks: number, out: Structure): boolean {
    for (let ring = 0; ring <= 3; ring++) {
        for (let rz = -ring; rz <= ring; rz++) {
            for (let rx = -ring; rx <= ring; rx++) {
                const onRing = Math.max(Math.abs(rx), Math.abs(rz)) === ring
                if (!onRing || !anchorOf(seed, rx, rz, largestChunks, out) || out.kind !== VIADUCT) {
                    continue
                }
                if (Math.max(out.halfX, out.halfZ) >= 1.5 * CHUNK) {
                    return true
                }
            }
        }
    }
    return false
}
