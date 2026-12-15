/**
 * Capture harness. Starts the dev server, opens each shot in headless Chromium, saves a
 * screenshot and the HUD counters, and checks the counters against tools/capture/src/shots.ts.
 *
 *   npm run capture               all shots, into .lab/captures/
 *   npm run capture -- --only frustum  only exhibits whose id contains "frustum"
 *   npm run capture -- --only gallery  only the gallery search check
 *   npm run capture -- --since origin/main  only exhibits the changes since that ref can reach
 *   npm run capture -- --shard 2/4  the second of four slices of the work, for jobs side by side
 *   npm run capture -- --plan 16  print how many slices the work is worth, at most 16, and stop
 *   npm run capture -- --list     print the exhibits that would run, and stop
 *   npm run capture -- --thumbs   also refresh the gallery thumbnails in apps/lab/public/thumbs/
 *   npm run capture -- --webgpu   use the WebGPU backend instead of WebGL 2 (needs a real GPU)
 *   npm run capture -- --offscreen  every shot on WebGPU, rendered off screen and read back
 *
 * Every shot runs at a desktop viewport. The first shot of each exhibit runs again at a
 * phone viewport, because a portrait layout breaks in ways a landscape one does not. A shot
 * fails on a blank canvas, a console warning or error, or a counter outside its range.
 *
 * Spike S2: headless Chromium offers a WebGPU adapter, but on a machine with no GPU the
 * device is lost as soon as a canvas presents. So captures default to three's WebGL 2
 * backend, which is the `basic` tier. A `full` exhibit cannot run there, so its shots run on WebGPU with
 * `offscreen=1`: the renderer draws into an off-screen target, never presents, and the held frame is read back
 * and painted into a 2D canvas for the screenshot (D52). The counters are the same either way.
 */
import { spawnSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
import type { Page } from 'playwright'
import { createServer } from 'vite'

import { CATALOG } from '../../../packages/kit/src/catalog.ts'
import { shard } from './affected.ts'
import type { ResultEntry, SliceReport } from './report.ts'
import { SHOTS } from './shots.ts'
import type { ShotCheck } from './shots.ts'
import { affectedSince } from './since.ts'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const outDir = `${root}.lab/captures/`
const thumbDir = `${root}apps/lab/public/thumbs/`
const wantThumbs = process.argv.includes('--thumbs')
const realGpu = process.argv.includes('--webgpu')
const allOffscreen = process.argv.includes('--offscreen')
const FULL = new Set(CATALOG.filter((meta) => meta.needs === 'full').map((meta) => meta.id))
/**
 * Whether a shot is drawn off screen on WebGPU: `full` exhibits need it on a machine with no GPU, and so does a
 * `basic` exhibit's shot of its compute path.
 */
function offscreen(exhibit: string, check?: ShotCheck): boolean {
    return !realGpu && (allOffscreen || FULL.has(exhibit) || check?.webgpu === true)
}
function backendFor(exhibit: string, check?: ShotCheck): string {
    if (realGpu) {
        return ''
    }
    return offscreen(exhibit, check) ? '&offscreen=1' : '&gl=1'
}
const backend = backendFor('')
/** The value after a flag, or '' if the flag is absent. */
function option(flag: string): string {
    const at = process.argv.indexOf(flag)
    return at === -1 ? '' : (process.argv[at + 1] ?? '')
}
const only = option('--only')
const since = option('--since')
let shots = SHOTS.filter((check) => check.exhibit.includes(only))
// The gallery search check goes by the name "gallery-search", as if it were one more exhibit.
let searchGallery = 'gallery-search'.includes(only)
if (shots.length === 0 && !searchGallery) {
    console.error(`No exhibit id contains "${only}".`)
    process.exit(1)
}
if (since !== '') {
    // Only the exhibits that the changes since that ref can reach (D86).
    const affected = await affectedSince(root, since, [...new Set(SHOTS.map((check) => check.exhibit))])
    const { exhibits } = affected
    if (exhibits !== 'all') {
        shots = shots.filter((check) => exhibits.has(check.exhibit))
        searchGallery &&= affected.gallery
    }
    // On stderr, so that --list prints names and nothing else.
    console.error(`Since ${since}: ${exhibits === 'all' ? 'every exhibit' : `${exhibits.size} exhibit(s)`}.`)
    for (const reason of affected.reasons) {
        console.error(`     ${reason}`)
    }
}
interface View {
    readonly name: 'desktop' | 'phone'
    readonly context: {
        readonly viewport: { readonly width: number; readonly height: number }
        readonly deviceScaleFactor?: number
        readonly isMobile?: boolean
        readonly hasTouch?: boolean
    }
}
const DESKTOP: View = { name: 'desktop', context: { viewport: { width: 960, height: 540 } } }
// A common phone in portrait. Pixel ratio 2 is the cap the renderer applies anyway.
const PHONE: View = {
    name: 'phone',
    context: {
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
    },
}

/** Brightest minus darkest, 0..255, of the picture shrunk to 32 x 32. Below this it is blank. */
const MIN_CONTRAST = 16

/** One thing the capture does: a shot at a viewport, an exhibit's lifecycle check, or the gallery check. */
interface Job {
    readonly kind: 'shot' | 'lifecycle' | 'gallery'
    readonly exhibit: string
    readonly check?: ShotCheck
    readonly view: View
    /** Jobs with the same unit run in the same slice. */
    readonly unit: string
}

/**
 * Roughly how long a shot of the slow exhibits takes on a hosted runner (a software renderer, 2026-12-05); the
 * rest take about 8 s. Only for splitting the work evenly: a wrong number makes one slice slower.
 */
const SLOW_SECONDS_A_SHOT: Readonly<Record<string, number>> = {
    'fewer-pixels': 70,
    swarm: 75,
    horizon: 65,
    blocks: 50,
    'the-tour': 45,
    'many-lights': 35,
    bounce: 35,
    'draw-call-tax': 30,
    'far-enough': 25,
    'no-engine': 25,
    siege: 20,
    'near-and-far': 20,
}
/** What --plan aims a slice at. Setting up a job costs about 90 s, so much shorter slices are mostly setup. */
const SLICE_SECONDS = 240
/**
 * How long a shot may take to say it is ready. It is a wait for a software renderer, not a measure: E5.3's locked
 * shot, 12 frames of 96 layers of fog at full size, took 146 s on one hosted runner and was still drawing, every
 * core busy, at 180 s on two slower ones.
 */
const READY_TIMEOUT_MS = 360_000

/**
 * The shot whose picture this one is compared with, followed to its end: the two must run in one slice, the
 * earlier first.
 */
function comparedWith(check: ShotCheck): string {
    const earlier = SHOTS.find((other) => other.exhibit === check.exhibit && other.shot === check.samePixelsAs?.shot)
    return earlier === undefined || earlier === check ? check.shot : comparedWith(earlier)
}

// Everything the selection asks for, before it is split. The first plain shot of each exhibit is also taken on
// the phone, and each exhibit gets a lifecycle check.
let jobs: Job[] = []
const onPhone = new Set<string>()
for (const check of shots) {
    const unit = `${check.exhibit}/${comparedWith(check)}`
    jobs.push({ kind: 'shot', exhibit: check.exhibit, check, view: DESKTOP, unit })
    if (check.query === undefined && !onPhone.has(check.exhibit)) {
        onPhone.add(check.exhibit)
        jobs.push({ kind: 'shot', exhibit: check.exhibit, check, view: PHONE, unit })
    }
}
for (const exhibit of new Set(shots.map((check) => check.exhibit))) {
    jobs.push({ kind: 'lifecycle', exhibit, view: DESKTOP, unit: `${exhibit}/lifecycle` })
}
for (const view of searchGallery ? [DESKTOP, PHONE] : []) {
    jobs.push({ kind: 'gallery', exhibit: 'gallery-search', view, unit: 'gallery-search' })
}
const secondsOf = (job: Job): number => (job.kind === 'shot' ? (SLOW_SECONDS_A_SHOT[job.exhibit] ?? 8) : 10)
const unitSeconds = new Map<string, number>()
for (const job of jobs) {
    unitSeconds.set(job.unit, (unitSeconds.get(job.unit) ?? 0) + secondsOf(job))
}

if (process.argv.includes('--plan')) {
    // How many slices this work is worth, up to the number given: for CI, which starts that many jobs (D87).
    const seconds = jobs.reduce((sum, job) => sum + secondsOf(job), 0)
    console.log(Math.min(Number(option('--plan')) || 1, Math.ceil(seconds / SLICE_SECONDS)))
    process.exit(0)
}
const [shardIndex = 1, shardCount = 1] = (option('--shard') || '1/1').split('/').map(Number)
if (!(shardIndex >= 1 && shardIndex <= shardCount)) {
    console.error('--shard takes "2/4": the second of four slices.')
    process.exit(1)
}
if (shardCount > 1) {
    const mine = new Set(
        shard([...unitSeconds.keys()], (unit) => unitSeconds.get(unit) ?? 0, shardCount)[shardIndex - 1],
    )
    jobs = jobs.filter((job) => mine.has(job.unit))
}
const emptySlice: SliceReport = { slice: shardIndex, of: shardCount, results: [] }
if (process.argv.includes('--list')) {
    console.log([...new Set(jobs.map((job) => job.exhibit))].join('\n'))
    process.exit(0)
}
if (jobs.length === 0) {
    console.log('Nothing to capture: no change reaches an exhibit.')
    if (shardCount > 1) {
        // A slice with nothing in it still reports, or the merge would count it as lost.
        await mkdir(outDir, { recursive: true })
        await writeFile(`${outDir}slice-${shardIndex}-of-${shardCount}.json`, `${JSON.stringify(emptySlice)}\n`)
    }
    process.exit(0)
}

const server = await createServer({
    root: `${root}apps/lab`,
    configFile: `${root}apps/lab/vite.config.ts`,
    server: { port: 5199, strictPort: true, host: '127.0.0.1' },
    logLevel: 'warn',
})
await server.listen()
const origin = 'http://127.0.0.1:5199/'

const browser = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--enable-logging=stderr'] })
const failures: string[] = []
const results: ResultEntry[] = []
/** Note how one job went: the failures it added since `before`, and how long it took. */
function record(name: string, before: number, startedMs: number): void {
    results.push({ name, seconds: (performance.now() - startedMs) / 1000, problems: failures.slice(before) })
}
await mkdir(outDir, { recursive: true })
if (wantThumbs) {
    await mkdir(thumbDir, { recursive: true })
}

/**
 * What draws WebGL 2 in this browser: the software renderer differs between machines, and a shot that is quick on
 * one can crawl on another, so the log says which this was.
 */
async function glRenderer(): Promise<string> {
    const page = await browser.newPage()
    const name = await page.evaluate(() => {
        const gl = document.createElement('canvas').getContext('webgl2')
        const info = gl?.getExtension('WEBGL_debug_renderer_info')
        const renderer: unknown = gl?.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)
        return typeof renderer === 'string' ? renderer : 'no WebGL 2'
    })
    await page.close()
    return name
}
console.log(`WebGL 2 is drawn by: ${await glRenderer()}`)

