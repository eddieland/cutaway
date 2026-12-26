/** Run from the root with node tools/last-of-a-thousand/src/touch.ts and Playwright Chromium installed. */
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
import type { Browser } from 'playwright'
import { createServer } from 'vite'

interface Sample {
    mode: string
    timeS: number
    x: number
    speed: number
    braking: boolean
}

declare function tickRace(ms: number): void
declare function readRace(): Sample

async function tour(browser: Browser, url: string, width: number, height: number): Promise<void> {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: width < 1000 })
    const page = await context.newPage()
    const errors: Error[] = []
    page.on('pageerror', (e) => errors.push(e))
    const cdp = await page.context().newCDPSession(page)
    // Control presentation time, not input. Keep the DOM, pointer capture, hit tests and click synthesis intact.
    await page.addInitScript(() => {
        let next: FrameRequestCallback | undefined
        let now = 1_000_000
        globalThis.requestAnimationFrame = (callback) => {
            next = callback
            return 1
        }
        Object.assign(globalThis, {
            tickRace(ms: number) {
                now += ms
                next?.(now)
            },
        })
    })
    await page.goto(url)
    const frame = (ms = 0) =>
        page.evaluate((dt) => {
            tickRace(dt)
            return readRace()
        }, ms)
    async function center(selector: string) {
        const box = await page.locator(selector).boundingBox()
        assert.ok(box, `${selector} missing at ${width}×${height}`)
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    }
    async function touch(selector: string, type: 'touchStart' | 'touchMove' = 'touchStart'): Promise<void> {
        await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [await center(selector)] })
    }
    const release = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    async function tap(selector: string): Promise<void> {
        await touch(selector)
        await release()
    }

    await cdp.send('DOM.enable')
    await cdp.send('CSS.enable')
    const { root } = await cdp.send('DOM.getDocument')
    // Chrome can clear :active before automation observes it. Also check its whole hit box deterministically.
    async function stable(selector: string): Promise<void> {
        const before = await page.locator(selector).boundingBox()
        assert.ok(before)
        const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector })
        await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['active'] })
        assert.deepEqual(await page.locator(selector).boundingBox(), before, `${selector} moved at ${width}×${height}`)
        await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] })
    }

    assert.equal((await frame()).mode, 'grid')
    await stable('.play')
    const sound = await center('.sound')
    await tap('.play')
    assert.equal((await frame()).mode, 'running')
    assert.deepEqual(await center('.sound'), sound)
    await stable('.sound')
    await tap('.sound')
    assert.equal(await page.locator('.sound').getAttribute('aria-pressed'), 'false')
    await tap('.sound')
    assert.equal(await page.locator('.sound').getAttribute('aria-pressed'), 'true')
    await stable('.restart')
    await stable('.pause')
    await stable('.left')
    await stable('.right')
    await stable('.brake')
    await touch('.left')
    const left = await frame(100)
    assert.ok(left.x < -0.2)
    await touch('.right', 'touchMove')
    const right = await frame(150)
    assert.ok(right.x > left.x)
    await release()
    await touch('.brake')
    const braking = await frame(150)
    assert.ok(braking.braking && braking.speed < right.speed)
    await release()
    assert.ok(!(await frame(20)).braking)
    await tap('.pause')
    const pause = await frame()
    assert.equal(pause.mode, 'paused')
    assert.deepEqual(await frame(500), pause)
    await stable('.play')
    await tap('.play')
    assert.equal((await frame()).mode, 'running')
    assert.ok((await frame(100)).timeS > pause.timeS)
    await tap('.restart')
    assert.equal((await frame()).timeS, 0)
    await tap('.left')
    assert.ok((await frame(17)).x < 0, 'quick tap between frames')
    await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [
            { ...(await center('.right')), id: 1 },
            { ...(await center('.brake')), id: 2 },
        ],
    })
    assert.equal(await page.locator('.held').count(), 2)
    assert.ok((await frame(100)).braking)
    await page.setViewportSize({ width: height, height: width })
    await page.waitForFunction(() => !document.querySelector('.held'), undefined, { polling: 30, timeout: 5000 })
    await release()
    await page.setViewportSize({ width, height })
    assert.ok(!(await frame(20)).braking)
    await touch('.left')
    await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: false })
    const tab = await context.newPage()
    await tab.bringToFront()
    await page.waitForFunction(() => !document.hasFocus(), undefined, { polling: 30, timeout: 5000 })
    await page.bringToFront()
    assert.equal((await frame()).mode, 'paused')
    assert.equal(await page.locator('.held').count(), 0)
    await release()
    await tap('.play')
    await frame()
    assert.equal((await frame(180_000)).mode, 'finished')
    await stable('.play')
    await tap('.play')
    const again = await frame()
    assert.equal(again.mode, 'running')
    assert.equal(again.timeS, 0)
    assert.equal(again.x, 0)
    if (width === 1440) {
        const restart = await center('.restart')
        await page.mouse.click(restart.x, restart.y)
        await frame()
        await page.keyboard.down('ArrowLeft')
        assert.ok((await frame(100)).x < -0.2)
        await page.keyboard.up('ArrowLeft')
        await page.keyboard.down('Space')
        assert.ok((await frame(100)).braking)
        await page.keyboard.up('Space')
        await page.keyboard.press('p')
        assert.equal((await frame()).mode, 'paused')
        const resume = await center('.play')
        await page.mouse.click(resume.x, resume.y)
        assert.equal((await frame()).mode, 'running')
    }
    assert.deepEqual(errors, [])
    await context.close()
    console.log(`ok ${width}×${height} touch, rotation, return, replay`)
}

const server = await createServer({
    root: fileURLToPath(new URL('../../../apps/lab', import.meta.url)),
    configFile: false,
    server: { host: '127.0.0.1', port: 0, hmr: false },
    logLevel: 'error',
    plugins: [
        {
            name: 'observe-race',
            transform(source, id) {
                if (id.endsWith('/last-of-a-thousand/main.ts')) {
                    return `${source}
                        globalThis.readRace = () => ({mode,timeS:race.timeS,x:race.player.x,
                            speed:race.player.speed,braking:race.player.braking})
                    `
                }
                return null
            },
        },
    ],
})
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
    await server.listen()
    const origin = server.resolvedUrls?.local[0]
    assert.ok(origin)
    const url = new URL('last-of-a-thousand.html', origin).href
    await tour(browser, url, 390, 844)
    await tour(browser, url, 844, 390)
    await tour(browser, url, 1440, 900)
} finally {
    await browser.close()
    await server.close()
}
