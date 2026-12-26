/** Run after npm run build. The only inputs to the game are ordinary clicks or taps. */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
import { preview } from 'vite'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const out = `${root}.lab/skills-check`
await mkdir(out, { recursive: true })
const server = await preview({ root: `${root}apps/lab`, preview: { host: '127.0.0.1', port: 4198, strictPort: true } })
const browser = await chromium.launch({
    args:
        process.env['EGL_PLATFORM'] === 'surfaceless'
            ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist']
            : ['--enable-unsafe-swiftshader'],
})
async function play(name: string) {
    const touch = name === 'greedy' || name === 'quiet'
    const viewport = touch ? { width: 390, height: 844 } : { width: 960, height: 640 }
    const page = await browser.newPage({ viewport, isMobile: touch, hasTouch: touch })
    page.setDefaultTimeout(210000)
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (msg) => {
        if ((msg.type() === 'error' || msg.type() === 'warning') && !msg.text().includes('GL Driver Message')) {
            errors.push(msg.text())
        }
    })
    // Copy the two canvases together immediately after drawing, before WebGL clears.
    // Sample visually distinct parts of each swing, including the contact hold.
    await page.addInitScript(() => {
        const original = globalThis.requestAnimationFrame.bind(globalThis)
        const sheet = document.createElement('canvas')
        sheet.id = 'strip'
        sheet.hidden = true
        sheet.width = 5 * 304
        sheet.height = 4 * 236
        let elapsed = 0
        let last = 0
        let number = 0
        let until = 0
        const moments = [
            0.07, 0.16, 0.24, 0.41, 0.56, 0.81, 1.27, 1.65, 2.13, 2.45, 0.6, 1.5, 1.65, 2.51, 3.4, 0.86, 1.6, 2.58, 4.4,
            6.2,
        ]
        document.addEventListener(
            'click',
            (event) => {
                const el = event.target
                if (!(el instanceof HTMLButtonElement)) {
                    return
                }
                if (!until && ['low', 'high', 'near'].includes(el.id)) {
                    until = 10
                } else if (
                    until === 10 &&
                    (el.textContent === 'Wax the pole' || el.getAttribute('aria-label') === 'Wax pole')
                ) {
                    until = 15
                } else if (until === 15 && (el.id === 'act' || el.id === 'other' || el.id === 'spot')) {
                    until = 20
                } else {
                    return
                }
                number = until - (until === 10 ? 10 : 5)
                elapsed = last = 0
            },
            true,
        )
        globalThis.requestAnimationFrame = (callback) =>
            original((ms) => {
                callback(ms)
                if (!sheet.isConnected) {
                    document.body.append(sheet)
                }
                if (number >= until) {
                    return
                }
                elapsed += last ? Math.min(0.12, (ms - last) / 1000) : 0
                last = ms
                if (elapsed < (moments[number] ?? 0)) {
                    return
                }
                const c = sheet.getContext('2d')
                const w = Math.min(innerWidth, innerHeight * 0.89)
                for (const canvas of document.querySelectorAll('body > canvas:not(#strip)')) {
                    if (canvas instanceof HTMLCanvasElement) {
                        c?.drawImage(
                            canvas,
                            (innerWidth - w) / 2,
                            innerHeight * (number < 10 ? 0.56 : 0.52) - w * 0.385,
                            w,
                            w * 0.77,
                            (number % 5) * 304,
                            Math.floor(number / 5) * 236,
                            302,
                            234,
                        )
                    }
                }
                number++
            })
    })
    const response = await page.goto('http://127.0.0.1:4198/skills.html')
    assert.equal(response?.status(), 200)
    const shot = async (label: string) => {
        await page.screenshot({ path: `${out}/${name}-${label}.png` })
    }
    const button = (label: RegExp) => page.getByRole('button', { name: label })
    async function press(label: RegExp) {
        const target = button(label)
        await target.waitFor()
        const box = await target.boundingBox()
        assert.ok(box)
        const x = box.x + box.width * 0.48
        const y = box.y + box.height * 0.48
        await page.waitForTimeout(130)
        if (touch) {
            await page.touchscreen.tap(x, y)
        } else {
            await page.mouse.move(x, y)
            await page.mouse.click(x, y, { delay: 60 })
        }
    }
    await button(/Cut near/u).waitFor()
    await shot('start')
    const bag = page.locator('#bag')
    const drawn = page.locator('#total')
    const end = button(/Wax the pole/u)
    let cuts = 0
    const log: string[] = []
    async function nextCut() {
        if (cuts >= 11 || (await end.isVisible())) {
            return
        }
        const old = await bag.textContent()
        await press(name === 'greedy' ? /, soft/u : /^High cut/u)
        await press(name === 'greedy' ? /Catch two/u : /Catch/u)
        await page.waitForFunction((prev) => document.querySelector('#bag')?.textContent !== prev, old)
        cuts++
        log.push((await bag.textContent()) ?? '')
        if (cuts < 4) {
            await shot(`cut${cuts}`)
        }
        await nextCut()
    }
    if (name === 'quiet') {
        await press(/Cut near/u)
        await page.getByText('Sap 4/10', { exact: true }).waitFor()
        await shot('flow')
    } else if (name === 'distracted') {
        await press(/, soft/u)
        await page.getByText('Sap 1/10', { exact: true }).waitFor()
        await press(/Cut near/u)
    } else {
        await nextCut()
    }
    await end.waitFor()
    if (name === 'greedy') {
        assert.equal(cuts, 6)
        assert.equal(await drawn.textContent(), 'Drawn 12')
    }
    console.log(name, cuts, log, await drawn.textContent())
    await shot('full')
    assert.equal(await bag.textContent(), 'Sap 10/10')
    if (name === 'greedy') {
        await page.waitForTimeout(2000)
        await press(/Wax pole/u)
    } else {
        await press(/Wax the pole/u)
    }
    await button(/Use pole/u).waitFor()
    await shot('pole')
    await press(touch ? /Sell to Nell/u : /Use pole/u)
    await page.getByText('Lantern lodge', { exact: true }).waitFor()
    await page.waitForTimeout(650)
    await shot('lodge')
    assert.equal(await bag.textContent(), touch ? '18 coins' : 'Pole set')
    const url = await page.locator('#strip').evaluate((el) => (el instanceof HTMLCanvasElement ? el.toDataURL() : ''))
    await writeFile(`${out}/${name}-strip.png`, Buffer.from(url.split(',')[1] ?? '', 'base64'))
    await press(/Look back/u)
    // Allow the camera to finish even when software rendering misses frames.
    await page.evaluate(async () => {
        await new Promise<void>((resolve) => {
            let last = 0
            let elapsed = 0
            function count(ms: number) {
                elapsed += last ? Math.min(120, ms - last) : 0
                last = ms
                if (elapsed >= 1900) {
                    resolve()
                } else {
                    requestAnimationFrame(count)
                }
            }
            requestAnimationFrame(count)
        })
    })
    await shot('crossing')
    await press(/Mute sound/u)
    await press(/Enable sound/u)
    const saved = await drawn.textContent()
    await press(/Replay/u)
    await button(/Cut near/u).waitFor()
    assert.equal(await drawn.textContent(), saved)
    if (name === 'greedy') {
        await press(/, soft/u)
        await press(/Catch two/u)
        await page.getByText('Sap 2/10', { exact: true }).waitFor()
        assert.equal(await drawn.textContent(), 'Drawn 14')
    }
    assert.deepEqual(errors, [])
    console.log(name, 'reached the lodge and looked back', out)
    await page.close()
}
try {
    for (const playStyle of ['greedy', 'impatient', 'quiet', 'distracted']) {
        if (process.argv.length === 2 || process.argv.includes(playStyle)) {
            // oxlint-disable-next-line no-await-in-loop -- a single GPU, one playthrough at a time
            await play(playStyle)
        }
    }
} finally {
    await browser.close()
    await server.close()
}
