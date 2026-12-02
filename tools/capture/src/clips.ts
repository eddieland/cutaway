/**
 * Clip harness. Films every exhibit's clip (`ExhibitClip` in kit): the hook, then the reveal, five to eight seconds,
 * for its gallery card. Each frame is one fixed step of 1/24 s in the page, so the film is the same on any machine
 * however slowly the software renderer draws it.
 *
 *   npm run clips               every exhibit, into apps/lab/public/clips/
 *   npm run clips -- --only 02  only exhibits whose id contains "02"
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

import { CATALOGUE } from '../../../packages/kit/src/catalogue.ts'
import type { CutawayClipFrame } from '../../../packages/kit/src/mount.ts'
import { writeMp4 } from './mp4.ts'
import { SHOTS } from './shots.ts'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const outDir = `${root}apps/lab/public/clips/`
const onlyAt = process.argv.indexOf('--only')
const only = onlyAt === -1 ? '' : (process.argv[onlyAt + 1] ?? '')
const FULL = new Set(CATALOGUE.filter((meta) => meta.needs === 'full').map((meta) => meta.id))
const exhibits = [...new Set(SHOTS.map((check) => check.exhibit))].filter((id) => id.includes(only))
if (exhibits.length === 0) {
    console.error(`No exhibit id contains "${only}".`)
    process.exit(1)
}

/** The film's size. A gallery card is about 320 CSS pixels wide, so this is twice that. */
const WIDTH_PX = 640
const HEIGHT_PX = 360
/** H.264 Constrained Baseline, level 3.0: what every phone decodes in hardware. */
const CODEC = 'avc1.42E01E'
/**
 * Frames a second, as kit films them (`CLIP_FPS`). 24 rather than 30: the size of a clip follows its frame count,
 * because the browser's H.264 encoder holds its own quality and ignores a requested bit rate.
 */
const FPS = 24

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
await mkdir(outDir, { recursive: true })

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
async function openEncoder(): Promise<Page> {
    const page = await browser.newPage()
    await page.route(`${origin}__clip-encoder`, (route) =>
        route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>encoder</title>' }),
    )
    await page.goto(`${origin}__clip-encoder`)
    await page.evaluate(
        ([width, height, fps, codec]) => {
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
                bitrate: 150_000,
                latencyMode: 'quality',
                avc: { format: 'avc' },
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
                    context.shadowColor = 'rgba(0, 0, 0, 0.85)'
                    context.shadowBlur = 8
                    context.fillStyle = '#ffffff'
                    if (caption.value !== '') {
                        context.textAlign = 'right'
                        context.font = '700 38px ui-monospace, "DejaVu Sans Mono", monospace'
                        const of = caption.of === '' ? '' : ` / ${caption.of}`
                        context.fillText(`${caption.value}${of}`, width - 18, height - 44)
                        context.font = '600 20px ui-sans-serif, "DejaVu Sans", sans-serif'
                        context.fillStyle = '#8fd3ff'
                        context.fillText(caption.what.toUpperCase(), width - 18, height - 18)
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
                    context.shadowBlur = 0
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
        [WIDTH_PX, HEIGHT_PX, FPS, CODEC] as const,
    )
    return page
}

function count(n: number | undefined): string {
    return n === undefined ? '' : Math.round(n).toLocaleString('en-US')
}

async function film(id: string): Promise<{ bytes: number; frames: number }> {
    const warnings: string[] = []
    const page = await browser.newPage({ viewport: { width: WIDTH_PX, height: HEIGHT_PX }, reducedMotion: 'reduce' })
    page.on('console', (message) => {
        // The software GL driver reports its own stalls as warnings; they are not the page's.
        if ((message.type() === 'warning' || message.type() === 'error') && !message.text().includes('GL Driver')) {
            warnings.push(message.text())
        }
    })
    page.on('pageerror', (error) => warnings.push(String(error)))
    const encoder = await openEncoder()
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
            widthPx: WIDTH_PX,
            heightPx: HEIGHT_PX,
            fps: FPS,
            avcC: Buffer.from(encoded.avcC, 'base64'),
            samples: encoded.samples.map((sample) => ({
                data: Buffer.from(sample.data, 'base64'),
                keyFrame: sample.key,
            })),
        })
        await writeFile(`${outDir}${id}.mp4`, mp4)
        return { bytes: mp4.length, frames }
    } finally {
        await page.close()
        await encoder.close()
    }
}

const failures: string[] = []
let totalBytes = 0
for (const id of exhibits) {
    const startedS = process.uptime()
    try {
        // oxlint-disable-next-line no-await-in-loop -- one exhibit at a time: a software renderer shares one CPU
        const { bytes, frames } = await film(id)
        totalBytes += bytes
        const tookS = (process.uptime() - startedS).toFixed(0)
        console.log(`ok   ${id}: ${frames} frames, ${(bytes / 1024).toFixed(0)} kB, filmed in ${tookS} s`)
    } catch (error) {
        failures.push(`${id}: ${String(error).slice(0, 300)}`)
        console.log(`FAIL ${id}`)
    }
}

await browser.close()
await server.close()
let onDisk = 0
for (const id of CATALOGUE.map((meta) => meta.id)) {
    // oxlint-disable-next-line no-await-in-loop -- a few dozen small files
    onDisk += await stat(`${outDir}${id}.mp4`).then(
        (file) => file.size,
        () => 0,
    )
}
console.log(`\nFilmed ${(totalBytes / 1024).toFixed(0)} kB; every clip on disk: ${(onDisk / 1024).toFixed(0)} kB`)
if (failures.length > 0) {
    console.error(`\n${failures.length} problem(s):\n${failures.join('\n')}`)
    process.exit(1)
}