async function newPage(warnings: string[], view: View = DESKTOP): Promise<Page> {
    // A capture holds a frame: nothing on the page is caught halfway through a fade.
    const page = await browser.newPage({ ...view.context, reducedMotion: 'reduce' })
    page.on('console', (message) => {
        if (message.type() === 'warning' || message.type() === 'error') {
            warnings.push(message.text())
        }
    })
    page.on('pageerror', (error) => warnings.push(String(error)))
    return page
}

/**
 * While a check runs long, say every half minute what the browser's GPU process is doing: its CPU seconds so far,
 * its memory and its threads. A software renderer that is slow keeps adding CPU seconds, one that is stuck does not,
 * and one that is about to be killed for memory shows it. Returns what stops the watch.
 */
function watchSlow(name: string): () => void {
    const startedMs = performance.now()
    const timer = setInterval(() => {
        try {
            const rows = spawnSync('ps', ['-eo', 'cputimes,rss,nlwp,args'], { encoding: 'utf8' }).stdout
            const gpu = rows.split('\n').find((row) => row.includes('--type=gpu-process'))
            const [cpuS = '?', rssKb = '0', threads = '?'] = (gpu ?? '').trim().split(/\s+/u)
            const seconds = Math.round((performance.now() - startedMs) / 1000)
            const memoryMb = Math.round(Number(rssKb) / 1024)
            console.log(`     ${name} at ${seconds} s: GPU process ${cpuS} CPU s, ${memoryMb} MB, ${threads} threads`)
        } catch {
            // Where there is no `ps` there is nothing to read, and a watch must not end the run it watches.
        }
    }, 30_000)
    return () => clearInterval(timer)
}

