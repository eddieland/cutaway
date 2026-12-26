/** After npm run build, run node tools/boombloom/src/touch.ts to check the built page with Chromium touch input. */
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
import { preview } from 'vite'

const root = fileURLToPath(new URL('../../../apps/lab/', import.meta.url))
const server = await preview({ root, configFile: false, preview: { host: '127.0.0.1', port: 4197 } })
const browser = await chromium.launch()
async function touch(width: number, height: number) {
    const origin = server.resolvedUrls?.local[0]
    assert.ok(origin)
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true })
    const client = await page.context().newCDPSession(page)
    await page.goto(new URL('boombloom.html', origin).href)
    const read = await page.evaluateHandle(() => {
        // Listen for live drum starts inside the input handler. Ignore the score playing in the background.
        const notes: string[] = []
        let event = ''
        const observe = (name: string) => {
            document.addEventListener(
                name,
                (e) => {
                    if (e.isTrusted && e.target instanceof HTMLButtonElement && e.target.closest('#pads')) {
                        event = name + e.target.textContent
                    }
                },
                true,
            )
            document.addEventListener(name, () => {
                event = ''
            })
        }
        observe('pointerdown')
        observe('pointerup')
        observe('click')
        const proto = AudioBufferSourceNode.prototype
        // oxlint-disable-next-line typescript/unbound-method -- the proxy forwards each source as its own receiver
        proto.start = new Proxy(proto.start, {
            apply(target, receiver: AudioBufferSourceNode, args: number[]) {
                if (event) {
                    notes.push(event)
                }
                Reflect.apply(target, receiver, args)
            },
        })
        return () => notes
    })
    await page.tap('#play')
    const pads = page.locator('#pads button')
    await pads.first().waitFor()
    const points = await pads.evaluateAll((buttons) =>
        buttons.map((button, id) => {
            const { x, y, width: w, height: h } = button.getBoundingClientRect()
            return { id, x: x + w / 2, y: y + h / 2, width: w, height: h }
        }),
    )
    assert.equal(points.length, 4)
    const tall = height > width
    for (const point of points) {
        assert.ok(point.width >= (tall ? 160 : 85))
        assert.ok(point.height >= (tall ? 110 : 85))
        assert.ok(point.y - point.height / 2 > 0.63 * height)
    }
    // A and J are single-layer drums on different rows in portrait and opposite sides in landscape.
    const touchPoints = points.filter(({ id }) => id === 0 || id === 2).map(({ id, x, y }) => ({ id, x, y }))
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints })
    const held = page.locator('#pads .held')
    assert.deepEqual(await held.allInnerTexts(), ['A', 'J'])
    const down = await read.evaluate((get) => get())
    assert.deepEqual(down, ['pointerdownA', 'pointerdownJ'])
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    assert.equal(await held.count(), 0)
    assert.deepEqual(await read.evaluate((get) => get()), down)
    console.log(width, height, points, down)
    await page.close()
}
try {
    await touch(390, 844)
    await touch(844, 390)
} finally {
    await browser.close()
    await server.close()
}
