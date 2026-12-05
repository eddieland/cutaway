/**
 * Clip harness. Films every exhibit's clip (`ExhibitClip` in kit): the hook, then the reveal, five to eight seconds,
 * for its gallery card. Each frame is one fixed step of 1/24 s in the page, so the film is the same on any machine
 * however slowly the software renderer draws it. An exhibit that opens a wing of the gallery is filmed a second time,
 * larger and less compressed, for the larger box it plays in there (D75).
 *
 *   npm run clips               every exhibit, into apps/lab/public/clips/, and the wings' films into clips/wing/
 *   npm run clips -- --only frustum  only exhibits whose id contains "frustum"
 *   npm run clips -- --wings    only the wings' films
 *
 * The page draws a frame and holds it (`globalThis.cutawayClip`); the harness screenshots the canvas with its
 * overlays (the Lens's ring) and asks for the next. A second page encodes the frames to H.264 with the browser's own
 * encoder (WebCodecs), with the headline number drawn in a corner, and `mp4.ts` boxes the result. Nothing is
 * installed for this: Chromium ships the encoder, and the box writer is ours.
 *
 * `full` exhibits are drawn off screen on WebGPU and read back, as in the capture (D52); the rest on WebGL 2.
 */
import { mkdir, stat, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
import type { Page } from 'playwright'
import { createServer } from 'vite'

import { WING_INTROS } from '../../../apps/lab/src/landing.ts'
import { CATALOG } from '../../../packages/kit/src/catalog.ts'
import type { CutawayClipFrame } from '../../../packages/kit/src/mount.ts'
import { writeMp4 } from './mp4.ts'
import { SHOTS } from './shots.ts'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const outDir = `${root}apps/lab/public/clips/`
const onlyAt = process.argv.indexOf('--only')
const only = onlyAt === -1 ? '' : (process.argv[onlyAt + 1] ?? '')
const wingsOnly = process.argv.includes('--wings')
const FULL = new Set(CATALOG.filter((meta) => meta.needs === 'full').map((meta) => meta.id))
const exhibits = [...new Set(SHOTS.map((check) => check.exhibit))].filter((id) => id.includes(only))
if (exhibits.length === 0) {
    console.error(`No exhibit id contains "${only}".`)
    process.exit(1)
}

/** The page's size while it is filmed, in CSS pixels: every film has the same framing. */
const WIDTH_CSS = 640
const HEIGHT_CSS = 360
/** Frames a second, as kit films them (`CLIP_FPS`). 24 rather than 30: a dense film's size follows its frame count. */
const FPS = 24
/**
 * The bit rate asked of the encoder. A dense film does not get it: the encoder will not quantize more coarsely than
 * its ceiling, so frames that need more than this at the ceiling make a larger file. The ceiling is the quality that
 * such a film has, and `Film.detail` chooses it (D75).
 */
const BITS_PER_SECOND = 150_000

/** One way of filming a clip. H.264 Constrained Baseline throughout: what every phone decodes in hardware. */
interface Film {
    /** Where its files go, under the clips' directory. */
    readonly dir: string
    /** Device pixels to a CSS pixel on the page while it is filmed. */
    readonly pageScale: number
    /** The film's pixels to a CSS pixel: it is 640 by 360 times this. Below `pageScale`, each is several averaged. */
    readonly scale: number
    /** The lowest H.264 level that holds a picture of that size. */
    readonly codec: string
    /**
     * Give the encoder the content hint "detail", which narrows its quantizers from 12 to 42 (of H.264's 51) to 26 to
     * 35. Without it a dense film sits at 42, and a sparse one drops there for seconds after each beat.
     */
    readonly detail: boolean
}
/** A gallery card is about 320 CSS pixels wide, so its film is twice that: 640 by 360. */
const CARD: Film = { dir: '', pageScale: 1, scale: 1, codec: 'avc1.42E01E', detail: false }
/**
 * A wing's film plays up to 616 CSS pixels wide over a still of 960 by 540, so it is that size. It is drawn at twice
 * the page's size and scaled down: smooth edges take 30 to 45% fewer bytes than the same picture drawn at 960.
 */
const WING: Film = { dir: 'wing/', pageScale: 2, scale: 1.5, codec: 'avc1.42E01F', detail: true }
const OPENS_A_WING = new Set(Object.values(WING_INTROS).map((intro) => intro.exhibit))

const jobs: { readonly id: string; readonly film: Film }[] = []
for (const id of exhibits) {
    if (!wingsOnly) {
        jobs.push({ id, film: CARD })
    }
    if (OPENS_A_WING.has(id)) {
        jobs.push({ id, film: WING })
    }
}
if (jobs.length === 0) {
    console.error(`No exhibit whose id contains "${only}" opens a wing.`)
    process.exit(1)
}

const server = await createServer({
    root: `${root}apps/lab`,
    configFile: `${root}apps/lab/vite.config.ts`,
    // No reloads: a long filming run must not restart because a file changed under it.
    server: { port: 5198, strictPort: true, host: '127.0.0.1', hmr: false, watch: null },
    logLevel: 'warn',
})
await server.listen()
const origin = 'http://127.0.0.1:5198/'
const browser = await chromium.launch({ args: ['--enable-unsafe-webgpu'] })
await mkdir(`${outDir}${WING.dir}`, { recursive: true })

interface EncodedClip {
    readonly avcC: string
    readonly samples: readonly { readonly data: string; readonly key: boolean }[]
}

interface Caption {
    /** The beat's label, top left. */
    readonly label: string
    /** The headline number and what it counts, bottom right. */
    readonly value: string
    readonly of: string
    readonly what: string
}

declare global {
    // oxlint-disable-next-line eslint/no-var, vars-on-top -- only `var` declares a property of globalThis
    var clipEncoder:
        | {
              frame: (png: string, caption: Caption) => Promise<void>
              finish: () => Promise<EncodedClip>
          }
        | undefined
}

/** A page whose only job is to turn PNG frames into H.264 samples. WebCodecs needs a secure origin. */
async function openEncoder(film: Film): Promise<Page> {
    const page = await browser.newPage()
    await page.route(`${origin}__clip-encoder`, (route) =>
        route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>encoder</title>' }),
    )
    await page.goto(`${origin}__clip-encoder`)
    await page.evaluate(
        ([widthCss, heightCss, fps, codec, scale, bitsPerSecond, detail]) => {
            const width = widthCss * scale
            const height = heightCss * scale
            const samples: { data: string; key: boolean }[] = []
            let avcC = ''
            let failure = ''
            // oxlint-disable-next-line unicorn/consistent-function-scoping -- this function body runs in the page
            const toBase64 = (bytes: Uint8Array): string => {
                let binary = ''
                for (const byte of bytes) {
                    binary += String.fromCodePoint(byte)
                }
                return btoa(binary)
            }
            const encoder = new VideoEncoder({
                output(chunk, metadata) {
                    const data = new Uint8Array(chunk.byteLength)
                    chunk.copyTo(data)
                    samples.push({ data: toBase64(data), key: chunk.type === 'key' })
                    const description = metadata?.decoderConfig?.description
                    if (description !== undefined && avcC === '') {
                        const bytes = ArrayBuffer.isView(description)
                            ? new Uint8Array(description.buffer, description.byteOffset, description.byteLength)
                            : new Uint8Array(description)
                        avcC = toBase64(bytes)
                    }
                },
                error(error) {
                    failure = String(error)
                },
            })
            encoder.configure({
                codec,
                width,
                height,
                framerate: fps,
                bitrate: bitsPerSecond,
                latencyMode: 'quality',
                avc: { format: 'avc' },
                ...(detail ? { contentHint: 'detail' } : {}),
            })
            const canvas = new OffscreenCanvas(width, height)
            const context = canvas.getContext('2d')
            let index = 0
            globalThis.clipEncoder = {
                async frame(png, caption) {
                    if (context === null || failure !== '') {
                        throw new Error(failure || 'no 2D context')
                    }
                    const blob = await (await fetch(`data:image/png;base64,${png}`)).blob()
                    const bitmap = await createImageBitmap(blob)
                    context.drawImage(bitmap, 0, 0, width, height)
                    bitmap.close()
                    // The words are laid out in CSS pixels, so they sit the same in a film of any size. A shadow's
                    // blur is the one length a canvas does not scale.
                    context.save()
                    context.scale(scale, scale)
                    context.shadowColor = 'rgba(0, 0, 0, 0.85)'
                    context.shadowBlur = 8 * scale
                    context.fillStyle = '#ffffff'
                    if (caption.value !== '') {
                        context.textAlign = 'right'
                        context.font = '700 38px ui-monospace, "DejaVu Sans Mono", monospace'
                        const of = caption.of === '' ? '' : ` / ${caption.of}`
                        context.fillText(`${caption.value}${of}`, widthCss - 18, heightCss - 44)
                        context.font = '600 20px ui-sans-serif, "DejaVu Sans", sans-serif'
                        context.fillStyle = '#8fd3ff'
                        context.fillText(caption.what.toUpperCase(), widthCss - 18, heightCss - 18)
                    }
                    if (caption.label !== '') {
                        context.textAlign = 'left'
                        context.font = '700 22px ui-sans-serif, "DejaVu Sans", sans-serif'
                        const pad = 10
                        const textWidth = context.measureText(caption.label).width
                        context.shadowBlur = 0
                        context.fillStyle = 'rgba(11, 14, 20, 0.82)'
                        context.beginPath()
                        context.roundRect(14, 14, textWidth + pad * 2, 38, 8)
                        context.fill()
                        context.fillStyle = '#7dff9a'
                        context.fillText(caption.label, 14 + pad, 41)
                    }
                    context.restore()
                    const frame = new VideoFrame(canvas, {
                        timestamp: Math.round((index * 1e6) / fps),
                        duration: Math.round(1e6 / fps),
                    })
                    encoder.encode(frame, { keyFrame: index === 0 })
                    frame.close()
                    index += 1
                    // Keep the queue short, so a slow encoder never holds every frame in memory.
                    while (encoder.encodeQueueSize > 4) {
                        // oxlint-disable-next-line no-await-in-loop -- waiting for the queue to drain
                        await new Promise((resolve) => {
                            setTimeout(resolve, 5)
                        })
                    }
                },
                async finish() {
                    await encoder.flush()
                    encoder.close()
                    if (failure !== '') {
                        throw new Error(failure)
                    }
                    return { avcC, samples }
                },
            }
        },
        [WIDTH_CSS, HEIGHT_CSS, FPS, film.codec, film.scale, BITS_PER_SECOND, film.detail] as const,
    )
    return page
}

function count(n: number | undefined): string {
    return n === undefined ? '' : Math.round(n).toLocaleString('en-US')
}

async function shoot(id: string, film: Film): Promise<{ bytes: number; frames: number }> {
    const warnings: string[] = []
    const page = await browser.newPage({
        viewport: { width: WIDTH_CSS, height: HEIGHT_CSS },
        // Kit draws a clip at the page's own pixel ratio, so this is what gives a film more pixels to start from.
        deviceScaleFactor: film.pageScale,
        reducedMotion: 'reduce',
    })
    page.on('console', (message) => {
        // The software GL driver reports its own stalls as warnings; they are not the page's.
        if ((message.type() === 'warning' || message.type() === 'error') && !message.text().includes('GL Driver')) {
            warnings.push(message.text())
        }
    })
    page.on('pageerror', (error) => warnings.push(String(error)))
    const encoder = await openEncoder(film)
    try {
        const backend = FULL.has(id) ? 'offscreen=1' : 'gl=1'
        await page.goto(`${origin}?x=${id}&clip=1&${backend}`)
        // The link to the source sits over the canvas's corner; the clip is the scene alone.
        await page.addStyleTag({ content: '.cw-repo, .cw-loading { display: none !important; }' })
        const area = page.locator('.cw-exhibit-canvas')
        let frames = 1
        for (let index = 0; index < frames; index++) {
            // oxlint-disable-next-line no-await-in-loop -- one frame at a time, by design
            const handle = await page.waitForFunction(
                (wanted) => {
                    const held = globalThis.cutawayClip
                    return held?.frame === wanted ? held : null
                },
                index,
                { timeout: 180_000, polling: 20 },
            )
            // oxlint-disable-next-line no-await-in-loop -- one frame at a time, by design
            const held: Omit<CutawayClipFrame, 'next'> | null = await handle.jsonValue()
            if (held === null) {
                throw new Error('no clip frame')
            }
            frames = held.frames
            if (held.fps !== FPS) {
                throw new Error(`kit films at ${held.fps} frames a second, the encoder expects ${FPS}`)
            }
            if (warnings.length > 0) {
                throw new Error(`console: ${warnings.join(' | ').slice(0, 300)}`)
            }
            // oxlint-disable-next-line no-await-in-loop -- one frame at a time, by design
            const png = await area.screenshot({ type: 'png' })
            // oxlint-disable-next-line no-await-in-loop -- one frame at a time, by design
            await page.evaluate(() => globalThis.cutawayClip?.next())
            const caption: Caption = {
                label: held.label,
                value: held.headlineLabel === '' ? '' : count(held.counters['headline']),
                of: count(held.counters['headlineOf']),
                what: held.headlineLabel,
            }
            // oxlint-disable-next-line no-await-in-loop -- the encoder takes frames in order
            await encoder.evaluate(([data, words]) => globalThis.clipEncoder?.frame(data, words), [
                png.toString('base64'),
                caption,
            ] as const)
        }
        const encoded = await encoder.evaluate(() => globalThis.clipEncoder?.finish())
        if (encoded === undefined || encoded.avcC === '' || encoded.samples.length !== frames) {
            throw new Error(`the encoder gave ${encoded?.samples.length ?? 0} of ${frames} frames`)
        }
        const mp4 = writeMp4({
            widthPx: WIDTH_CSS * film.scale,
            heightPx: HEIGHT_CSS * film.scale,
            fps: FPS,
            avcC: Buffer.from(encoded.avcC, 'base64'),
            samples: encoded.samples.map((sample) => ({
                data: Buffer.from(sample.data, 'base64'),
                keyFrame: sample.key,
            })),
        })
        await writeFile(`${outDir}${film.dir}${id}.mp4`, mp4)
        return { bytes: mp4.length, frames }
    } finally {
        await page.close()
        await encoder.close()
    }
}

const failures: string[] = []
let totalBytes = 0
for (const { id, film } of jobs) {
    const name = `${film.dir}${id}`
    const startedS = process.uptime()
    try {
        // oxlint-disable-next-line no-await-in-loop -- one film at a time: a software renderer shares one CPU
        const { bytes, frames } = await shoot(id, film)
        totalBytes += bytes
        const tookS = (process.uptime() - startedS).toFixed(0)
        console.log(`ok   ${name}: ${frames} frames, ${(bytes / 1024).toFixed(0)} kB, filmed in ${tookS} s`)
    } catch (error) {
        failures.push(`${name}: ${String(error).slice(0, 300)}`)
        console.log(`FAIL ${name}`)
    }
}

await browser.close()
await server.close()
let onDisk = 0
for (const film of [CARD, WING]) {
    for (const id of CATALOG.map((meta) => meta.id)) {
        // oxlint-disable-next-line no-await-in-loop -- a few dozen small files
        onDisk += await stat(`${outDir}${film.dir}${id}.mp4`).then(
            (file) => file.size,
            () => 0,
        )
    }
}
console.log(`\nFilmed ${(totalBytes / 1024).toFixed(0)} kB; every clip on disk: ${(onDisk / 1024).toFixed(0)} kB`)
if (failures.length > 0) {
    console.error(`\n${failures.length} problem(s):\n${failures.join('\n')}`)
    process.exit(1)
}
