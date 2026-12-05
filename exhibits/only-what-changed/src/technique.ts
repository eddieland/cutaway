/**
 * E6.17 Only What Changed: the technique.
 *
 * E3.6's world is a function. Ask it about any block, anywhere, and it answers, so nothing of the
 * world needs to be stored. Then the player digs a tunnel and builds a tower, and now there is
 * something the function does not know. That is all a save has to hold: the blocks whose answer
 * is no longer the function's. Everything else is asked again when the save is opened.
 *
 * So a save is a list of edits, and this file is that list:
 *
 *   setEdit        change one block; an edit that equals the function's answer is not an edit
 *   encodeSave     the list as bytes: a few for each edit, however far apart they are
 *   decodeSave     and back
 *   toLink         the bytes as text that can ride in a link
 *   editsFor       the edits one chunk has to lay over what the function made
 *
 * and the two ways to get it wrong:
 *
 *   wholeChunkBytes   store every chunk that was touched, entire
 *   stillInPlace      change the function after the save was made
 *
 * A note on `!`: TypeScript cannot prove a typed-array index is in range, so reads are marked
 * with `!`. It means "this index exists" and costs nothing at run time.
 */
import { CHUNK, COLUMN_CHUNKS, TERRAIN_GAIN, blockAt, surfaceHeight } from '@cutaway/core'

/** One edit is four whole numbers: where, and what the block is now. */
const STRIDE = 4
/** Blocks in one streamed chunk, a column of the world 32 by 32 and 64 tall: what storing it entire costs. */
export const WHOLE_CHUNK_BYTES = CHUNK * CHUNK * CHUNK * COLUMN_CHUNKS
/** The save's first byte. A reader that does not know the number refuses the save. */
export const SAVE_VERSION = 1
/** A block's kind takes the low three bits of an edit's last number: kinds run 0 to 7. */
const KIND_BITS = 3
/**
 * The second break-it switch, "a terrain update": the generator's roughness, moved from 0.5 to 0.6. It is the
 * kind of change a patch makes so that hills look a little craggier, and near the start it moves the ground under
 * about half of all columns, by one to three blocks.
 */
export const UPDATED_GAIN = 0.6

/**
 * Step 1. The list of edits, kept sorted by x, then z, then y.
 *
 * Sorted, so that the same edits always give the same bytes whatever order they were made in, and
 * so that neighbors in the list are neighbors in the world, which step 3 turns into small numbers.
 */
export interface EditBook {
    /** x, y, z, block for each edit. */
    data: Int32Array
    count: number
}

export function createEditBook(): EditBook {
    return { data: new Int32Array(64 * STRIDE), count: 0 }
}

/** Where (x, y, z) is in the list, or, if it is not there, minus one minus where it would go. */
function findEdit(book: EditBook, x: number, y: number, z: number): number {
    let low = 0
    let high = book.count
    while (low < high) {
        const middle = (low + high) >> 1
        const at = middle * STRIDE
        const order = book.data[at]! - x || book.data[at + 2]! - z || book.data[at + 1]! - y
        if (order === 0) {
            return middle
        }
        if (order < 0) {
            low = middle + 1
        } else {
            high = middle
        }
    }
    return -1 - low
}

/** The block the player left at (x, y, z), or -1 if they never changed it. */
export function editAt(book: EditBook, x: number, y: number, z: number): number {
    const index = findEdit(book, x, y, z)
    return index < 0 ? -1 : book.data[index * STRIDE + 3]!
}

/**
 * Step 2. Change one block.
 *
 * `generated` is what the function says is there. If the new block is the same, there is nothing
 * to remember: any edit already in the list for that place is taken out. Fill a hole you dug and
 * the save gets smaller. Returns true if the list changed.
 */
