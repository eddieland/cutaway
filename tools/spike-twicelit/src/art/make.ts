/**
 * Fills the list of sprites from PixelLab.
 *
 *     npm run art                      what there is, what is missing and what it would cost. Spends nothing
 *     npm run art -- all               everything that is missing
 *     npm run art -- again cobble      another try at one thing. Then `npm run art -- use cobble 1` goes back
 *     npm run art -- cut               only cut and reduce again what has been paid for. Spends nothing
 *
 * `--most 12` is the most generations one run may spend. What comes back is kept as it came in `art-raw/`, every try
 * of it, so nothing is paid for twice.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

import type { Area } from '../play/rooms.ts'
import { BACKS, SPRITES } from '../show/sprites.ts'
import type { SpriteName } from '../show/sprites.ts'
import { cutBack, cutBase, cutTake, cutTiles } from './cut.ts'
import type { Cut } from './cut.ts'
import { Refused, ask, balance, costOf, finish, isJson } from './pixellab.ts'
import type { Cost, Json } from './pixellab.ts'
import { CLIP_FRAMES, INIT_STRENGTH, JOBS, LOOK, backWords, priceOf, tilesRequest, wordsFor } from './plan.ts'
import type { Job, Take } from './plan.ts'
import { decode, encode } from './png.ts'
import type { Picture } from './png.ts'

const MOST: Readonly<Record<string, number>> = { all: 100, again: 3 }

interface Try {
    readonly seed: number
    readonly cost: Cost
    /** Its pictures in `art-raw/`. */
    readonly files: readonly string[]
    /** For tiles: the corners of each. */
    readonly corners?: readonly Readonly<Record<string, string>>[]
    /** Which try of the base an animation was made from. */
    readonly from?: number
}

interface Entry {
    /** The one in use, counted from 1. */
    readonly use: number
    readonly tries: readonly Try[]
}

export interface Places {
    /** What came back, and the ledger. */
    readonly raw: string
    /** What the game loads. */
    readonly out: string
}

type Ledger = Record<string, Entry>

/** What a call brought. */
interface Got {
    readonly pictures: readonly Picture[]
    readonly cost: Cost
    readonly corners?: readonly Readonly<Record<string, string>>[]
}

async function readLedger(raw: string): Promise<Ledger> {
    try {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- written by `keep` below and nothing else
        return JSON.parse(await readFile(path.join(raw, 'ledger.json'), 'utf8')) as Ledger
    } catch {
        return {}
    }
}

async function writeLedger(raw: string, ledger: Ledger): Promise<void> {
    await mkdir(raw, { recursive: true })
    await writeFile(path.join(raw, 'ledger.json'), `${JSON.stringify(ledger, null, 2)}\n`)
}

const tryOf = (ledger: Ledger, id: string): Try | undefined => {
    const entry = ledger[id]
    return entry?.tries[entry.use - 1]
}

function image(picture: Picture): Json {
    return { type: 'base64', base64: encode(picture).toString('base64'), format: 'png' }
}

function pictureIn(said: unknown): Picture {
    if (!isJson(said) || typeof said['base64'] !== 'string') {
        throw new Error('There is no picture in the answer.')
    }
    return decode(Buffer.from(said['base64'].replace(/^data:[^,]*,/u, ''), 'base64'))
}

async function rawOf(places: Places, it: Try): Promise<Picture[]> {
    const files = await Promise.all(it.files.map((file) => readFile(path.join(places.raw, file))))
    return files.map((file) => decode(file))
}

/** What an animation starts from, as it came: the being's one picture, or a frame of another take. */
async function startOf(places: Places, ledger: Ledger, name: SpriteName, take: Take): Promise<Picture | undefined> {
    const [other, frame] = take.start ?? ['', 0]
    const it = tryOf(ledger, take.start === undefined ? name : `${name}/${other}`)
    return it === undefined ? undefined : (await rawOf(places, it))[frame]
}

