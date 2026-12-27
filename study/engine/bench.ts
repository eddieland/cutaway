import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'

import type { CDPSession, Page } from 'playwright'

import { AMBER, PULSE, SAVE, START, END } from './breaker/room.ts'
import { browser, bundle, serve } from './bundle.ts'
import { contrast } from './contrast.ts'
import { controlEntry } from './controls.ts'

const viewport = { width: 390, height: 844 }
const rate = 4
const quick = process.argv.includes('--quick')
const count = quick ? 4 : 24
const controls = process.argv.includes('--control')
const report = controls ? 'controls' : quick ? 'quick' : 'results'
const rounds = controls ? ['ef'] : quick ? ['abcd'] : ['abcd', 'dcba', 'bdac']
const samples: Awaited<ReturnType<typeof sample>>[] = []

// Advance every 120 Hz simulation tick, including between photographs. Render only the last chunk.
function advance(page: Page, ticks: number) {
    return page.evaluate((total) => {
        let n = total
        do {
            const take = Math.min(n, 12)
            globalThis.study.frame(take / 120, n <= 12)
            n -= take
        } while (n > 0)
        // Flush each untimed draw, including the ten restarts, before issuing another command.
        const gl = document.querySelector('canvas')?.getContext('webgl2')
        if (!gl) {
            throw new Error('No WebGL 2')
        }
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
        return globalThis.study.state()
    }, ticks)
}

function measure(page: Page) {
    return page.evaluate((frames) => {
        const gl = document.querySelector('canvas')?.getContext('webgl2')
        if (!gl) {
            throw new Error('No WebGL 2')
        }
        const pixel = new Uint8Array(4)
        // Flush any untimed advance before the first sample, too.
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
        const submit: number[] = []
        const complete: number[] = []
        return new Promise<{ submit: number[]; complete: number[] }>((resolve) => {
            const frame = () => {
                const start = performance.now()
                globalThis.study.frame(1 / 60)
                submit.push(Math.round((performance.now() - start) * 10) / 10)
                // Drain queued work before stopping the timer. Software GL can queue many frames.
                gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
                complete.push(Math.round((performance.now() - start) * 10) / 10)
                if (complete.length === frames) {
                    resolve({ submit, complete })
                } else {
                    requestAnimationFrame(frame)
                }
            }
            requestAnimationFrame(frame)
        })
    }, count)
}

async function picture(page: Page, id: string) {
    // Submit the same pose again so even a compositor one frame behind can only show that pose.
    await advance(page, 0)
    await page.evaluate(
        () =>
            new Promise<void>((ok) => {
                requestAnimationFrame(() => {
                    requestAnimationFrame(() => ok())
                })
            }),
    )
    // A completed GL command can still be waiting for the compositor behind the already updated DOM.
    const first = await page.screenshot()
    const png = await page.screenshot()
    if (!first.equals(png)) {
        assert.ok(png.equals(await page.screenshot()), 'Unstable composite')
    }
    await writeFile(`dist/${id}.png`, png)
    const range = await contrast(page, png)
    assert.ok(range > 60)
    return range
}

async function readMemory(cdp: CDPSession) {
    await cdp.send('HeapProfiler.collectGarbage')
    const { usedSize, backingStorageSize } = await cdp.send('Runtime.getHeapUsage')
    const { nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters')
    return { usedSize, backingStorageSize, nodes, jsEventListeners }
}

async function restarts(page: Page, cdp: CDPSession) {
    const before = await readMemory(cdp)
    for (let i = 0; i < 10; i++) {
        // oxlint-disable-next-line no-await-in-loop -- reset through the real key handler then draw each new ride.
        await page.keyboard.press('r')
        // oxlint-disable-next-line no-await-in-loop -- the next restart depends on this frame.
        const start = await advance(page, 2)
        assert.equal(start.score, 0)
        assert.equal(start.paused, false)
        assert.ok(start.x > START && start.x < START + 1)
    }
    assert.match((await page.locator('.best').textContent()) ?? '', /BEST\s+4/u)
    const after = await readMemory(cdp)
    return { before, after }
}

async function replay(page: Page, cdp: CDPSession, id: string) {
    await page.locator('.resume').tap()
    assert.equal((await advance(page, 0)).paused, false)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 325, y: 560 }] })
    const approach = await advance(page, 340)
    assert.equal(approach.lean, 0.25)
    const range = await picture(page, id)
    const first = await advance(page, 140)
    assert.equal(first.lean, 0.25)
    assert.equal(first.score, 1)
    assert.equal(first.color, AMBER)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.locator('.pause').tap()
    const held = await advance(page, 12)
    assert.equal(held.paused, true)
    assert.equal(held.time, first.time)
    await page.locator('.resume').tap()
    assert.equal((await advance(page, 0)).paused, false)
    await page.keyboard.down('ArrowLeft')
    const left = await advance(page, 40)
    assert.equal(left.lean, -0.25)
    await page.keyboard.up('ArrowLeft')
    await page.mouse.move(325, 560)
    await page.mouse.down()
    const near = await advance(page, 80)
    assert.equal(near.lean, 0.25)
    await advance(page, 70 - 2 * count)
    const frames = await measure(page)
    const second = await advance(page, 6)
    assert.equal(second.score, 2)
    assert.equal(second.color, PULSE)
    await picture(page, `${id}-burst`)
    await advance(page, 574)
    await page.mouse.up()
    const end = await advance(page, 120)
    assert.ok(end.paused && end.x >= END)
    assert.equal(end.score, 4)
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), SAVE), '4')
    const sounds = await page.evaluate(() => document.body.dataset['sounds'])
    assert.equal(sounds, 'triangle sawtooth triangle sawtooth')
    return { approach, first, near, second, end, range, sounds, ...frames }
}