/**
 * A check that threw, usually a shot that never got ready: add what the page said and what it shows, which are the
 * only clues there are. The page may be stuck, so each look at it gives up after a while.
 */
async function explainFailure(page: Page, name: string, warnings: readonly string[]): Promise<void> {
    for (const text of warnings.slice(0, 8)) {
        failures.push(`${name}: console: ${text.slice(0, 300)}`)
    }
    const shows = await page
        .locator('.cw-ui')
        .first()
        .textContent({ timeout: 10_000 })
        .catch((error: unknown) => `nothing: ${String(error).slice(0, 100)}`)
    // Whether the page still draws frames at all, or is stuck inside one.
    const framesIn5S = await Promise.race([
        page.evaluate(
            () =>
                new Promise<number>((resolve) => {
                    let count = 0
                    const tick = (): void => {
                        count += 1
                        requestAnimationFrame(tick)
                    }
                    requestAnimationFrame(tick)
                    setTimeout(() => resolve(count), 5000)
                }),
        ),
        new Promise<number>((resolve) => {
            setTimeout(() => resolve(-1), 30_000)
        }),
    ]).catch(() => -1)
    // How far the page got: the last files it fetched, and whether its canvas has drawn a first frame.
    const reached = await page
        .evaluate(() => {
            const fetched = performance.getEntriesByType('resource').map((entry) => entry.name.split('/').at(-1))
            const arriving = document.querySelector('canvas.cw-canvas')?.classList.contains('is-arriving')
            const last = fetched.slice(-8).join(' ')
            // Asking a canvas for the kind of context it already has returns that context.
            const lost = document.querySelector('canvas')?.getContext('webgl2')?.isContextLost()
            const drew = `first frame drawn: ${arriving !== true}; WebGL context lost: ${lost}`
            return `${fetched.length} files, the last ${last}; ${drew}`
        })
        .catch((error: unknown) => `unknown: ${String(error).slice(0, 100)}`)
    // What the page reported to the dev server (errors, rejections, warnings), which the console does not always show.
    const reports = await readFile(`${root}.lab/device.ndjson`, 'utf8').catch(() => '')
    for (const line of reports.trim().split('\n').slice(-4)) {
        failures.push(`${name}: reported: ${line.slice(0, 400)}`)
    }
    // The browser's own stderr, where a GPU process that dies says why. Playwright writes it to the file DEBUG_FILE
    // names when DEBUG is pw:browser, which CI sets. The page's console is in it too: left out, it is reported above.
    const logged = await readFile(process.env['DEBUG_FILE'] ?? '', 'utf8').catch(() => '')
    const stderr = logged
        .split('\n')
        .filter((line) => line.includes('[err]') && !/:CONSOLE:|dbus|GL Driver Message/u.test(line))
    for (const line of stderr.slice(-12)) {
        failures.push(`${name}: the browser logged: ${line.slice(0, 300)}`)
    }
    failures.push(
        `${name}: explained at ${new Date().toISOString().slice(11, 19)}`,
        `${name}: animation frames in 5 s: ${framesIn5S} (-1 if the page did not answer in 30 s)`,
        `${name}: the page fetched ${reached}`,
        `${name}: the page shows: ${(shows ?? '').replaceAll(/\s+/gu, ' ').slice(0, 600)}`,
    )
    await page.screenshot({ path: `${outDir}${name}-failed.png`, timeout: 20_000 }).catch(() => null)
}

/**
 * How much the picture varies. A canvas that rendered nothing is one flat color, and so is
 * one that lost its device. The browser decodes the PNG, so no image library is needed.
 */
