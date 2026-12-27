/**
 * Every way a run can stop, and every way out of it, on a phone and on a desktop. `node tools/pause.ts [words]` plays
 * the ones whose name has that in it. `--shots <folder>` keeps a picture of each. CI runs it.
 */
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
import type { BrowserContext, Page } from 'playwright'
import { createServer } from 'vite'

import { likeAnIphone, withTwoThumbs } from './without.ts'

type Step = (page: Page) => Promise<void>
interface Case {
    name: string
    on: 'phone' | 'desktop'
    stop: Step
    /** Back into the run: it has to go on from where it was. */
    back?: Step
    /** Out of it, with its own checks. */
    out?: Step
    /** Before the run starts. */
    first?: Step
    /** What is held stays held through all of it, and has to count afterwards. */
    holds?: true
}

const only = process.argv.slice(2).find((word, i, all) => !word.startsWith('--') && all[i - 1] !== '--shots') ?? ''
const shotsAt = process.argv.indexOf('--shots')
const folder = shotsAt === -1 ? null : (process.argv[shotsAt + 1] ?? null)
if (folder !== null) {
    mkdirSync(folder, { recursive: true })
}

const root = fileURLToPath(new URL('..', import.meta.url))
const server = await createServer({ root, logLevel: 'error', server: { port: 5197 } })
await server.listen()
const [address = ''] = server.resolvedUrls?.local ?? []
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })

const RESUME = '.pause-resume'

/** A controller is read once a frame, and a frame can take long here. */
const twoFrames: Step = (page) =>
    page.evaluate(async () => {
        for (let i = 0; i < 2; i += 1) {
            await new Promise((done) => requestAnimationFrame(done))
        }
    })

const tapMiddle = async (page: Page, selector: string): Promise<void> => {
    const box = await page.locator(selector).boundingBox()
    assert.ok(box, `no ${selector}`)
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
}
const pauseButton: Step = (page) => tapMiddle(page, '[data-button="menu"]')
/** Another app, another tab, a locked phone: the page hears the same. */
const hide: Step = (page) =>
    page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { value: true, configurable: true })
        document.dispatchEvent(new Event('visibilitychange'))
        Reflect.deleteProperty(document, 'hidden')
        document.dispatchEvent(new Event('visibilitychange'))
    })
/** The page stays in sight, under something that takes the touches. */
const cover: Step = (page) =>
    page.evaluate(() => {
        globalThis.dispatchEvent(new Event('blur'))
    })
const turn: Step = async (page) => {
    const { width = 0, height = 0 } = page.viewportSize() ?? {}
    await page.setViewportSize({ width: height, height: width })
}

const plug: Step = (page) =>
    page.evaluate(() => {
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
const unplug: Step = (page) =>
    page.evaluate(() => {
        const { madeUpPad } = globalThis as unknown as { madeUpPad: { connected: boolean } }
        madeUpPad.connected = false
    })
const pushLeft: Step = (page) =>
    page.evaluate(() => {
        const { madeUpPad } = globalThis as unknown as { madeUpPad: { axes: number[] } }
        madeUpPad.axes[0] = -1
    })
const press =
    (button: number): Step =>
    async (page) => {
        for (const pressed of [true, false]) {
            await page.evaluate(
                ([at, down]) => {
                    const { madeUpPad } = globalThis as unknown as { madeUpPad: { buttons: { pressed: boolean }[] } }
                    Object.assign(madeUpPad.buttons[at] ?? {}, { pressed: down })
                },
                [button, pressed] as const,
            )
            await twoFrames(page)
        }
    }
const [BOTTOM, TOP, START] = [0, 3, 9]
/** With a controller in hand from the menu on. The start needs a stick, or the button that started it held. */
const withController: Step = async (page) => {
    await plug(page)
    await twoFrames(page)
    await press(BOTTOM)(page)
}

/** With another finger than the one that is down. The browser makes no click for it. */
const secondFinger =
    (selector: string): Step =>
    async (page) => {
        const box = await page.locator(selector).boundingBox()
        assert.ok(box, `no ${selector}`)
        const cdp = await page.context().newCDPSession(page)
        const touchPoints = [{ id: 2, x: box.x + box.width / 2, y: box.y + box.height / 2 }]
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints })
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints })
    }

