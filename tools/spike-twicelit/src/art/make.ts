/**
 * Fills the list of sprites from PixelLab.
 *
 *     npm run art                      what there is, what is missing and what it would cost. Spends nothing
 *     npm run art -- trial             a hero, two creatures and one set of tiles: do they look like one game?
 *     npm run art -- all               everything that is missing
 *     npm run art -- again cobble      another try at one thing. Then `npm run art -- use cobble 1` goes back
 *     npm run art -- cut               only cut and reduce again what has been paid for. Spends nothing
 *
 * `--most 12` is the most generations one run may spend. What comes back is kept as it came in `art-raw/`, every try
 * of it, so nothing is paid for twice.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

import { SPRITES } from '../show/sprites.ts'
import type { SpriteName } from '../show/sprites.ts'
import { cutBase, cutTake, cutTiles } from './cut.ts'
import type { Cut } from './cut.ts'
import { Refused, ask, balance, costOf, finish, isJson } from './pixellab.ts'
import type { Json } from './pixellab.ts'
import { CLIP_FRAMES, JOBS, LOOK, STYLE_STRENGTH, TRIAL, coverageOf, priceOf, tilesRequest, wordsFor } from './plan.ts'
import type { Job } from './plan.ts'
import { blank, decode, encode, paste } from './png.ts'
import type { Picture } from './png.ts'

const MOST: Readonly<Record<string, number>> = { trial: 10, all: 45, again: 3 }

interface Try {
    readonly seed: number
    readonly generations: number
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
    readonly generations: number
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
    await writeFile(path.join(raw, 'ledger.json'), `${JSON.stringify(ledger, null, 4)}\n`)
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

/** The cut picture of a being, which its animations and all other beings are made from. */
async function baseOf(places: Places, ledger: Ledger, name: SpriteName): Promise<Picture | undefined> {
    const it = tryOf(ledger, name)
    const [raw] = it === undefined ? [] : await rawOf(places, it)
    return raw === undefined ? undefined : cutBase(name, raw)[0]?.picture
}

async function askBase(name: SpriteName, seed: number, hero: Picture | undefined): Promise<Got> {
    const [width, height] = SPRITES[name].size
    const wanted = { description: wordsFor(name), image_size: { width, height }, seed, no_background: true }
    if (width < 32) {
        // Too small for the call that takes a picture of the style. The palette has to do.
        const { shading: _shading, ...look } = LOOK
        const said = await ask('/create-image-pixen', { ...wanted, ...look, direction: 'east' })
        return { pictures: [pictureIn(said['image'])], generations: costOf(said) }
    }
    const style = blank(width, height)
    if (hero !== undefined) {
        paste(hero, style, (width - hero.w) / 2, height - hero.h)
    }
    const said = await ask('/create-image-bitforge', {
        ...wanted,
        ...LOOK,
        direction: 'east',
        coverage_percentage: coverageOf(name),
        ...(hero === undefined ? {} : { style_image: image(style), style_strength: STYLE_STRENGTH }),
    })
    return { pictures: [pictureIn(said['image'])], generations: costOf(said) }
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
        generations: costOf(done) || costOf(started),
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
        generations: costOf(done) || costOf(started),
    }
}

/** One job, asked for and kept. */
async function doJob(places: Places, ledger: Ledger, job: Job): Promise<number> {
    const before = ledger[job.id]?.tries ?? []
    const seed = 1000 + before.length
    let got: Got
    if (job.kind === 'tiles') {
        got = await askTiles(tilesRequest(job.area), seed)
    } else if (job.kind === 'base') {
        got = await askBase(job.name, seed, job.name === 'hero' ? undefined : await baseOf(places, ledger, 'hero'))
    } else {
        const base = await baseOf(places, ledger, job.name)
        if (base === undefined) {
            throw new Error(`It is made from ${job.name}, which is missing.`)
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
        generations: got.generations,
        files,
        ...(got.corners === undefined ? {} : { corners: got.corners }),
        ...(job.kind === 'take' ? { from: ledger[job.name]?.use ?? 1 } : {}),
    }
    ledger[job.id] = { use: before.length + 1, tries: [...before, made] }
    await writeLedger(places.raw, ledger)
    return got.generations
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
    if (job.kind === 'base') {
        return first === undefined ? [] : cutBase(job.name, first)
    }
    const base = await baseOf(places, ledger, job.name)
    return base === undefined ? [] : cutTake(job.name, job.take, raw, base)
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
    const index = JSON.stringify(
        cuts.map(({ name }) => name),
        null,
        4,
    )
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
        if (spent + priceOf(job)[1] > most) {
            left.push(job.id)
            continue
        }
        try {
            // oxlint-disable-next-line no-await-in-loop -- in order: the hero first, and a trial allows few at once
            const cost = await doJob(places, ledger, job)
            spent += cost
            made.push(job.id)
            console.log(`${job.id}: ${cost} generations`)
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

function sumOf(jobs: readonly Job[]): string {
    const [least, most] = [0, 1].map((i) => jobs.reduce((sum, job) => sum + (priceOf(job)[i] ?? 0), 0))
    return least === most ? `${least}` : `${least} to ${most}`
}

async function tellPlan(): Promise<void> {
    const ledger = await readLedger(PLACES.raw)
    for (const job of JOBS) {
        const entry = ledger[job.id]
        const state = isDone(ledger, job)
            ? `try ${entry?.use} of ${entry?.tries.length}`
            : entry === undefined
              ? 'missing'
              : 'made from another picture of it'
        console.log(`${TRIAL.includes(job.id) ? '*' : ' '} ${job.id.padEnd(18)} ${sumOf([job]).padEnd(7)} ${state}`)
    }
    const missing = JOBS.filter((job) => !isDone(ledger, job))
    const trial = JOBS.filter((job) => TRIAL.includes(job.id))
    const spent = Object.values(ledger).flatMap(({ tries }) => tries.map(({ generations }) => generations))
    console.log(`\n* the trial: ${trial.length} calls, ${sumOf(trial)} generations.`)
    console.log(`Everything once: ${JOBS.length} calls, ${sumOf(JOBS)} generations. Still missing: ${sumOf(missing)}.`)
    console.log(`Spent so far: ${spent.reduce((sum, it) => sum + it, 0)}.`)
}

const KEY_HELP = `
PixelLab did not accept the key, or there is none.
In a cloud session: the environment's settings, Network secrets, host api.pixellab.ai, header Authorization, Bearer.
On your own machine: PIXELLAB_KEY=... npm run art -- trial`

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
        const jobs =
            command === 'again'
                ? named
                : JOBS.filter((job) => !isDone(ledger, job) && (command === 'all' || TRIAL.includes(job.id)))
        if (command === 'again' && named.length === 0) {
            throw new Error(`There is no ${id}. The names: ${JOBS.map((job) => job.id).join(', ')}`)
        }
        const at = process.argv.indexOf('--most')
        const most = at === -1 ? (MOST[command] ?? 0) : Number(process.argv[at + 1])
        try {
            const { left, plan } = await balance()
            console.log(`Plan ${plan}, ${left} generations left. This run may spend ${most}.`)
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
