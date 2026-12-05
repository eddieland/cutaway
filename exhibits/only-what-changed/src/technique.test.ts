import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    AIR,
    CHUNK,
    MASONRY,
    applyEdits,
    blockAt,
    createColumnScratch,
    generateColumn,
    surfaceHeight,
} from '@cutaway/core'
import { parseColumn } from '@cutaway/stream'

import {
    UPDATED_GAIN,
    WHOLE_CHUNK_BYTES,
    blockNow,
    createEditBook,
    decodeSave,
    editAt,
    editsFor,
    encodeSave,
    fromLink,
    setEdit,
    stillInPlace,
    toLink,
    wholeChunkBytes,
} from './technique.ts'
import type { EditBook } from './technique.ts'

const SEED = 1

function change(book: EditBook, x: number, y: number, z: number, block: number): boolean {
    return setEdit(book, x, y, z, block, blockAt(SEED, x, y, z))
}

/** Dig a tunnel two blocks high from (x, z), going +x, deep enough to be in rock all the way: `blocks` in all. */
function tunnel(book: EditBook, x: number, z: number, blocks: number): void {
    const floor = 10
    for (let i = 0; i < blocks; i++) {
        change(book, x + (i >> 1), floor + (i & 1), z, AIR)
    }
}

/** 120 edits within 400 m of (x, z): digs and placed blocks, from a small generator of its own. */
function scattered(book: EditBook, x: number, z: number): void {
    let state = 12_345
    const next = (range: number): number => {
        state = (state * 1_103_515_245 + 12_345) % 2 ** 31
        return state % range
    }
    while (book.count < 120) {
        const ex = x + next(400)
        const ez = z + next(400)
        const top = surfaceHeight(SEED, ex, ez)
        if (next(1000) < 500) {
            change(book, ex, top - 1, ez, AIR)
        } else {
            change(book, ex, top, ez, MASONRY)
        }
    }
}

function sameBook(a: EditBook, b: EditBook): void {
    assert.equal(a.count, b.count)
    assert.deepEqual([...a.data.subarray(0, a.count * 4)], [...b.data.subarray(0, b.count * 4)])
}

test('decoding what was encoded gives the same world, block for block', () => {
    const book = createEditBook()
    tunnel(book, 5, 9, 120)
    scattered(book, -300, 50)
    change(book, -70_000, 3, 123_456, MASONRY)
    const back = decodeSave(encodeSave(book))
    assert.ok(back !== null)
    sameBook(book, back)
    for (let e = 0; e < book.count; e++) {
        const [x = 0, y = 0, z = 0] = book.data.subarray(e * 4, e * 4 + 3)
        assert.equal(blockNow(back, SEED, x, y, z), blockNow(book, SEED, x, y, z))
        // One step away, where nothing was edited, both ask the function.
        assert.equal(blockNow(back, SEED, x, y + 40, z), blockAt(SEED, x, y + 40, z))
    }
})

test('the same edits give the same bytes, whatever order they were made in', () => {
    const forwards = createEditBook()
    const backwards = createEditBook()
    const places = [
        [3, 40, 7],
        [3, 41, 7],
        [-9, 40, 7],
        [3, 40, -2],
        [100, 50, 100],
    ] as const
    for (const [x, y, z] of places) {
        change(forwards, x, y, z, MASONRY)
    }
    for (const [x, y, z] of places.toReversed()) {
        change(backwards, x, y, z, MASONRY)
    }
    assert.deepEqual(encodeSave(forwards), encodeSave(backwards))
})

test('an edit equal to the generated block stores nothing, and putting a block back shrinks the save', () => {
    const book = createEditBook()
    const top = surfaceHeight(SEED, 10, 10) - 1
    const generated = blockAt(SEED, 10, top, 10)
    assert.notEqual(generated, AIR)
    assert.equal(change(book, 10, top, 10, generated), false, 'placing what is already there')
    assert.equal(change(book, 10, top + 5, 10, AIR), false, 'digging air')
    assert.equal(book.count, 0)
    assert.equal(encodeSave(book).length, 1, 'an empty save is its version byte')

    change(book, 10, top, 10, AIR)
    change(book, 11, top, 10, AIR)
    const two = encodeSave(book).length
    assert.equal(editAt(book, 10, top, 10), AIR)
    change(book, 10, top, 10, generated)
    assert.equal(book.count, 1)
    assert.equal(editAt(book, 10, top, 10), -1)
    assert.ok(encodeSave(book).length < two)
})

test('the size follows the number of edits and not how far apart they are', () => {
    const dug = createEditBook()
    tunnel(dug, 5, 9, 120)
    assert.equal(dug.count, 120)
    const tunnelBytes = encodeSave(dug).length
    // The version, three bytes a block, and one more for the first block's height.
    assert.equal(tunnelBytes, 362)

    const near = createEditBook()
    scattered(near, 0, 0)
    const nearBytes = encodeSave(near).length
    assert.ok(nearBytes <= 1 + 120 * 5, `${nearBytes} bytes scattered over 400 m`)

    // The same edits 300 km from the start: the distance is paid for once.
    const far = createEditBook()
    scattered(far, 300_000, -300_000)
    assert.equal(far.count, 120)
    const farBytes = encodeSave(far).length
    assert.ok(farBytes <= 1 + 120 * 5 + 6, `${farBytes} bytes scattered, 300 km out`)
    // A hundred edits make a link short enough to send.
    assert.ok(toLink(encodeSave(near)).length < 800)
})

