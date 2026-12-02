import assert from 'node:assert/strict'
import { test } from 'node:test'

import { writeMp4 } from './mp4.ts'

interface Box {
    readonly type: string
    readonly start: number
    readonly end: number
}

/** The boxes directly inside `bytes[from, to)`. */
function boxes(bytes: Uint8Array, from: number, to: number): Box[] {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const out: Box[] = []
    for (let at = from; at < to;) {
        const size = view.getUint32(at)
        const type = String.fromCodePoint(...bytes.subarray(at + 4, at + 8))
        out.push({ type, start: at, end: at + size })
        assert.ok(size >= 8 && at + size <= to, `${type} fits inside its parent`)
        at += size
    }
    return out
}

function child(bytes: Uint8Array, parent: Box, type: string, skip = 0): Box {
    const found = boxes(bytes, parent.start + 8 + skip, parent.end).find((b) => b.type === type)
    assert.ok(found, `${parent.type} holds ${type}`)
    return found
}

const samples = [
    { data: new Uint8Array([0, 0, 0, 2, 0x65, 1]), keyFrame: true },
    { data: new Uint8Array([0, 0, 0, 1, 0x41]), keyFrame: false },
    { data: new Uint8Array([0, 0, 0, 3, 0x41, 2, 3]), keyFrame: false },
    { data: new Uint8Array([0, 0, 0, 2, 0x65, 4]), keyFrame: true },
]
const file = writeMp4({ widthPx: 640, heightPx: 360, fps: 30, avcC: new Uint8Array([1, 0x42, 0, 0x1e]), samples })
const view = new DataView(file.buffer)

test('the file is ftyp, then the index, then the data', () => {
    assert.deepEqual(
        boxes(file, 0, file.length).map((b) => b.type),
        ['ftyp', 'moov', 'mdat'],
    )
})

test('the sample table indexes every sample where it is', () => {
    const [, moov] = boxes(file, 0, file.length)
    assert.ok(moov)
    const trak = child(file, moov, 'trak')
    const stbl = child(file, child(file, child(file, trak, 'mdia'), 'minf'), 'stbl')
    const stsz = child(file, stbl, 'stsz')
    assert.equal(view.getUint32(stsz.start + 16), samples.length)
    for (const [i, sample] of samples.entries()) {
        assert.equal(view.getUint32(stsz.start + 20 + 4 * i), sample.data.length)
    }
    const stco = child(file, stbl, 'stco')
    let at = view.getUint32(stco.start + 16)
    for (const sample of samples) {
        assert.deepEqual(file.subarray(at, at + sample.data.length), sample.data)
        at += sample.data.length
    }
    assert.equal(at, file.length)
    const stss = child(file, stbl, 'stss')
    assert.equal(view.getUint32(stss.start + 12), 2)
    assert.deepEqual([view.getUint32(stss.start + 16), view.getUint32(stss.start + 20)], [1, 4])
})

test('the durations add up to the frames at the frame rate', () => {
    const [, moov] = boxes(file, 0, file.length)
    assert.ok(moov)
    const mvhd = child(file, moov, 'mvhd')
    const timescale = view.getUint32(mvhd.start + 20)
    const duration = view.getUint32(mvhd.start + 24)
    assert.equal(Math.round((duration / timescale) * 30), samples.length)
    const avcC = child(file, child(file, child(file, child(file, moov, 'trak'), 'mdia'), 'minf'), 'stbl')
    const stsd = child(file, avcC, 'stsd')
    const avc1 = child(file, stsd, 'avc1', 8)
    assert.equal(view.getUint16(avc1.start + 32), 640)
    assert.equal(view.getUint16(avc1.start + 34), 360)
})
