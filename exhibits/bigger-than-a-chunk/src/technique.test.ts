import assert from 'node:assert/strict'
import { test } from 'node:test'

import { CHUNK, MASONRY, PADDED, createColumnScratch, fillChunk, generateColumn, paddedIndex } from '@cutaway/core'

import {
    REGION_M,
    VIADUCT,
    anchorOf,
    buildStructures,
    countBlocks,
    createReach,
    createStructure,
    holdsAnchor,
    overlaps,
    reaching,
    ringFor,
    spansChunks,
    writeStructure,
} from './technique.ts'
import type { BuildSettings, Structure } from './technique.ts'

const SEED = 1
const blocks = new Uint8Array(PADDED ** 3)
const reach = createReach()

/** Every structure anchored in the regions from -span to span, each way. */
function structuresIn(span: number, largestChunks: number): Structure[] {
    const found: Structure[] = []
    for (let rz = -span; rz <= span; rz++) {
        for (let rx = -span; rx <= span; rx++) {
            const s = createStructure()
            if (anchorOf(SEED, rx, rz, largestChunks, s)) {
                found.push(s)
            }
        }
    }
    return found
}

/** The blocks of structure `s` that the chunks round it wrote, each chunk made alone, under `settings`. */
function blocksWritten(s: Structure, settings: BuildSettings): number {
    const ring = ringFor(settings.largestChunks)
    let written = 0
    // Every chunk its box touches, and one more all round: those must write nothing.
    const cx0 = Math.floor((s.anchorX - s.halfX) / CHUNK) - 1
    const cx1 = Math.floor((s.anchorX + s.halfX) / CHUNK) + 1
    const cz0 = Math.floor((s.anchorZ - s.halfZ) / CHUNK) - 1
    const cz1 = Math.floor((s.anchorZ + s.halfZ) / CHUNK) + 1
    for (let cz = cz0; cz <= cz1; cz++) {
        for (let cx = cx0; cx <= cx1; cx++) {
            // Ask as the generator does: the ring of regions, with no knowledge of `s`.
            const count = reaching(SEED, cx, cz, settings.largestChunks, ring, reach)
            const mine = reach.slice(0, count).find((r) => r.regionX === s.regionX && r.regionZ === s.regionZ)
            const inChunk = overlaps(s, cx * CHUNK, cz * CHUNK, cx * CHUNK + CHUNK - 1, cz * CHUNK + CHUNK - 1)
            assert.equal(mine !== undefined || !inChunk, true, 'a chunk the structure is in hears of it')
            if (mine === undefined || (settings.onArrival && !holdsAnchor(mine, cx, cz))) {
                continue
            }
            for (let cy = 0; cy < 2; cy++) {
                blocks.fill(0)
                written += writeStructure(mine, cx, cy, cz, blocks, !settings.onArrival)
            }
        }
    }
    return written
}

test('three regions in four hold a structure, and the same region always holds the same one', () => {
    const found = structuresIn(20, 5)
    assert.ok(found.length > 1681 * 0.7 && found.length < 1681 * 0.8, `${found.length} of 1,681`)
    const again = createStructure()
    for (const s of found) {
        assert.ok(anchorOf(SEED, s.regionX, s.regionZ, 5, again))
        assert.deepEqual(again, s)
        // The anchor is inside its own region.
        assert.equal(Math.floor(s.anchorX / REGION_M), s.regionX)
        assert.equal(Math.floor(s.anchorZ / REGION_M), s.regionZ)
    }
    assert.equal(new Set(found.map((s) => s.kind)).size, 3)
})

test('no structure reaches further than the ring of regions its chunks ask', () => {
    for (let largest = 2; largest <= 10; largest++) {
        const ring = ringFor(largest)
        let longest = 0
        for (const s of structuresIn(12, largest)) {
            assert.ok(Math.max(s.halfX, s.halfZ) <= ring * REGION_M)
            longest = Math.max(longest, s.kind === VIADUCT ? 2 * Math.max(s.halfX, s.halfZ) : 0)
        }
        // The slider's whole range is used: some viaduct is as long as it allows.
        assert.equal(longest, largest * CHUNK, `largest ${largest}`)
    }
    assert.equal(ringFor(5), 1)
    assert.equal(ringFor(6), 1)
    assert.equal(ringFor(7), 2)
    assert.equal(ringFor(10), 2)
})