function contrastOf(page: Page, png: Buffer): Promise<number> {
    return page.evaluate(async (base64) => {
        const response = await fetch(`data:image/png;base64,${base64}`)
        const bitmap = await createImageBitmap(await response.blob())
        const size = 32
        const context = new OffscreenCanvas(size, size).getContext('2d')
        if (context === null) {
            return -1
        }
        context.drawImage(bitmap, 0, 0, size, size)
        const pixels = context.getImageData(0, 0, size, size).data
        let darkest = 255
        let brightest = 0
        for (let i = 0; i < pixels.length; i += 4) {
            const level = ((pixels[i] ?? 0) + (pixels[i + 1] ?? 0) + (pixels[i + 2] ?? 0)) / 3
            darkest = Math.min(darkest, level)
            brightest = Math.max(brightest, level)
        }
        return Math.round(brightest - darkest)
    }, png.toString('base64'))
}

interface PixelDiff {
    /** Pixels that are not exactly equal. -1 if the pictures are not the same size. */
    readonly different: number
    /** Of those, pixels where some channel is more than the tolerance apart: a difference one could see. */
    readonly visible: number
    /** The first picture dimmed, with visible differences in magenta and the rest in blue. Base64 PNG. */
    readonly diffPng: string
}

/** Compare two pictures of the same size, pixel by pixel. */
function differingPixels(page: Page, a: Buffer, b: Buffer, tolerance: number): Promise<PixelDiff> {
    return page.evaluate(
        async ([first, second, levels]) => {
            // oxlint-disable-next-line unicorn/consistent-function-scoping -- this function body runs in the page
            const read = async (base64: string): Promise<ImageData | null> => {
                const response = await fetch(`data:image/png;base64,${base64}`)
                const bitmap = await createImageBitmap(await response.blob())
                const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')
                context?.drawImage(bitmap, 0, 0)
                return context?.getImageData(0, 0, bitmap.width, bitmap.height) ?? null
            }
            const [one, two] = await Promise.all([read(first), read(second)])
            if (one === null || two === null || one.width !== two.width || one.height !== two.height) {
                return { different: -1, visible: -1, diffPng: '' }
            }
            let different = 0
            let visible = 0
            for (let i = 0; i < one.data.length; i += 4) {
                const apart = Math.max(
                    Math.abs((one.data[i] ?? 0) - (two.data[i] ?? 0)),
                    Math.abs((one.data[i + 1] ?? 0) - (two.data[i + 1] ?? 0)),
                    Math.abs((one.data[i + 2] ?? 0) - (two.data[i + 2] ?? 0)),
                )
                different += apart > 0 ? 1 : 0
                visible += apart > levels ? 1 : 0
                one.data[i] = apart > levels ? 255 : (one.data[i] ?? 0) / 3
                one.data[i + 1] = apart > 0 ? 0 : (one.data[i + 1] ?? 0) / 3
                one.data[i + 2] = apart > 0 ? 255 : (one.data[i + 2] ?? 0) / 3
            }
            const canvas = new OffscreenCanvas(one.width, one.height)
            canvas.getContext('2d')?.putImageData(one, 0, 0)
            const bytes = new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer())
            let binary = ''
            for (const byte of bytes) {
                binary += String.fromCodePoint(byte)
            }
            return { different, visible, diffPng: btoa(binary) }
        },
        [a.toString('base64'), b.toString('base64'), tolerance] as const,
    )
}

/** The scene of each desktop shot taken so far, for shots that must match an earlier one. */
const scenes = new Map<string, Buffer>()

/**
 * Remember this shot's scene, and if it must match an earlier one, count the pixels that do not. Returns a
 * note for the log line.
 */
