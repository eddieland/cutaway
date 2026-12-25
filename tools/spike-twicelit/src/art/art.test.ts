import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { mock, test } from 'node:test'

import { ART_COLORS, rgbOf } from '../show/palette.ts'
import { SPRITES } from '../show/sprites.ts'
import type { SpriteSpec } from '../show/sprites.ts'
import { cutBase } from './cut.ts'
import { cutAll, make } from './make.ts'
import { JOBS, TAKES } from './plan.ts'
import { blank, decode, encode } from './png.ts'
import type { Picture } from './png.ts'
import { boundsOf, snuff, toPalette, toSize } from './reduce.ts'

/** A plain box, to see where it ends up. It stands for no picture of the game. */
function box(w: number, h: number, [x, y, wide, high]: readonly number[], color: readonly number[]): Picture {
    const it = blank(w, h)
    for (let row = y ?? 0; row < (y ?? 0) + (high ?? 0); row++) {
        for (let col = x ?? 0; col < (x ?? 0) + (wide ?? 0); col++) {
            it.data.set(color, (row * w + col) * 4)
        }
    }
    return it
}

const GRAY = [120, 118, 140, 255]

test('a PNG comes out as it went in', () => {
    const it = box(9, 7, [2, 1, 5, 4], [200, 30, 7, 255])
    assert.deepEqual(decode(encode(it)), it)
})

test('a picture ends up with the colors of the palette only, in the size asked for, on its feet', () => {
    const [cut] = cutBase('cobble', box(64, 64, [10, 4, 30, 56], GRAY))
    assert.ok(cut !== undefined)
    assert.deepEqual([cut.picture.w, cut.picture.h], SPRITES.cobble.size)
    assert.equal(boundsOf(cut.picture)?.bottom, SPRITES.cobble.anchor[1])
    const at = (20 * 32 + 12) * 4
    const known = ART_COLORS.map((hex) => rgbOf(hex).join(' '))
    assert.ok(known.includes(cut.picture.data.subarray(at, at + 3).join(' ')))
    assert.ok(cut.notes.some((note) => note.includes('64 by 64')))
})

test('half clear edges are cut hard, and a larger canvas is cut without touching the pixels', () => {
    const soft = toPalette(box(4, 4, [0, 0, 4, 4], [255, 255, 255, 90]), ART_COLORS)
    assert.equal(boundsOf(soft), null)
    const cut = toSize(box(48, 40, [20, 30, 8, 10], GRAY), 32, 32)
    assert.deepEqual(boundsOf(cut), { left: 12, top: 22, right: 20, bottom: 32 })
})

test('the plan names only what the list has', () => {
    for (const [name, { anims }] of Object.entries<SpriteSpec>(SPRITES)) {
        const takes = Object.entries(TAKES).find(([it]) => it === name)?.[1] ?? []
        for (const [anim, parts] of takes.flatMap((take) => Object.entries(take.gives))) {
            assert.equal(anims[anim]?.frames, parts.length, `${name}/${anim}`)
        }
    }
    for (const { start } of Object.values(TAKES).flat()) {
        assert.ok(start === undefined || JOBS.some(({ id }) => id.endsWith(`/${start[0]}`)))
    }
})

test('the flame comes off the hero and is put back where it stood', () => {
    const lit = box(16, 16, [5, 6, 5, 9], [240, 240, 235, 255])
    lit.data.set([250, 150, 20, 255], (5 * 16 + 7) * 4)
    lit.data.set([250, 90, 10, 255], (4 * 16 + 7) * 4)
    const { picture, wick } = snuff(lit)
    assert.deepEqual([boundsOf(picture)?.top, wick], [6, [7, 6]])
    assert.deepEqual(snuff(picture, wick).wick, wick, 'without a flame it stays where it was')
})

const NAMES = ['NW', 'NE', 'SW', 'SE'] as const

function send(picture: Picture): object {
    return { type: 'base64', base64: encode(picture).toString('base64') }
}

/** Answers like the API does, with boxes, and remembers what it was asked. */
function standIn(asked: string[]): typeof fetch {
    const usage = { type: 'generations', generations: 1 }
    const tiles = Array.from({ length: 16 }, (_, bits) => {
        const tile = blank(16, 16)
        const corners = Object.fromEntries(NAMES.map((name, i) => [name, (bits >> i) & 1 ? 'lower' : 'upper']))
        for (let i = 0; i < 256; i++) {
            const corner = (i % 16 >= 8 ? 1 : 0) + (i >= 128 ? 2 : 0)
            tile.data.set((bits >> corner) & 1 ? [50, 60, 100, 255] : [0, 0, 0, 0], i * 4)
        }
        return { corners, image: send(tile) }
    })
    return (url) => {
        const where = new URL(url instanceof Request ? url.url : url).pathname.replace('/v2', '')
        asked.push(where)
        const clip = Array.from({ length: 9 }, (_, i) => send(box(48, 48, [10, 10, 10, 18 + (i % 3)], GRAY)))
        const answers: Readonly<Record<string, object>> = {
            '/create-image-pixflux': { usage, image: send(box(48, 48, [10, 28, 12, 18], GRAY)) },
            '/animate-with-text-v3': { usage, background_job_id: 'clip' },
            '/background-jobs/clip': { usage, status: 'completed', last_response: { images: clip } },
            '/create-tileset-sidescroller': { usage, background_job_id: 'set', tileset_id: 'one' },
            '/background-jobs/set': { usage, status: 'completed' },
            '/tilesets/one': { tileset: { tiles } },
        }
        return Promise.resolve(Response.json(answers[where] ?? {}, { status: where in answers ? 200 : 422 }))
    }
}

test('a run stops at its limit, keeps what came, and fills the list with it', async () => {
    const places = { raw: await mkdtemp(path.join(tmpdir(), 'raw-')), out: await mkdtemp(path.join(tmpdir(), 'out-')) }
    const asked: string[] = []
    mock.method(globalThis, 'fetch', standIn(asked))
    mock.method(console, 'log', () => 0)
    try {
        const wanted = ['hero', 'tiles/sill', 'back/sill', 'hero/run']
        const jobs = JOBS.filter((job) => wanted.includes(job.id))
        const short = await make(places, jobs, 4)
        assert.deepEqual([short.made, short.left], [wanted.slice(0, 3), ['hero/run']])
        const { failed, made } = await make(places, jobs.slice(3), 10)
        assert.deepEqual([failed, made], [[], ['hero/run']])
        const calls = asked.length
        const cuts = await cutAll(places)
        assert.equal(asked.length, calls, 'to cut costs nothing')
        const index: unknown = JSON.parse(await readFile(path.join(places.out, 'index.json'), 'utf8'))
        assert.ok(typeof index === 'object' && index !== null && 'names' in index)
        assert.deepEqual(index.names, wanted)
        assert.deepEqual(cuts.find(({ name }) => name === 'tiles/sill')?.notes, [])
        const strip = decode(await readFile(path.join(places.out, 'hero/run.png')))
        assert.deepEqual([strip.w, strip.h], [48 * SPRITES.hero.anims.run.frames, 48])
        // Tile 8: only the lower right corner is ground.
        const sheet = decode(await readFile(path.join(places.out, 'tiles/sill.png')))
        const alpha = (x: number, y: number): number | undefined => sheet.data[(y * sheet.w + x) * 4 + 3]
        assert.deepEqual([alpha(12, 44), alpha(2, 34)], [255, 0])
    } finally {
        mock.restoreAll()
        await Promise.all([places.raw, places.out].map((it) => rm(it, { recursive: true })))
    }
})
