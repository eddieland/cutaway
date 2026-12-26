import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
import { preview } from 'vite'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const out = `${root}.lab/worth`
await mkdir(out, { recursive: true })
const server = await preview({ root: `${root}apps/lab`, preview: { host: '127.0.0.1', port: 4187, strictPort: true } })
const browser = await chromium.launch()

async function play(width: number, height: number) {
    const touch = width < 600
    const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: touch,
        isMobile: touch,
        reducedMotion: 'reduce',
    })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (msg) => {
        if (msg.type() === 'error' || msg.type() === 'warning') {
            errors.push(msg.text() + msg.location().url)
        }
    })
    await page.addInitScript(() => {
        let next: FrameRequestCallback | undefined
        let ms = 1000
        globalThis.requestAnimationFrame = (fn) => {
            next = fn
            return 1
        }
        document.addEventListener('turn', (e) => {
            if (e instanceof CustomEvent) {
                ms += Number(e.detail)
                next?.(ms)
            }
        })
    })
    await page.goto('http://127.0.0.1:4187/worth.html')
    const click = (sel: string) => (touch ? page.tap(sel) : page.click(sel))
    const step = (ms: number) =>
        page.evaluate((dt) => document.dispatchEvent(new CustomEvent('turn', { detail: dt })), ms)
    const shot = (name: string) => page.screenshot({ path: `${out}/${width}-${name}.png`, fullPage: true })
    await step(0)
    await shot('first')
    assert.equal(await page.locator('#wares button').count(), 8)
    assert.equal(await page.evaluate(() => document.body.scrollWidth), width)
    await click('#more')
    await click('#pause')
    await step(43000)
    assert.equal(await page.textContent('time'), '5:00')
    await click('#again')
    await step(0)
    await click('#sell')
    await step(2500)
    assert.equal(await page.textContent('#purse'), '48c')
    // Use only the public requests, tags and incoming cart. Buy one visitor ahead on touch.
    async function serve() {
        if (!touch && (await page.isEnabled('#more'))) {
            await click('#more')
        }
        await click((await page.isEnabled('#sell')) ? '#sell' : '#pass')
        const need = touch ? '#next' : '#good'
        const text = (await page.textContent(need))?.toLowerCase() ?? ''
        const buy = await page
            .locator('#wares button')
            .evaluateAll(
                (nodes, line) =>
                    nodes.findIndex(
                        (n) =>
                            line.endsWith(n.querySelector('b')?.textContent.toLowerCase() ?? '-') &&
                            n.matches('.empty:enabled'),
                    ),
                text,
            )
        if (buy >= 0) {
            await click(`#wares button:nth-child(${buy + 1})`)
        }
        await step(2600)
        await step(3000)
    }
    for (let n = 0; n < 53; n++) {
        // oxlint-disable-next-line no-await-in-loop -- the next customer depends on this sale
        await serve()
        if (n === 32) {
            // oxlint-disable-next-line no-await-in-loop -- photograph the actual halfway state
            await shot('lamps')
        }
    }
    await step(1000)
    assert.equal(await page.textContent('time'), '0:00')
    assert.ok(await page.isVisible('dialog'))
    console.log(width, await page.textContent('#summary'))
    await shot('close')
    await click('#again')
    await step(0)
    assert.equal(await page.textContent('time'), '5:00')
    assert.equal(await page.textContent('#purse'), '42c')
    assert.deepEqual(errors, [])
    await page.close()
}
try {
    await Promise.all([play(390, 844), play(1440, 900)])
} finally {
    await browser.close()
    await server.close()
}