test('a save rides in a link and comes back the same bytes', () => {
    const book = createEditBook()
    for (let n = 0; n < 7; n++) {
        change(book, n * 3, 50, -n, MASONRY)
        const bytes = encodeSave(book)
        const text = toLink(bytes)
        assert.match(text, /^[\w-]+$/u)
        assert.equal(text.length, Math.ceil((bytes.length * 4) / 3))
        assert.deepEqual(fromLink(text), bytes)
    }
    assert.equal(fromLink('a b!'), null)
    assert.equal(fromLink('AAAAA'), null)
})

test('a save of another version, or one cut short, is refused', () => {
    const book = createEditBook()
    change(book, 1000, 50, -1000, MASONRY)
    const bytes = encodeSave(book)
    assert.equal(decodeSave(Uint8Array.from([9, ...bytes.subarray(1)])), null)
    assert.equal(decodeSave(bytes.subarray(0, -1)), null)
    assert.equal(decodeSave(new Uint8Array(0)), null)
})

test('break it: whole chunks cost 65,536 bytes each, four orders of magnitude over the edits', () => {
    const book = createEditBook()
    tunnel(book, 5, 9, 40)
    assert.equal(wholeChunkBytes(book), WHOLE_CHUNK_BYTES)
    assert.equal(WHOLE_CHUNK_BYTES, 65_536)
    change(book, 5 + CHUNK, 60, 9, MASONRY)
    change(book, 5, 60, 9 - CHUNK, MASONRY)
    assert.equal(wholeChunkBytes(book), 3 * WHOLE_CHUNK_BYTES)
    assert.ok(wholeChunkBytes(book) / encodeSave(book).length > 1000)
    // One block is enough to store a chunk.
    const one = createEditBook()
    change(one, 0, 60, 0, MASONRY)
    assert.ok(wholeChunkBytes(one) / encodeSave(one).length > 10_000)
})

test('break it: after a terrain update, some edits are no longer where they were made', () => {
    const book = createEditBook()
    scattered(book, 0, 0)
    assert.equal(stillInPlace(book, SEED, 0.5), 120, 'the same function: every edit is where it was')
    const after = stillInPlace(book, SEED, UPDATED_GAIN)
    assert.ok(after > 10 && after < 110, `${after} of 120 still in place`)
})

test('a chunk is given the edits inside it and in its border, and no others', () => {
    const book = createEditBook()
    change(book, 0, 60, 0, MASONRY)
    change(book, 31, 60, 31, MASONRY)
    change(book, 32, 60, 5, MASONRY)
    change(book, -1, 60, -1, MASONRY)
    change(book, 33, 60, 5, MASONRY)
    change(book, 5, 60, -2, MASONRY)
    assert.equal(editsFor(book, 0, 0).length / 4, 4)
    assert.equal(editsFor(book, 1, 0).length / 4, 3, 'x of 31, 32 and 33')
    assert.equal(editsFor(book, 5, 5).length, 0)
    // Every edit reaches the chunk it is in.
    scattered(book, -200, -200)
    for (let e = 0; e < book.count; e++) {
        const [x = 0, y = 0, z = 0, block = 0] = book.data.subarray(e * 4, e * 4 + 4)
        const mine = editsFor(book, Math.floor(x / CHUNK), Math.floor(z / CHUNK))
        let found = false
        for (let m = 0; m < mine.length; m += 4) {
            found ||= mine[m] === x && mine[m + 1] === y && mine[m + 2] === z && mine[m + 3] === block
        }
        assert.ok(found)
    }
})

test('the generator with edits laid over it: a dug block opens faces, in its chunk and next door', () => {
    const scratch = createColumnScratch()
    const book = createEditBook()
    const plain = parseColumn(generateColumn(SEED, 0, 0, scratch), 0, 0).triangleCount
    const plainEast = parseColumn(generateColumn(SEED, 1, 0, scratch), 1, 0).triangleCount
    // A block four down at the chunk's east edge: buried, so digging it uncovers five faces here and one next door.
    const y = surfaceHeight(SEED, 31, 16) - 4
    change(book, 31, y, 16, AIR)
    const make = (cx: number, cz: number): number => {
        const edits = editsFor(book, cx, cz)
        const bytes = generateColumn(SEED, cx, cz, scratch, (blocks, bx, by, bz) => {
            applyEdits(blocks, bx, by, bz, edits)
        })
        return parseColumn(bytes, cx, cz).triangleCount
    }
    assert.equal(make(0, 0), plain + 5 * 2)
    assert.equal(make(1, 0), plainEast + 1 * 2)
    assert.equal(make(0, 1), parseColumn(generateColumn(SEED, 0, 1, scratch), 0, 1).triangleCount)
    // Made again, it is the same: an edited chunk is still a function, of the seed, the place and the save.
    assert.equal(make(0, 0), plain + 5 * 2)
})