async function compareScene(page: Page, check: ShotCheck, png: Buffer, problems: string[]): Promise<string> {
    scenes.set(`${check.exhibit}-${check.shot}`, png)
    const same = check.samePixelsAs
    if (same === undefined) {
        return ''
    }
    const other = scenes.get(`${check.exhibit}-${same.shot}`)
    if (other === undefined) {
        problems.push(`nothing to compare with: "${same.shot}" must come earlier in shots.ts`)
        return ''
    }
    const { different, visible, diffPng } = await differingPixels(page, png, other, same.tolerance)
    if (different !== 0 && diffPng !== '') {
        await writeFile(`${outDir}${check.exhibit}-${check.shot}-diff.png`, Buffer.from(diffPng, 'base64'))
    }
    if (visible < 0 || visible > same.atMost) {
        const found = `${visible} pixels differ from "${same.shot}" by more than ${same.tolerance}`
        problems.push(`${found}, expected at most ${same.atMost}`)
    }
    return `, ${different} pixels differ from "${same.shot}", ${visible} by more than ${same.tolerance} of 255`
}

// Shots run one at a time on purpose: a software renderer shares one CPU budget.
for (const { check, view } of jobs) {
    if (check === undefined) {
        continue
    }
    const before = failures.length
    const startedMs = performance.now()
    const phone = view.name === 'phone'
    const suffix = `${check.query === undefined ? '' : '-url'}${phone ? '-phone' : ''}`
    const name = `${check.exhibit}-${check.shot}${suffix}`
    const size = `${view.context.viewport.width}x${view.context.viewport.height}`
    const warnings: string[] = []
    // oxlint-disable-next-line no-await-in-loop -- sequential by design, see above
    const page = await newPage(warnings, view)
    const extra = check.query === undefined ? '' : `&${check.query}`
    const stopWatching = watchSlow(name)
    try {
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        await page.goto(`${origin}?x=${check.exhibit}&shot=${check.shot}${backendFor(check.exhibit, check)}${extra}`)
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        const handle = await page.waitForFunction(
            () => (globalThis.cutawayProbe?.ready === true ? globalThis.cutawayProbe : null),
            null,
            { timeout: READY_TIMEOUT_MS },
        )
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        const probe = await handle.jsonValue()
        if (probe === null) {
            throw new Error('no probe')
        }
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        await page.screenshot({ path: `${outDir}${name}.png` })
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        await writeFile(`${outDir}${name}.json`, `${JSON.stringify(probe, null, 2)}\n`)
        // The scene alone, without the interface or the link to the source: for the blank check, for comparing
        // two shots, and for thumbnails.
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        await page.addStyleTag({ content: '.cw-ui, .cw-overlays, .cw-repo { display: none !important; }' })
        const canvas = page.locator(offscreen(check.exhibit, check) ? 'canvas.cw-canvas-readback' : 'canvas.cw-canvas')
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        const png = await canvas.screenshot({ type: 'png' })
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        const contrast = await contrastOf(page, png)
        if (wantThumbs && check.thumb === true && !phone) {
            // oxlint-disable-next-line no-await-in-loop -- sequential by design
            await canvas.screenshot({ path: `${thumbDir}${check.exhibit}.jpg`, type: 'jpeg', quality: 72 })
        }
        const problems: string[] = []
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        const compared = phone || check.query !== undefined ? '' : await compareScene(page, check, png, problems)
        if (contrast < MIN_CONTRAST) {
            problems.push(`blank canvas: contrast ${contrast}, expected at least ${MIN_CONTRAST}`)
        }
        // The exhibit's own off-screen targets (D73): saved beside the screenshot, and checked for blankness too.
        for (const picture of check.pictures ?? []) {
            // oxlint-disable-next-line no-await-in-loop -- sequential by design
            const dataUrl = await page.evaluate((wanted) => {
                for (const kept of document.querySelectorAll('canvas')) {
                    if (kept.classList.contains('cw-shot-picture') && kept.dataset['name'] === wanted) {
                        return kept.toDataURL('image/png')
                    }
                }
                return ''
            }, picture)
            if (dataUrl === '') {
                problems.push(`no picture "${picture}" was handed over`)
                continue
            }
            const bytes = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64')
            // oxlint-disable-next-line no-await-in-loop -- sequential by design
            await writeFile(`${outDir}${name}.${picture}.png`, bytes)
            // oxlint-disable-next-line no-await-in-loop -- sequential by design
            const pictureContrast = await contrastOf(page, bytes)
            if (pictureContrast < MIN_CONTRAST) {
                problems.push(`blank picture "${picture}": contrast ${pictureContrast}`)
            }
        }
        // Counts depend on the screen's shape, so a phone run only checks the ranges written for it.
        const expect = phone ? (check.phone ?? {}) : check.expect
        for (const [key, [min, max]] of Object.entries(expect)) {
            const value = probe.counters[key]
            if (value === undefined || value < min || value > max) {
                problems.push(`${key} = ${value}, expected ${min}..${max}`)
            }
        }
        const errors = warnings.filter((text) => !text.includes('GL Driver Message'))
        for (const text of errors) {
            problems.push(`console: ${text.slice(0, 200)}`)
        }
        // drawCalls and triangles are renderer.info.render for the frame, as the HUD shows them.
        const { drawCalls = -1, triangles = -1 } = probe.counters
        const status = problems.length === 0 ? 'ok  ' : 'FAIL'
        const numbers = `${drawCalls} draw calls, ${triangles} triangles, contrast ${contrast}${compared}`
        console.log(`${status} ${name} (${probe.backend}, ${size}) ${numbers}`)
        // Per pass (D57): GPU timestamp queries off screen on WebGPU, the main thread's submit time on WebGL 2. Either
        // way a software renderer's, so they say what is drawn and in what share, never how fast a phone is.
        const passes = Object.entries(probe.passes)
            .map(([label, ms]) => `${label} ${ms.toFixed(2)}`)
            .join(', ')
        console.log(`     passes, ${probe.passSource} ms: ${passes === '' ? 'none settled' : passes}`)
        for (const problem of problems) {
            failures.push(`${name}: ${problem}`)
        }
    } catch (error) {
        failures.push(`${name}: ${String(error).slice(0, 300)}`)
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        await explainFailure(page, name, warnings)
        console.log(`FAIL ${name}`)
    }
    stopWatching()
    // oxlint-disable-next-line no-await-in-loop -- sequential by design
    await page.close()
    record(name, before, startedMs)
}

