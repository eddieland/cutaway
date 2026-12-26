/**
 * node tools/boombloom/src/onsets.ts
 * Render each hand drum in rotation, in isolation from the score so every attack is measurable.
 * This exercises the browser's actual sample scheduling. It cannot measure live speaker or input latency.
 */
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
import { createServer } from 'vite'

import { at, endBeat } from '../../../apps/lab/src/boombloom/clock.ts'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const browser = await chromium.launch()
const server = await createServer({
    root,
    configFile: false,
    server: { host: '127.0.0.1', port: 5197 },
    logLevel: 'warn',
})
try {
    await server.listen()
    const page = await browser.newPage()
    const origin = server.resolvedUrls?.local[0]
    assert.ok(origin)
    // Match this file's relative import path and keep the game and its animation loop out of the test.
    const host = new URL('tools/boombloom/src/probe.html', origin)
    await page.route(host.href, (route) =>
        route.fulfill({ contentType: 'text/html', body: '<link rel=icon href=data:,>' }),
    )
    await page.goto(host.href)
    const beats = Array.from({ length: endBeat + 4 }, (_, i) => 3 + at(i - 4))
    const results = await page.evaluate(async (times) => {
        const music = await import('../../../apps/lab/src/boombloom/music.ts')
        async function measure(rate: number) {
            const end = (times.at(-1) ?? 0) + 1
            const ctx = new OfflineAudioContext(1, Math.ceil(end * rate), rate)
            const { drum } = music.createMusic(ctx, ctx.destination)
            const batches: Promise<void>[] = []
            // Keep the live graph small. At each offline pause, queue exactly eight future sources.
            for (let i = 0; i < times.length; i += 8) {
                const batch = times.slice(i, i + 8)
                const queue = () => batch.forEach((time, j) => drum(time, j % 4))
                if (i === 0) {
                    queue()
                } else {
                    batches.push(
                        ctx.suspend((batch[0] ?? 0) - 0.25).then(() => {
                            queue()
                            return ctx.resume()
                        }),
                    )
                }
            }
            const [track] = await Promise.all([ctx.startRendering(), Promise.all(batches)])
            const samples = track.getChannelData(0)
            let maxErrorSamples = 0
            for (const time of times) {
                const target = time * rate
                const first = Math.round(target) - 6
                const edge = samples.subarray(first, first + 96).findIndex((v) => Math.abs(v) > 0.001)
                if (edge === -1) {
                    throw new Error(`Silent attack at ${time} s`)
                }
                // The skin starts at zero. Its first sample above -60 dBFS is the following one.
                maxErrorSamples = Math.max(maxErrorSamples, Math.abs(first + edge - 1 - target))
            }
            return { rate, hits: times.length, maxErrorSamples }
        }
        return Promise.all([measure(44100), measure(48000)])
    }, beats)
    console.table(results)
    for (const result of results) {
        assert.ok(result.maxErrorSamples <= 1)
    }
} finally {
    await browser.close()
    await server.close()
}
