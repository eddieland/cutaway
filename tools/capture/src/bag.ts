// Play the built page through real pointer events. The inventory isn't part of the exhibit gallery.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
import { preview } from 'vite'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const out = `${root}.lab/bag-check`
await mkdir(out, { recursive: true })
const server = await preview({ root: `${root}apps/lab`, preview: { host: '127.0.0.1', port: 4197, strictPort: true } })
const browser = await chromium.launch({
    args:
        process.env['EGL_PLATFORM'] === 'surfaceless'
            ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist']
            : ['--enable-unsafe-swiftshader'],
})
async function play(style: string) {
    const touch = style !== 'over'
    const viewport = touch ? { width: 390, height: 844 } : { width: 1152, height: 768 }
    const page = await browser.newPage({ viewport, hasTouch: touch, isMobile: touch })
    page.setDefaultTimeout(120000)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
        if (['error', 'warning'].includes(m.type()) && !m.text().includes('GL Driver Message')) {
            errors.push(m.text())
        }
    })
    const response = await page.goto('http://127.0.0.1:4197/bag.html')
    assert.equal(response?.status(), 200)
    const shot = async (what: string) => {
        await page.screenshot({ path: `${out}/${style}-${what}.png` })
        assert.ok(
            await page.evaluate(
                () => document.body.scrollHeight <= innerHeight && document.body.scrollWidth <= innerWidth,
            ),
        )
    }
    const key = (name: string) => page.getByRole('button', { name: new RegExp(`^${name}`, 'u') }).first()
    const press = async (name: string) => {
        const btn = key(name)
        await btn.waitFor()
        const box = await btn.boundingBox()
        assert.ok(box && box.y + box.height <= viewport.height + 1, name)
        if (touch) {
            await btn.tap()
        } else {
            await btn.click()
        }
    }
    const drag = async (name: string, slot: number) => {
        const a = await key(name).boundingBox()
        const b = await page.locator('#bag button').nth(slot).boundingBox()
        assert.ok(a && b)
        const start = { x: a.x + a.width / 2, y: a.y + a.height / 2 }
        const end = { x: b.x + b.width / 2, y: b.y + b.height / 2 }
        if (touch) {
            const session = await page.context().newCDPSession(page)
            await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] })
            await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [end] })
            await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
            await session.detach()
        } else {
            await page.mouse.move(start.x, start.y)
            await page.mouse.down()
            await page.mouse.move(end.x, end.y, { steps: 6 })
            await page.mouse.up()
        }
    }
    const free = () => page.locator('#free').textContent()
    await key('Set out').waitFor()
    await shot('gate')
    if (style !== 'empty') {
        await press('Pack Axe')
        await drag('Pack Empty flask', 0)
        assert.equal(await free(), '1 / 12')
        if (style === 'over') {
            await press('Pack Coins')
            await press('Pack Waxed pole')
            await press('Pack Empty flask')
            await press('Pack Empty flask')
            for (let i = 0; i < 8; i++) {
                // oxlint-disable-next-line no-await-in-loop -- eight separate rolls at the chest
                await press('Pack Hearth roll')
            }
            await press('Pack Wedge')
            assert.match((await page.locator('p').textContent()) ?? '', /No room/u)
        } else {
            await press('Pack Rook bow')
            await press('Pack Rook shafts')
            await press('Pack Rook shafts')
            assert.equal(await free(), '3 / 12')
            await press('Pack Wedge')
        }
    }
    await press('Set out')
    if (style === 'over') {
        await press('Set pole down')
    }
    if (style !== 'empty') {
        await press('Draw sap')
    }
    if (style === 'over') {
        await press('Take Waxed pole')
    }
    await press('To the cart')
    if (style !== 'over') {
        await press('Load wood')
    }
    await key('Swap for scale').waitFor()
    assert.equal(await free(), 'Full · 12 / 12')
    await shot('full')
    if (style === 'over') {
        await press('Swap for scale')
        await press('Drop Hearth roll')
    } else {
        await drag('Take Mirror scale', 11)
    }
    assert.match(
        (await page
            .locator('#bag button')
            .nth(style === 'over' ? 4 : 11)
            .getAttribute('aria-label')) ?? '',
        /Mirror scale/u,
    )
    await press('To the jig')
    await press(style === 'over' ? 'Swap pole' : 'Lift ladder')
    assert.equal(await free(), 'Full · 12 / 12')
    await press('Head back')
    await key('Leave load').waitFor()
    await shot('rook')
    if (style === 'over') {
        await press('Hire')
    } else if (style === 'empty') {
        await press('Leave load')
    } else {
        await press('Brace')
        await key('Lift & return').waitFor()
    }
    await press(style === 'known' ? 'Lift & return' : 'Return home')
    await key('Pack again').waitFor()
    await shot('home')
    const result = (await page.locator('article').textContent()) ?? ''
    assert.match(result, style === 'empty' ? /1 of 3/u : /3 of 3/u)
    console.log(style, result, await page.locator('p').textContent())
    await press('Pack again')
    assert.equal(await free(), '0 / 12')
    assert.deepEqual(errors, [])
    await page.close()
}
try {
    for (const style of ['known', 'over', 'empty']) {
        if (process.argv.length === 2 || process.argv.includes(style)) {
            // oxlint-disable-next-line no-await-in-loop -- keep one drawing context at a time
            await play(style)
        }
    }
} finally {
    await browser.close()
    await server.close()
}