// Lifecycle: open an exhibit from the gallery, go back, and listen for the leak warning.
for (const { kind, exhibit } of jobs) {
    if (kind !== 'lifecycle') {
        continue
    }
    const before = failures.length
    const startedMs = performance.now()
    const warnings: string[] = []
    // oxlint-disable-next-line no-await-in-loop -- sequential by design
    const page = await newPage(warnings)
    try {
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        await page.goto(`${origin}?x=${exhibit}${backendFor(exhibit)}`)
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        await page.locator('.cw-topbar .cw-icon-button').click({ timeout: 120_000 })
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        await page.locator('.cw-hero-stat:not(.is-pending)').waitFor({ timeout: 120_000 })
        const leaks = warnings.filter((text) => text.includes('left GPU resources'))
        console.log(`${leaks.length === 0 ? 'ok  ' : 'FAIL'} ${exhibit} dispose leaves nothing behind`)
        failures.push(...leaks)
    } catch (error) {
        failures.push(`${exhibit} lifecycle: ${String(error).slice(0, 300)}`)
        console.log(`FAIL ${exhibit} lifecycle`)
    }
    // oxlint-disable-next-line no-await-in-loop -- sequential by design
    await page.close()
    record(`${exhibit}-lifecycle`, before, startedMs)
}

// Gallery search, at both viewports: the "/" shortcut, a query that narrows the list, one that empties it, and the
// way back. Then the section navigator.
for (const { kind, view } of jobs) {
    if (kind !== 'gallery') {
        continue
    }
    const before = failures.length
    const startedMs = performance.now()
    const name = `gallery-search${view.name === 'phone' ? '-phone' : ''}`
    const warnings: string[] = []
    // oxlint-disable-next-line no-await-in-loop -- sequential by design
    const page = await newPage(warnings, view)
    try {
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        await gallerySearch(page, name, warnings)
        console.log(`ok   ${name}`)
    } catch (error) {
        failures.push(`${name}: ${String(error).slice(0, 300)}`)
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        await explainFailure(page, name, warnings)
        console.log(`FAIL ${name}`)
    }
    // oxlint-disable-next-line no-await-in-loop -- sequential by design
    await page.close()
    record(name, before, startedMs)
}

