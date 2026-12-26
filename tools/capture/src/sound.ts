// After building the lab, run node --expose-gc tools/capture/src/sound.ts
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { PerformanceObserver } from 'node:perf_hooks'
import { fileURLToPath } from 'node:url'
import { getHeapStatistics } from 'node:v8'

import { chromium } from 'playwright'
import { preview } from 'vite'

import { stress } from '../../../apps/lab/src/old-world/sound/cost.ts'
import { cues, signal } from '../../../apps/lab/src/old-world/sound/voices.ts'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const dir = `${root}.lab/sound`
await mkdir(dir, { recursive: true })
const bytes = cues.reduce((n, id) => n + signal(id).byteLength, 0)
console.log('One complete bank, bytes', bytes)
const { run, mix } = stress()
run(300)
globalThis.gc?.()
const gc = new PerformanceObserver(() => {})
gc.observe({ entryTypes: ['gc'] })
const before = getHeapStatistics().used_heap_size
const start = process.cpuUsage()
run(300)
const cpu = process.cpuUsage(start)
const heap = getHeapStatistics().used_heap_size - before
await new Promise<void>((resolve) => {
    setImmediate(resolve)
})
console.log({
    peak: mix.peak,
    corePercent: (cpu.user + cpu.system) / 1800000,
    heapDeltaBytes: heap,
    gcs: gc.takeRecords().length,
})
gc.disconnect()

const server = await preview({ root: `${root}apps/lab`, preview: { host: '127.0.0.1', port: 4177, strictPort: true } })
const browser = await chromium.launch()
try {
    const page = await browser.newPage({ viewport: { width: 375, height: 812 } })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.addInitScript(() => {
        globalThis.AudioContext = class extends AudioContext {
            constructor(options?: AudioContextOptions) {
                super(options)
                document.body.dataset['audio'] = 'open'
            }
        }
        globalThis.AudioWorkletNode = class extends AudioWorkletNode {
            constructor(ctx: BaseAudioContext, name: string, options?: AudioWorkletNodeOptions) {
                super(ctx, name, options)
                const analyzer = ctx.createAnalyser()
                this.connect(analyzer)
                const pcm = new Float32Array(analyzer.fftSize)
                const timer = setInterval(() => {
                    analyzer.getFloatTimeDomainData(pcm)
                    if (pcm.some((x) => Math.abs(x) > 0.01)) {
                        document.body.dataset['audio'] = 'signal'
                        clearInterval(timer)
                    }
                }, 20)
            }
        }
    })
    await page.goto('http://127.0.0.1:4177/sound.html')
    assert.equal(await page.locator('body').getAttribute('data-audio'), null)
    await page.screenshot({ path: `${dir}/phone.png`, fullPage: true })
    await page.click('#sheet')
    await page.waitForSelector('body[data-audio=signal]')
    await page.waitForSelector('aside[hidden]', { state: 'attached' })
    await page.click('#settings')
    await page.locator('#effects').press('Home')
    await page.locator('#music').press('Home')
    await page.keyboard.press('Escape')
    await page.reload()
    await page.click('#trial button')
    await page.getByText(/Beat 2.*first peck/u).waitFor()
    await page.keyboard.press('a')
    await page.getByText(/Beat 3.*Answer · first/u).waitFor()
    assert.equal(await page.locator('body').getAttribute('data-audio'), null)
    await page.click('#trial button')
    assert.deepEqual(errors, [])
    const cdp = await page.context().newCDPSession(page)
    const measure = async (rate: number) => {
        await cdp.send('Emulation.setCPUThrottlingRate', { rate })
        const percent: number[] = []
        for (let i = 0; i < 6; i++) {
            // oxlint-disable-next-line no-await-in-loop -- Each pass needs an isolated main thread.
            await page.evaluate(() => document.querySelector<HTMLButtonElement>('#cost')?.click())
            // oxlint-disable-next-line no-await-in-loop -- Wait for that pass to finish.
            await page.waitForFunction(() => document.querySelector('#reading')?.textContent.includes('%'))
            // oxlint-disable-next-line no-await-in-loop -- Record the result before the next click replaces it.
            const label = (await page.textContent('#reading')) ?? ''
            percent.push(Number.parseFloat(label.split('·')[1] ?? ''))
        }
        console.log('Chromium throttle', rate, 'warm core %', percent.slice(1))
    }
    await measure(1)
    await measure(6)
} finally {
    await browser.close()
    await server.close()
}