/** A picture to start from, put by hand into `art-raw/`, or none. */
async function initOf(places: Places, name: SpriteName): Promise<Json> {
    try {
        const init = decode(await readFile(path.join(places.raw, `${name}-init.png`)))
        return { init_image: image(init), init_image_strength: INIT_STRENGTH }
    } catch {
        return {}
    }
}

async function askBase(places: Places, name: SpriteName, seed: number): Promise<Got> {
    const [width, height] = SPRITES[name].size
    const { shading, ...look } = LOOK
    const wanted = { description: wordsFor(name), image_size: { width, height }, seed, no_background: true, ...look }
    // Below 32 pixels only the other call will do, which has no word for shading.
    const said = await (width < 32
        ? ask('/create-image-pixen', { ...wanted, direction: 'east' })
        : ask('/create-image-pixflux', { ...wanted, shading, direction: 'east', ...(await initOf(places, name)) }))
    return { pictures: [pictureIn(said['image'])], cost: costOf(said) }
}

async function askBack(area: Area, seed: number): Promise<Got> {
    const [width, height] = BACKS[area].size
    const said = await ask('/create-image-pixflux', {
        description: backWords(area),
        image_size: { width, height },
        seed,
        view: 'side',
    })
    return { pictures: [pictureIn(said['image'])], cost: costOf(said) }
}

async function askTake(action: string, loop: boolean, seed: number, base: Picture): Promise<Got> {
    const started = await ask('/animate-with-text-v3', {
        first_frame: image(base),
        ...(loop ? { last_frame: image(base) } : {}),
        action,
        frame_count: CLIP_FRAMES,
        seed,
        no_background: true,
        // Color that drifts away from the first frame is brought back, in every frame.
        drift_threshold: 0,
    })
    const done = await finish(started)
    const last = done['last_response']
    const images: unknown = isJson(last) ? last['images'] : undefined
    if (!Array.isArray(images) || images.length === 0) {
        throw new TypeError('The clip has no frames.')
    }
    return {
        pictures: images.map((it: unknown) => pictureIn(it)),
        cost: costOf(done, started),
    }
}

async function askTiles(request: Json, seed: number): Promise<Got> {
    const started = await ask('/create-tileset-sidescroller', { ...request, seed })
    const done = await finish(started)
    const { tileset } = await ask(`/tilesets/${String(started['tileset_id'])}`)
    const tiles: unknown = isJson(tileset) ? tileset['tiles'] : undefined
    if (!Array.isArray(tiles)) {
        throw new TypeError('The set has no tiles.')
    }
    const all = tiles.filter((it: unknown) => isJson(it))
    return {
        pictures: all.map((it) => pictureIn(it['image'])),
        corners: all.map(({ corners }) =>
            Object.fromEntries(
                Object.entries(isJson(corners) ? corners : {}).map(([key, value]) => [key, String(value)]),
            ),
        ),
        cost: costOf(done, started),
    }
}

/** One job, asked for and kept. */
async function doJob(places: Places, ledger: Ledger, job: Job): Promise<Cost> {
    const before = ledger[job.id]?.tries ?? []
    const seed = 1000 + before.length
    let got: Got
    if (job.kind === 'tiles') {
        got = await askTiles(tilesRequest(job.area), seed)
    } else if (job.kind === 'back') {
        got = await askBack(job.area, seed)
    } else if (job.kind === 'base') {
        got = await askBase(places, job.name, seed)
    } else {
        const base = await startOf(places, ledger, job.name, job.take)
        if (base === undefined) {
            throw new Error('What it starts from is missing.')
        }
        got = await askTake(job.take.action, job.take.loop, seed, base)
    }
    const files = got.pictures.map((_, i) => `${job.id.replace('/', '-')}-${before.length + 1}-${i}.png`)
    await mkdir(places.raw, { recursive: true })
    await Promise.all(
        got.pictures.map((picture, i) => writeFile(path.join(places.raw, files[i] ?? 'x.png'), encode(picture))),
    )
    const made: Try = {
        seed,
        cost: got.cost,
        files,
        ...(got.corners === undefined ? {} : { corners: got.corners }),
        ...(job.kind === 'take' ? { from: ledger[job.name]?.use ?? 1 } : {}),
    }
    ledger[job.id] = { use: before.length + 1, tries: [...before, made] }
    await writeLedger(places.raw, ledger)
    return got.cost
}