async function gallerySearch(page: Page, name: string, warnings: readonly string[]): Promise<void> {
    await page.goto(`${origin}?${backend.slice(1)}`)
    const input = page.locator('.cw-search input')
    const cards = page.locator('.cw-card')
    const total = await cards.count()
    await page.locator('.cw-hero-stat:not(.is-pending)').waitFor({ timeout: 120_000 })
    await page.keyboard.press('/')
    if (!(await input.evaluate((node) => node === document.activeElement))) {
        throw new Error('"/" did not focus the search')
    }
    // "LOD" is not in E2.6's text, but "Level of detail" is.
    await input.fill('lod')
    await page.locator('.cw-search').evaluate((node) => node.scrollIntoView({ block: 'start' }))
    await page.screenshot({ path: `${outDir}${name}.png` })
    const shown = await cards.locator('visible=true').locator('.cw-card-number').allTextContents()
    if (shown.length === 0 || shown.length >= total || !shown.includes('E2.6')) {
        throw new Error(`"lod" shows ${shown.length} of ${total} cards, expected E2.6 among them: ${shown.join(' ')}`)
    }
    await input.fill('zzzz')
    await page.locator('.cw-search-empty').waitFor({ state: 'visible', timeout: 1000 })
    await page.locator('.cw-search-clear').click()
    const after = await cards.locator('visible=true').count()
    if (after !== total || (await input.inputValue()) !== '') {
        throw new Error(
            `"Show every exhibit" left ${after} of ${total} cards and the query "${await input.inputValue()}"`,
        )
    }
    await sectionNav(page, name.replace('search', 'nav'))
    const errors = warnings.filter((text) => !text.includes('GL Driver Message'))
    if (errors.length > 0) {
        throw new Error(`console: ${errors.join(' | ').slice(0, 200)}`)
    }
}

/** The floating section navigator: hidden over the hero, opens past it, and its entries scroll to their wings. */
async function sectionNav(page: Page, name: string): Promise<void> {
    const toggle = page.locator('.cw-jump-toggle')
    await page.evaluate(() => window.scrollTo(0, 0))
    await toggle.waitFor({ state: 'hidden', timeout: 2000 })
    await page
        .locator('.cw-wing')
        .first()
        .evaluate((node) => node.scrollIntoView({ block: 'start' }))
    await toggle.click()
    // The list pops open with a short animation; the picture waits for it to end.
    await page
        .locator('.cw-jump-list')
        .evaluate((node) => Promise.all(node.getAnimations().map((animation) => animation.finished)))
    await page.screenshot({ path: `${outDir}${name}.png` })
    const current = await page.locator('.cw-jump-item[aria-current]').allTextContents()
    if (current.length !== 1) {
        throw new Error(`the navigator marks ${current.length} sections as the one being read`)
    }
    const entries = page.locator('.cw-jump-item')
    const wings = page.locator('.cw-wing')
    const last = (await wings.count()) - 1
    // Entry 0 is the search, so wing n is entry n + 1.
    await entries.nth(last + 1).click()
    await page.waitForFunction(
        (index) => {
            const top = document.querySelectorAll('.cw-wing')[index]?.getBoundingClientRect().top
            return top !== undefined && Math.abs(top) < 4
        },
        last,
        { timeout: 5000 },
    )
    if (await page.locator('.cw-jump-list').isVisible()) {
        throw new Error('the navigator stayed open after a jump')
    }
    await toggle.click()
    await page.keyboard.press('Escape')
    if (await page.locator('.cw-jump-list').isVisible()) {
        throw new Error('Escape did not close the navigator')
    }
}

await browser.close()
await server.close()
// What this slice did, for the merge (D87). Written last: a slice that died leaves no file, and the merge says so.
const sliceReport: SliceReport = { ...emptySlice, results }
await writeFile(`${outDir}slice-${shardIndex}-of-${shardCount}.json`, `${JSON.stringify(sliceReport, null, 2)}\n`)
if (failures.length > 0) {
    console.error(`\n${failures.length} problem(s):\n${failures.join('\n')}`)
    process.exit(1)
}
console.log(`\nAll captures passed. Screenshots and counters are in .lab/captures/`)