const twice = async (page: Page, selector: string): Promise<void> => {
    const box = await page.locator(selector).boundingBox()
    assert.ok(box, `no ${selector}`)
    for (let i = 0; i < 2; i += 1) {
        await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    }
}
const tapResume: Step = (page) => page.tap(RESUME)
const letMouseGo: Step = async (page) => {
    await page.waitForFunction(() => document.pointerLockElement !== null)
    await page.evaluate(() => document.exitPointerLock())
}
const clickResume: Step = (page) => page.click(RESUME)
const isOver: Step = async (page) => {
    await page.waitForSelector('#pause', { state: 'hidden' })
    await page.waitForFunction(() => document.querySelector('.clock')?.textContent === '0.00')
    assert.ok(await page.locator('#home').isHidden(), 'on the platform, not at home')
}
const toHome: Step = async (page) => {
    await page.waitForSelector('#home:not([hidden])')
    assert.ok(await page.locator('#pause').isHidden())
}

const CASES: Case[] = [
    { name: 'the pause button', on: 'phone', stop: pauseButton, back: tapResume },
    { name: 'the phone turned', on: 'phone', stop: turn, back: tapResume },
    { name: 'another app or tab', on: 'phone', stop: hide, back: tapResume },
    { name: 'a notification', on: 'phone', stop: cover, back: tapResume },
    { name: 'the controller lost', on: 'phone', first: withController, stop: unplug, back: tapResume },
    {
        name: 'the message of the day read in between',
        on: 'phone',
        stop: pauseButton,
        async back(page) {
            await page.tap('.notice-door')
            await page.tap('dialog :text("OK")')
            await page.tap(RESUME)
        },
    },
    {
        name: 'the settings changed in between',
        on: 'phone',
        stop: pauseButton,
        async back(page) {
            await page.tap('.settings-door')
            await page.locator('.slider input').first().fill('1.5')
            assert.equal(await page.locator('.settings :text("Easy")').count(), 0, 'no other physics in a run')
            await page.tap('.settings header .icon')
            await page.tap(RESUME)
        },
    },
    {
        name: 'paused again during the count',
        on: 'phone',
        stop: pauseButton,
        async back(page) {
            await page.tap(RESUME)
            await page.waitForSelector('.count-in:not(:empty)')
            await pauseButton(page)
            await page.tap(RESUME)
        },
    },
    {
        name: 'restart',
        on: 'phone',
        stop: pauseButton,
        async out(page) {
            await page.tap('.pause-others :text("Restart")')
            await isOver(page)
        },
    },
    {
        name: 'leave',
        on: 'phone',
        stop: pauseButton,
        async out(page) {
            await page.tap('.pause-others :text("Leave")')
            await toHome(page)
        },
    },
    {
        name: 'every press doubled',
        on: 'phone',
        async stop(page) {
            // The second one lands where the message of the day is by then.
            await twice(page, '[data-button="menu"]')
            assert.equal(await page.locator('dialog[open]').count(), 0)
        },
        async out(page) {
            // On its side Play comes to where Leave was.
            await turn(page)
            await twice(page, '.pause-others :text("Leave")')
            await toHome(page)
            await page.waitForTimeout(300)
            await toHome(page)
        },
    },
    {
        name: 'a thumb that stays down',
        on: 'phone',
        holds: true,
        stop: secondFinger('[data-button="menu"]'),
        back: secondFinger(RESUME),
    },
    {
        name: 'a controller takes over from the thumb',
        on: 'phone',
        async stop(page) {
            const box = await page.locator('[data-button="menu"]').boundingBox()
            assert.ok(box)
            await plug(page)
            await pushLeft(page)
            await page.waitForSelector('[data-button="menu"]', { state: 'detached' })
            await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
            await twoFrames(page)
            assert.ok(await page.locator('#pause').isHidden(), 'a button that is gone does not answer')
            await press(START)(page)
        },
        back: press(START),
    },
    { name: 'a key that stays down', on: 'desktop', holds: true, stop: letMouseGo, back: clickResume },
    {
        name: 'a stick that stays pushed',
        on: 'desktop',
        first: withController,
        holds: true,
        stop: press(START),
        back: press(BOTTOM),
    },
    {
        name: 'the mouse let go (Esc)',
        on: 'desktop',
        stop: letMouseGo,
        back: clickResume,
    },
    { name: 'another window', on: 'desktop', stop: cover, back: (page) => page.keyboard.press('Enter') },
    { name: 'Esc without a locked mouse', on: 'desktop', stop: (page) => page.keyboard.press('Escape'), back: clickResume },
    { name: 'the controller lost', on: 'desktop', first: withController, stop: unplug, back: clickResume },
    {
        name: 'the controller lost and found',
        on: 'desktop',
        first: withController,
        stop: unplug,
        async back(page) {
            await plug(page)
            await twoFrames(page)
            await press(BOTTOM)(page)
        },
    },
    { name: 'Start on the controller', on: 'desktop', first: withController, stop: press(START), back: press(START) },
    {
        name: 'restart on the controller',
        on: 'desktop',
        first: withController,
        stop: press(START),
        async out(page) {
            await press(TOP)(page)
            await isOver(page)
        },
    },
    {
        name: 'restart and leave',
        on: 'desktop',
        stop: cover,
        async out(page) {
            await page.click('.pause-others :text("Restart")')
            await isOver(page)
            // Before the run has begun, too.
            await cover(page)
            await page.click(RESUME)
            await page.waitForSelector('#pause', { state: 'hidden' })
            await cover(page)
            await page.click('.pause-others :text("Leave")')
            await toHome(page)
        },
    },
]