/** Whether there is something to use: for an animation, one that was made from the picture in use. */
function isDone(ledger: Ledger, job: Job): boolean {
    const it = tryOf(ledger, job.id)
    return it !== undefined && (job.kind !== 'take' || it.from === ledger[job.name]?.use)
}

async function cutJob(places: Places, ledger: Ledger, job: Job): Promise<Cut[]> {
    const it = tryOf(ledger, job.id)
    if (it === undefined || !isDone(ledger, job)) {
        return []
    }
    const raw = await rawOf(places, it)
    if (job.kind === 'tiles') {
        return cutTiles(
            job.area,
            raw.map((picture, i) => ({ picture, corners: it.corners?.[i] ?? {} })),
        )
    }
    const [first] = raw
    if (job.kind === 'take') {
        return cutTake(job.name, job.take, raw)
    }
    if (first === undefined) {
        return []
    }
    return job.kind === 'back' ? cutBack(job.area, first) : cutBase(job.name, first)
}

/** Everything that has been paid for, as the game loads it, with the index that says what there is. */
export async function cutAll(places: Places): Promise<Cut[]> {
    const ledger = await readLedger(places.raw)
    const cuts = (await Promise.all(JOBS.map((job) => cutJob(places, ledger, job)))).flat()
    for (const folder of new Set(cuts.map(({ name }) => path.dirname(name)))) {
        // oxlint-disable-next-line no-await-in-loop -- a handful of folders
        await mkdir(path.join(places.out, folder), { recursive: true })
    }
    await Promise.all(cuts.map(({ name, picture }) => writeFile(path.join(places.out, `${name}.png`), encode(picture))))
    await mkdir(places.out, { recursive: true })
    const wicks = Object.fromEntries(cuts.flatMap((it) => (it.wicks === undefined ? [] : [[it.name, it.wicks]])))
    // As the formatter would write it, or the check of the formatting fails after every cut.
    const index = JSON.stringify({ names: cuts.map(({ name }) => name), wicks }, null, 2)
        .replaceAll(/\[\s+(\d+),\s+(\d+)\s+\]/gu, '[$1, $2]')
        .replaceAll(/\[\s+(\[\d+, \d+\])\s+\]/gu, '[$1]')
    await writeFile(path.join(places.out, 'index.json'), `${index}\n`)
    return cuts
}

export interface Done {
    readonly spent: number
    readonly made: readonly string[]
    readonly failed: readonly string[]
    readonly left: readonly string[]
}

/** Do these jobs, one after the other, as far as `most` generations go. */
export async function make(places: Places, jobs: readonly Job[], most: number): Promise<Done> {
    const ledger = await readLedger(places.raw)
    const made: string[] = []
    const failed: string[] = []
    const left: string[] = []
    let spent = 0
    for (const job of jobs) {
        if (spent + priceOf(job) > most) {
            left.push(job.id)
            continue
        }
        try {
            // oxlint-disable-next-line no-await-in-loop -- in order: the hero first, and a trial allows few at once
            const cost = await doJob(places, ledger, job)
            // Paid in dollars it still counts as what it is in generations, or the limit would not hold.
            spent += cost.generations > 0 ? cost.generations : priceOf(job)
            made.push(job.id)
            console.log(`${job.id}: ${cost.generations} generations, $${cost.usd}`)
        } catch (error) {
            const why = error instanceof Error ? error.message : String(error)
            console.log(`${job.id}: ${why}`)
            failed.push(job.id)
            if (error instanceof Refused && (error.status === 401 || error.status === 402)) {
                // No key, or nothing left: the next one would fare no better.
                left.push(...jobs.slice(jobs.indexOf(job) + 1).map(({ id }) => id))
                break
            }
        }
    }
    return { spent, made, failed, left }
}