export function setEdit(book: EditBook, x: number, y: number, z: number, block: number, generated: number): boolean {
    const index = findEdit(book, x, y, z)
    if (block === generated) {
        if (index < 0) {
            return false
        }
        book.data.copyWithin(index * STRIDE, (index + 1) * STRIDE, book.count * STRIDE)
        book.count -= 1
        return true
    }
    if (index >= 0) {
        const changed = book.data[index * STRIDE + 3] !== block
        book.data[index * STRIDE + 3] = block
        return changed
    }
    if ((book.count + 1) * STRIDE > book.data.length) {
        const larger = new Int32Array(book.data.length * 2)
        larger.set(book.data)
        book.data = larger
    }
    const at = (-1 - index) * STRIDE
    book.data.copyWithin(at + STRIDE, at, book.count * STRIDE)
    book.data.set([x, y, z, block], at)
    book.count += 1
    return true
}

/** The world as the player left it: their edit if there is one, and otherwise the function. */
export function blockNow(book: EditBook, seed: number, x: number, y: number, z: number, gain = TERRAIN_GAIN): number {
    const edited = editAt(book, x, y, z)
    return edited === -1 ? blockAt(seed, x, y, z, gain) : edited
}

/**
 * A whole number of any size in as few bytes as it needs: seven bits a byte, lowest first, and the
 * top bit says "there is more". Under 128 is one byte. Division, not shifts, so it works past 32 bits.
 */
function writeVarint(out: number[], value: number): void {
    let rest = value
    while (rest >= 128) {
        out.push((rest % 128) + 128)
        rest = Math.floor(rest / 128)
    }
    out.push(rest)
}

/** A number that may be negative, folded so that small ones either side of zero stay small: 0, -1, 1, -2, 2. */
function fold(value: number): number {
    return value < 0 ? -2 * value - 1 : 2 * value
}

function unfold(value: number): number {
    return value % 2 === 1 ? -(value + 1) / 2 : value / 2
}

/**
 * Step 3. The save.
 *
 * One byte for the version, then each edit as three small numbers: how far it is from the edit
 * before it in x, in z, and in y, with the block's kind in the last number's low bits. The list is
 * sorted, so those distances are mostly 0 and 1, and a block of a tunnel costs three bytes.
 *
 * Nothing here depends on where in the world the edits are. The first edit is measured from
 * (0, 0, 0), so a world built 300 km out pays for that distance once, in a few bytes, and never
 * again. And nothing depends on the world's size: a kilometer walked between two edits is one
 * number that needs two bytes instead of one.
 */
export function encodeSave(book: EditBook): Uint8Array {
    const out = [SAVE_VERSION]
    let x = 0
    let y = 0
    let z = 0
    for (let e = 0; e < book.count * STRIDE; e += STRIDE) {
        writeVarint(out, fold(book.data[e]! - x))
        writeVarint(out, fold(book.data[e + 2]! - z))
        writeVarint(out, fold(book.data[e + 1]! - y) * 2 ** KIND_BITS + book.data[e + 3]!)
        x = book.data[e]!
        y = book.data[e + 1]!
        z = book.data[e + 2]!
    }
    return Uint8Array.from(out)
}

/**
 * Read a save back into a list of edits. Returns null for bytes that are not a save this code
 * understands: another version, or one cut short.
 */
export function decodeSave(bytes: Uint8Array): EditBook | null {
    if (bytes[0] !== SAVE_VERSION) {
        return null
    }
    const book = createEditBook()
    let at = 1
    /** The next number, or NaN if the bytes ran out in the middle of it. */
    const readVarint = (): number => {
        let value = 0
        let scale = 1
        for (;;) {
            const byte = bytes[at++]
            if (byte === undefined) {
                return Number.NaN
            }
            value += (byte % 128) * scale
            if (byte < 128) {
                return value
            }
            scale *= 128
        }
    }
    let x = 0
    let y = 0
    let z = 0
    while (at < bytes.length) {
        const dx = readVarint()
        const dz = readVarint()
        const last = readVarint()
        if (Number.isNaN(dx + dz + last)) {
            return null
        }
        x += unfold(dx)
        z += unfold(dz)
        y += unfold(Math.floor(last / 2 ** KIND_BITS))
        // Whatever the function says, so that the edit is kept: a save is believed, not checked.
        setEdit(book, x, y, z, last % 2 ** KIND_BITS, -1)
    }
    return book
}