test('the blocks a structure chunks wrote add up to the structure made whole: none missing, none twice', () => {
    for (const largest of [5, 10]) {
        const found = structuresIn(4, largest)
        let spanning = 0
        for (const s of found) {
            const whole = countBlocks(s)
            assert.ok(whole > 100, `a ${s.kind} of ${whole} blocks`)
            // Each block of the world is one chunk's own, so a sum that matches has none twice.
            assert.equal(blocksWritten(s, { largestChunks: largest, onArrival: false }), whole)
            spanning += spansChunks(s) ? 1 : 0
        }
        assert.ok(spanning > found.length / 2, `${spanning} of ${found.length} are in more than one chunk`)
    }
})

test('build on arrival fails that: every structure in more than one chunk is cut', () => {
    const found = structuresIn(8, 5)
    let cut = 0
    for (const s of found) {
        const whole = countBlocks(s)
        const written = blocksWritten(s, { largestChunks: 5, onArrival: true })
        if (spansChunks(s)) {
            assert.ok(written < whole, `${written} of ${whole}`)
            cut += 1
        } else {
            assert.equal(written, whole)
        }
    }
    assert.equal(found.length, 227)
    assert.equal(cut, 186)
})

test('two chunks agree about the blocks along the edge they share', () => {
    const settings = { largestChunks: 5, onArrival: false }
    const other = new Uint8Array(PADDED ** 3)
    let compared = 0
    for (const s of structuresIn(2, 5)
        .filter((each) => spansChunks(each))
        .slice(0, 8)) {
        // The chunk that holds the anchor, and the one east of it: its border column is the neighbor's first.
        const cx = Math.floor(s.anchorX / CHUNK)
        const cz = Math.floor(s.anchorZ / CHUNK)
        for (let cy = 0; cy < 2; cy++) {
            fillChunk(SEED, cx, cy, cz, blocks)
            buildStructures(SEED, settings, cx, cy, cz, blocks, reach)
            fillChunk(SEED, cx + 1, cy, cz, other)
            buildStructures(SEED, settings, cx + 1, cy, cz, other, reach)
            for (let y = 0; y < CHUNK; y++) {
                for (let z = 0; z < CHUNK; z++) {
                    assert.equal(blocks[paddedIndex(CHUNK, y, z)], other[paddedIndex(0, y, z)])
                    assert.equal(blocks[paddedIndex(CHUNK - 1, y, z)], other[paddedIndex(-1, y, z)])
                    compared += blocks[paddedIndex(CHUNK, y, z)] === MASONRY ? 1 : 0
                }
            }
        }
    }
    assert.ok(compared > 20, `${compared} blocks of masonry on the edges compared`)
})

test('a column is the same bytes whatever was generated before it', () => {
    const settings = { largestChunks: 10, onArrival: false }
    const scratch = createColumnScratch()
    const make = (cx: number, cz: number): Uint8Array =>
        new Uint8Array(
            generateColumn(SEED, cx, cz, scratch, (padded, x, y, z) => {
                buildStructures(SEED, settings, x, y, z, padded, reach)
            }),
        )
    const [s] = structuresIn(1, 10)
    assert.ok(s)
    const cx = Math.floor(s.anchorX / CHUNK)
    const cz = Math.floor(s.anchorZ / CHUNK)
    const first = make(cx, cz)
    // Other chunks, near and far, in between; then the same chunk again, and once more after its neighbors.
    make(40, -7)
    make(cx + 1, cz)
    assert.deepEqual(make(cx, cz), first)
    make(cx - 1, cz)
    make(cx, cz + 1)
    assert.deepEqual(make(cx, cz), first)
    // And it is not E3.6's column: something was built in it.
    const bare = new Uint8Array(generateColumn(SEED, cx, cz, scratch))
    assert.notDeepEqual(bare, first)
})