const PLACES: Places = {
    raw: path.join(import.meta.dirname, '../../art-raw'),
    out: path.join(import.meta.dirname, '../../public/art'),
}

const sumOf = (jobs: readonly Job[]): number => jobs.reduce((sum, job) => sum + priceOf(job), 0)

async function tellPlan(): Promise<void> {
    const ledger = await readLedger(PLACES.raw)
    for (const job of JOBS) {
        const entry = ledger[job.id]
        const state = isDone(ledger, job)
            ? `try ${entry?.use} of ${entry?.tries.length}`
            : entry === undefined
              ? 'missing'
              : 'made from another picture of it'
        console.log(`${job.id.padEnd(18)} ${priceOf(job)}  ${state}`)
    }
    const missing = JOBS.filter((job) => !isDone(ledger, job))
    const spent = Object.values(ledger).flatMap(({ tries }) => tries.map(({ cost }) => cost))
    console.log(
        `\nEverything once: ${JOBS.length} calls, ${sumOf(JOBS)} generations. Still missing: ${sumOf(missing)}.`,
    )
    const usd = spent.reduce((sum, it) => sum + it.usd, 0)
    const generations = spent.reduce((sum, it) => sum + it.generations, 0)
    console.log(`Spent so far: ${generations} generations, $${usd.toFixed(3)}.`)
}

const KEY_HELP = `
PixelLab did not accept the key, or there is none.
In a cloud session: the environment's settings, Network secrets, host api.pixellab.ai, header Authorization, Bearer.
On your own machine: PIXELLAB_KEY=... npm run art -- all`

async function main(): Promise<void> {
    const [command = '', id = '', which = ''] = process.argv.slice(2).filter((it) => !it.startsWith('--'))
    const named = JOBS.filter((job) => job.id === id)
    const ledger = await readLedger(PLACES.raw)
    if (command === 'use') {
        const entry = ledger[id]
        const use = Number(which)
        if (entry?.tries[use - 1] === undefined) {
            throw new Error(`There is no try ${which} of ${id}.`)
        }
        await writeLedger(PLACES.raw, { ...ledger, [id]: { ...entry, use } })
    } else if (command in MOST) {
        const jobs = command === 'again' ? named : JOBS.filter((job) => !isDone(ledger, job))
        if (command === 'again' && named.length === 0) {
            throw new Error(`There is no ${id}. The names: ${JOBS.map((job) => job.id).join(', ')}`)
        }
        const at = process.argv.indexOf('--most')
        const most = at === -1 ? (MOST[command] ?? 0) : Number(process.argv[at + 1])
        try {
            const { left, usd, plan } = await balance()
            console.log(`Plan ${plan}, ${left} generations and $${usd} left. This run may spend ${most}.`)
        } catch (error) {
            console.log(error instanceof Refused && error.status === 401 ? KEY_HELP : error)
            process.exitCode = 1
            return
        }
        const { spent, failed, left } = await make(PLACES, jobs, most)
        console.log(
            `\nSpent ${spent}. Failed: ${failed.join(', ') || 'none'}. Not tried: ${left.join(', ') || 'none'}.`,
        )
    } else if (command !== 'cut') {
        await tellPlan()
        return
    }
    for (const { name, notes } of await cutAll(PLACES)) {
        console.log(`${name.padEnd(18)} ${notes.join('; ') || 'nothing to remark'}`)
    }
    console.log('\nNow look: npm run dev, then /art.html. No number here says whether it belongs together.')
}

if (import.meta.filename === process.argv[1]) {
    await main()
}