/** The 64 characters a link can carry without escaping: six bits each. */
const LINK_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

/** Step 4. Bytes as text for a link: three bytes become four characters. */
export function toLink(bytes: Uint8Array): string {
    let text = ''
    for (let at = 0; at < bytes.length; at += 3) {
        const group = bytes[at]! * 65_536 + (bytes[at + 1] ?? 0) * 256 + (bytes[at + 2] ?? 0)
        const characters = Math.min(4, bytes.length - at + 1)
        for (let c = 0; c < characters; c++) {
            text += LINK_ALPHABET[Math.floor(group / 64 ** (3 - c)) % 64]!
        }
    }
    return text
}

/** And back. Returns null if the text is not what `toLink` writes. */
export function fromLink(text: string): Uint8Array | null {
    if (text.length % 4 === 1) {
        return null
    }
    const bytes = new Uint8Array(Math.floor((text.length * 3) / 4))
    for (let at = 0, b = 0; at < text.length; at += 4, b += 3) {
        let group = 0
        for (let c = 0; c < 4; c++) {
            const six = at + c < text.length ? LINK_ALPHABET.indexOf(text[at + c]!) : 0
            if (six === -1) {
                return null
            }
            group = group * 64 + six
        }
        for (let k = 0; k < 3 && b + k < bytes.length; k++) {
            bytes[b + k] = Math.floor(group / 256 ** (2 - k)) % 256
        }
    }
    return bytes
}

/**
 * Step 5. The edits one chunk needs: those inside streamed chunk (cx, cz) or in the border one
 * block round it, as (x, y, z, block) for `applyEdits`, which lays them over the function's blocks
 * in the worker, before the surface is found. The border matters: a block dug at a chunk's edge
 * uncovers a face of the chunk next door.
 */
export function editsFor(book: EditBook, cx: number, cz: number): Int32Array<ArrayBuffer> {
    const x0 = cx * CHUNK - 1
    const z0 = cz * CHUNK - 1
    // The list is sorted by x: skip to the first edit that could be in range.
    const first = findEdit(book, x0, -1, -(2 ** 31))
    const picked: number[] = []
    for (let e = (first < 0 ? -1 - first : first) * STRIDE; e < book.count * STRIDE; e += STRIDE) {
        if (book.data[e]! > x0 + CHUNK + 1) {
            break
        }
        if (book.data[e + 2]! >= z0 && book.data[e + 2]! <= z0 + CHUNK + 1) {
            picked.push(book.data[e]!, book.data[e + 1]!, book.data[e + 2]!, book.data[e + 3]!)
        }
    }
    return Int32Array.from(picked)
}

/**
 * Break it, the first way: save every chunk that was touched, entire. A streamed chunk is 65,536
 * blocks at a byte each, and one dug block is enough to store all of them.
 */
export function wholeChunkBytes(book: EditBook): number {
    const touched = new Set<string>()
    for (let e = 0; e < book.count * STRIDE; e += STRIDE) {
        touched.add(`${Math.floor(book.data[e]! / CHUNK)},${Math.floor(book.data[e + 2]! / CHUNK)}`)
    }
    return touched.size * WHOLE_CHUNK_BYTES
}

/**
 * Break it, the second way: the function changes after the save was made.
 *
 * An edit remembers a position, not what it meant. "The top of my tower" is a block 14 above where
 * the ground used to be. If an update moves the ground, the edit stays where it was: the tower
 * hangs in the air or the tunnel fills with rock. This counts the edits whose ground has not moved:
 * the ones in a column where the old function and the new agree on the height of the surface.
 */
export function stillInPlace(book: EditBook, seed: number, gain: number): number {
    let same = 0
    for (let e = 0; e < book.count * STRIDE; e += STRIDE) {
        const x = book.data[e]!
        const z = book.data[e + 2]!
        same += Number(surfaceHeight(seed, x, z) === surfaceHeight(seed, x, z, gain))
    }
    return same
}
