/**
 * Play on emulated phones, with real touch events, and check what a player would notice. `node tools/phone.ts [name]`
 * plays on the phones whose name has that in it. `--shots <folder>` keeps the pictures.
 */
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
import type { CDPSession, Page } from 'playwright'
import { createServer } from 'vite'

import { likeAnIphone } from './without.ts'

interface Phone {
    name: string
    width: number
    height: number
    scale: number
    safe: { top: number; right: number; bottom: number; left: number }
}
// What is left of the screen under the browser's own bars, and the notch where the page reaches it.
const NONE = { top: 0, right: 0, bottom: 0, left: 0 }
const PHONES: Phone[] = [
    { name: 'small-iphone-portrait', width: 375, height: 553, scale: 2, safe: NONE },
    { name: 'small-iphone-landscape', width: 667, height: 331, scale: 2, safe: NONE },
    { name: 'large-iphone-portrait', width: 440, height: 796, scale: 3, safe: { ...NONE, bottom: 34 } },
    {
        name: 'large-iphone-landscape',
        width: 956,
        height: 390,
        scale: 3,
        safe: { top: 0, left: 62, right: 62, bottom: 21 },
    },
    { name: 'android-portrait', width: 360, height: 680, scale: 3, safe: NONE },
    { name: 'android-landscape', width: 800, height: 304, scale: 3, safe: NONE },
]

const only = process.argv.slice(2).find((word, i, all) => !word.startsWith('--') && all[i - 1] !== '--shots') ?? ''
const shotsAt = process.argv.indexOf('--shots')
const folder = shotsAt === -1 ? null : (process.argv[shotsAt + 1] ?? null)
if (folder !== null) {
    mkdirSync(folder, { recursive: true })
}

const root = fileURLToPath(new URL('..', import.meta.url))
const server = await createServer({ root, logLevel: 'error', server: { port: 5198 } })
await server.listen()
// The next free port when that one is taken, so that several of these can run side by side.
const [address = ''] = server.resolvedUrls?.local ?? []
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })

type Finger = (id: number, x: number, y: number) => Promise<void>

/** Fingers on the glass, through the browser's own input. An event names only the finger that changed. */
const createFingers = (cdp: CDPSession): { down: Finger; move: Finger; up: (id: number) => Promise<void> } => {
    const at = new Map<number, { x: number; y: number }>()
    const send = async (type: 'touchStart' | 'touchMove' | 'touchEnd', id: number): Promise<void> => {
        await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [{ id, x: 0, y: 0, ...at.get(id) }] })
    }
    return {
        async down(id, x, y) {
            at.set(id, { x, y })
            await send('touchStart', id)
        },
        async move(id, x, y) {
            at.set(id, { x, y })
            await send('touchMove', id)
        },
        up: (id) => send('touchEnd', id),
    }
}

const buttonAt = async (page: Page, id: string): Promise<{ x: number; y: number }> => {
    const box = await page.locator(`[data-button="${id}"]`).boundingBox()
    assert.ok(box, `no ${id} button`)
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}
const isDown = async (page: Page, id: string): Promise<boolean> =>
    page.locator(`[data-button="${id}"].down`).isVisible()
const clock = async (page: Page): Promise<number> => Number(await page.locator('.clock').textContent())

const underWay = async (page: Page): Promise<void> => {
    await page.waitForFunction(() => Number(document.querySelector('.clock')?.textContent) > 0.6, null, {
        timeout: 60_000,
    })
}