/** Everything a player could notice of where the run is. */
const where = (page: Page): Promise<string> =>
    page.evaluate(() =>
        ['.clock', '.speed'].map((part) => document.querySelector(part)?.textContent).join(' s, at speed '),
    )

const playIn = async (context: BrowserContext, { name, on, first, stop, back, out, holds }: Case): Promise<void> => {
    const phone = on === 'phone'
    const page = await context.newPage()
    page.setDefaultTimeout(20_000)
    const wrong: string[] = []
    page.on('pageerror', (error) => wrong.push(error.message))
    if (phone) {
        await page.addInitScript(likeAnIphone)
        await page.addInitScript(withTwoThumbs)
    }
    await page.goto(`${address}?gl=1`)
    await page.waitForSelector('html[data-ready="1"]')
    await (first === undefined ? (phone ? page.tap('#home .play') : page.click('#home .play')) : first(page))
    await page.waitForSelector('#home', { state: 'hidden' })
    if (first !== undefined) {
        await pushLeft(page)
    } else if (phone) {
        const box = await page.locator('[data-button="left"]').boundingBox()
        assert.ok(box)
        const cdp = await context.newCDPSession(page)
        const touchPoints = [{ id: 1, x: box.x + box.width / 2, y: box.y + box.height / 2 }]
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints })
        await page.waitForFunction(() => Number(document.querySelector('.clock')?.textContent) > 0.4)
        if (holds !== true) {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints })
        }
    } else {
        await page.keyboard.down('KeyW')
        await page.waitForFunction(() => Number(document.querySelector('.clock')?.textContent) > 0)
        await page.keyboard.up('KeyW')
        if (holds === true) {
            await page.keyboard.down('KeyA')
        }
    }
    await page.waitForFunction(() => Number(document.querySelector('.clock')?.textContent) > 0.5)

    await stop(page)
    await page.waitForSelector(`${RESUME}:visible`)
    const stopped = await where(page)
    // Longer than SETTLED_MS in main.ts: until then the game takes a press where the pause button was for a double press.
    await page.waitForTimeout(500)
    assert.equal(await where(page), stopped, 'it stands still')
    const seen = await page.locator(RESUME).evaluate((button) => {
        const { left, top, width, height } = button.getBoundingClientRect()
        const others = [...document.querySelectorAll('.pause-others button')].map((one) => one.getBoundingClientRect())
        return {
            onTop: document.elementFromPoint(left + width / 2, top + height / 2) === button,
            inside: top >= 0 && left >= 0 && top + height <= innerHeight && left + width <= innerWidth,
            // More than twice as large as either of the others.
            biggest: others.every((one) => width * height > one.width * one.height * 2),
            fits: others.length === 2 && others.every(({ bottom, height: tall }) => bottom <= innerHeight && tall >= 44),
        }
    })
    assert.deepEqual(seen, { onTop: true, inside: true, biggest: true, fits: true })
    if (folder !== null) {
        await page.screenshot({ path: `${folder}/${on}-${name.replaceAll(/\W+/gu, '-')}.png` })
    }

    if (back !== undefined) {
        // Written down as they come: with no hand on it the run soon falls, and the clock starts again.
        await page.evaluate(() => {
            const clock = document.querySelector('.clock')
            const times: number[] = []
            Object.assign(globalThis, { times })
            new MutationObserver(() => {
                const now = Number(clock?.textContent)
                if (now !== times.at(-1)) {
                    times.push(now)
                }
            }).observe(clock ?? document.body, { childList: true })
        })
        await back(page)
        await page.waitForSelector('.count-in:not(:empty)')
        assert.equal(await where(page), stopped, 'the count starts where it stopped')
        await page.waitForSelector('.count-in:empty', { state: 'attached' })
        const times = await page.waitForFunction(
            (was) => {
                const all = (globalThis as unknown as { times: number[] }).times.filter((time) => time !== was)
                return all.length > 0 ? all : null
            },
            Number.parseFloat(stopped),
        )
        const [next = 0] = (await times.jsonValue()) ?? []
        // A frame counts for at most 0.12 s.
        const passed = next - Number.parseFloat(stopped)
        assert.ok(passed > 0 && passed < 0.15, `goes on from ${stopped}, and the next time is ${next}`)
        if (holds === true) {
            // Nobody who lets go of the ramp gets this far.
            const enough = Number.parseFloat(stopped) + 2.6
            const all = await page.waitForFunction(
                ([from, to]) => {
                    const { times: seen } = globalThis as unknown as { times: number[] }
                    return (seen.some((time) => time < from) || (seen.at(-1) ?? 0) > to) && seen
                },
                [Number.parseFloat(stopped), enough] as const,
            )
            assert.ok(((await all.jsonValue()) || []).every((time) => time >= Number.parseFloat(stopped)), 'it fell')
        }
    }
    await out?.(page)
    assert.deepEqual(wrong, [])
    process.stdout.write(`${on}: ${name}\n`)
}
const play = async (one: Case): Promise<void> => {
    const phone = one.on === 'phone'
    const context = await browser.newContext({
        viewport: phone ? { width: 375, height: 553 } : { width: 640, height: 400 },
        isMobile: phone,
        hasTouch: phone,
    })
    try {
        await playIn(context, one)
    } finally {
        // Also after a failure: a page left open goes on drawing, and the cases after it time out one by one.
        await context.close()
    }
}

const waiting = CASES.filter(({ name, on }) => `${on}: ${name}`.includes(only))
const failed: string[] = []
/** Side by side, as many as a small machine can draw. */
await Promise.all(
    Array.from({ length: 4 }, async () => {
        for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) {
            try {
                await play(next)
            } catch (error) {
                failed.push(`${next.on}: ${next.name}: ${error instanceof Error ? error.message : String(error)}`)
            }
        }
    }),
)
await browser.close()
await server.close()
for (const line of failed) {
    process.stdout.write(`FAILED ${line}\n`)
}
process.exitCode = failed.length === 0 ? 0 : 1