async function sample(id: string, round: number) {
    const entry = controls ? await controlEntry(id) : `import '../../${id}/main.ts'`
    const { files, bytes } = await bundle(id, entry, '')
    const site = await serve(files)
    const client = await browser()
    environment.chrome = client.version()
    const page = await client.newPage({ viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })
    page.setDefaultTimeout(120000)
    const issues: string[] = []
    page.on('console', (m) => {
        if (m.type() === 'warning' || m.type() === 'error') {
            issues.push(m.text())
        }
    })
    page.on('pageerror', (e) => issues.push(e.message))
    try {
        const cdp = await page.context().newCDPSession(page)
        await cdp.send('Emulation.setCPUThrottlingRate', { rate })
        await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
        await page.addInitScript(() => {
            // oxlint-disable-next-line typescript/unbound-method -- call below restores the original receiver.
            const start = OscillatorNode.prototype.start
            OscillatorNode.prototype.start = function (when) {
                const data = document.body.dataset
                data['sounds'] = [data['sounds'], this.type].filter(Boolean).join(' ')
                start.call(this, when)
            }
        })
        await page.goto(`${site.url}?step`)
        await page.waitForFunction(() => Boolean(globalThis.study))
        const { firstMs, encoded, width, height } = await page.evaluate(() => {
            const canvas = document.querySelector('canvas')
            const resources = [
                ...performance.getEntriesByType('navigation'),
                ...performance.getEntriesByType('resource'),
            ]
            const total = resources.reduce(
                (n, r) => n + (r instanceof PerformanceResourceTiming ? r.encodedBodySize : 0),
                0,
            )
            return {
                firstMs: Math.round(globalThis.study.firstMs),
                encoded: total,
                width: canvas?.width,
                height: canvas?.height,
            }
        })
        assert.deepEqual({ width, height }, viewport)
        assert.equal(encoded, bytes)
        process.stdout.write(`${round} ${id} ${bytes} B, first ${firstMs} ms\n`)
        const run = await replay(page, cdp, id)
        const memory = await restarts(page, cdp)
        assert.deepEqual(issues, [])
        return { round, id, bytes, firstMs, ...run, memory }
    } finally {
        await client.close()
        site.close()
    }
}

function compare(result: Awaited<ReturnType<typeof sample>>) {
    if (samples[0]) {
        for (const stage of ['approach', 'first', 'near', 'second', 'end'] as const) {
            assert.deepEqual(result[stage], samples[0][stage])
        }
    }
}

const environment = { date: new Date().toISOString(), chrome: '', viewport, rate, count }
for (const [index, order] of rounds.entries()) {
    for (const id of order) {
        // oxlint-disable-next-line no-await-in-loop -- one SwiftShader device. Alternate the order across trials.
        const result = await sample(id, index + 1)
        compare(result)
        samples.push(result)
        const json = JSON.stringify({ environment, samples }, null, 2)
        // oxlint-disable-next-line no-await-in-loop -- checkpoint each complete run.
        await writeFile(`dist/${report}.json`, `${json}\n`)
        process.stdout.write(`${id} complete, ${result.memory.after.usedSize} heap bytes\n`)
    }
}