const play = async (phone: Phone): Promise<void> => {
    const { width, height, scale, safe } = phone
    const context = await browser.newContext({
        viewport: { width, height },
        deviceScaleFactor: scale,
        isMobile: true,
        hasTouch: true,
    })
    const page = await context.newPage()
    if (phone.name.includes('iphone')) {
        await page.addInitScript(likeAnIphone)
    }
    const wrong: string[] = []
    page.on('pageerror', (error) => wrong.push(error.message))
    page.on('console', (message) => {
        if (message.type() === 'error') {
            wrong.push(message.text())
        }
    })
    const cdp = await context.newCDPSession(page)
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: safe })
    const shot = async (name: string): Promise<void> => {
        if (folder !== null) {
            await page.screenshot({ path: `${folder}/${phone.name}-${name}.png`, scale: 'css' })
        }
    }

    await page.goto(`${address}?gl=1`)
    await page.waitForSelector('html[data-ready="1"]', { timeout: 60_000 })
    await shot('home')
    // A new player taps once, and surfs.
    await page.tap('#home .play')
    await underWay(page)
    await shot('one-tap')
    const fingers = createFingers(cdp)
    const pause = async (): Promise<void> => {
        const button = await buttonAt(page, 'menu')
        await fingers.down(5, button.x, button.y)
        await fingers.up(5)
    }
    const thumbs = async (name: string): Promise<void> => {
        await page.tap('.settings-door')
        await page.tap(`.settings :text("${name}")`)
        await page.tap('.settings header .icon')
    }
    await pause()
    await thumbs('Two thumbs')
    await page.tap('.pause-others :text("Restart")')
    await page.waitForSelector('[data-button="left"].lit')
    assert.match((await page.locator('.hint').textContent()) ?? '', /Hold LEFT/u)
    assert.equal(await page.evaluate(() => document.pointerLockElement ?? null), null)
    await shot('start')

    // Two thumbs: hold one, drag the other, hop, and never lose the one held.
    const left = await buttonAt(page, 'left')
    const right = await buttonAt(page, 'right')
    const jump = await buttonAt(page, 'jump')
    await fingers.down(1, left.x, left.y)
    assert.ok(await isDown(page, 'left'))
    await fingers.down(2, width * 0.7, height * 0.45)
    for (let i = 1; i <= 8; i += 1) {
        await fingers.move(2, width * 0.7 + i * 3, height * 0.45)
    }
    await fingers.down(3, jump.x, jump.y)
    assert.ok((await isDown(page, 'left')) && (await isDown(page, 'jump')), 'both held')
    await fingers.up(3)
    await fingers.up(2)
    assert.ok((await isDown(page, 'left')) && !(await isDown(page, 'jump')), 'the first is still held')
    // Whatever is said on the way off the platform, it names no key of a keyboard.
    const said = new Set<string>()
    while ((await clock(page)) < 0.9) {
        said.add((await page.locator('.hint').textContent()) ?? '')
    }
    assert.ok(![...said].some((words) => /\b[WD]\b|\bhold A\b/iu.test(words)), [...said].join(' / '))
    await shot('ramp')
    await fingers.move(1, right.x, right.y)
    assert.ok(await isDown(page, 'right'), 'slid across')
    await fingers.move(1, left.x, left.y)

    // Away and back: it stops, and counts in. Every other way to pause is in tools/pause.ts.
    await fingers.up(1)
    await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { value: true, configurable: true })
        document.dispatchEvent(new Event('visibilitychange'))
        Reflect.deleteProperty(document, 'hidden')
    })
    await page.waitForSelector('.pause-resume:visible')
    await shot('paused')
    const stopped = await clock(page)
    await page.tap('.pause-resume')
    await page.waitForSelector('.count-in:not(:empty)')
    assert.equal(await clock(page), stopped, 'counts in first')
    await shot('count-in')
    await fingers.down(1, left.x, left.y)
    await page.waitForFunction((was) => Number(document.querySelector('.clock')?.textContent) !== was, stopped)
    await fingers.up(1)

    // A controller takes the buttons away, and gives them back.
    await page.evaluate(() => {
        const pad = {
            index: 0,
            connected: true,
            mapping: 'standard',
            axes: [0, 0, 0, 0],
            buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
        }
        Object.assign(globalThis, { madeUpPad: pad })
        navigator.getGamepads = () => (pad.connected ? [pad] : []) as unknown as (Gamepad | null)[]
    })
    await page.waitForSelector('html[data-hand="gamepad"]')
    assert.equal(await page.locator('[data-button]').count(), 0, 'no buttons with a controller')
    await shot('controller')
    await page.evaluate(() => {
        const { madeUpPad } = globalThis as unknown as { madeUpPad: { connected: boolean } }
        madeUpPad.connected = false
    })
    await page.tap('.pause-resume')
    await page.waitForSelector('[data-button="left"]')

    // Restart, by a tap that is let go on the button.
    const restart = await buttonAt(page, 'restart')
    await fingers.down(4, restart.x, restart.y)
    await fingers.up(4)
    await page.waitForFunction(() => Number(document.querySelector('.clock')?.textContent) === 0)

    // Watching the bot, there is a way back and nothing to steer with. Then one thumb, on skis.
    const toHome = async (): Promise<void> => {
        await pause()
        await page.tap('.pause-others :text("Leave")')
    }
    await toHome()
    await page.tap('.line')
    await shot('plays')
    await page.tap('[aria-label="Watch the bot"]')
    await page.waitForSelector('#watch:not([hidden])')
    assert.equal(await page.locator('[data-button]').count(), 0)
    await shot('watching')
    await page.tap('.watch-leave')
    await thumbs('One thumb')
    await page.tap('[aria-label="The place before"]')
    await page.waitForSelector('h1:text("Open Hills")')
    await page.tap('#home .play')
    await page.waitForSelector('[data-button="jet"]')
    assert.equal(await page.locator('[data-button="ski"]').count(), 0)
    await underWay(page)
    await shot('hills-one-thumb')

    const view = await page.evaluate(() => ({
        zoom: globalThis.visualViewport?.scale,
        scrolled: globalThis.scrollY + (globalThis.visualViewport?.offsetTop ?? 0),
        selected: String(globalThis.getSelection()),
    }))
    assert.deepEqual(view, { zoom: 1, scrolled: 0, selected: '' })
    assert.deepEqual(wrong, [])
    await context.close()
    process.stdout.write(`${phone.name} played\n`)
}

for (const phone of PHONES.filter(({ name }) => name.includes(only))) {
    await play(phone)
}
await browser.close()
await server.close()
