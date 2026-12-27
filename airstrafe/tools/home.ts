/**
 * The first screen, as a player meets it: on every screen it fits without scrolling, it stays the same when the game
 * grows, and it answers to a finger, a mouse, keys and a controller. `node tools/home.ts [words]` plays the ones whose
 * name has that in it. `--shots <folder>` keeps pictures. CI runs it.
 */
import assert from 'node:assert/strict'
import { AsyncLocalStorage } from 'node:async_hooks'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
import type { BrowserContext, Page } from 'playwright'
import { createServer } from 'vite'

import { likeAnIphone } from './without.ts'

const failed: string[] = []
const only = process.argv.slice(2).find((word, i, all) => !word.startsWith('--') && all[i - 1] !== '--shots') ?? ''
const shotsAt = process.argv.indexOf('--shots')
const folder = shotsAt === -1 ? null : (process.argv[shotsAt + 1] ?? null)
if (folder !== null) {
    mkdirSync(folder, { recursive: true })
}

const root = fileURLToPath(new URL('..', import.meta.url))
const server = await createServer({ root, logLevel: 'error', server: { port: 5196 } })
await server.listen()
const [address = ''] = server.resolvedUrls?.local ?? []
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })

interface Screen {
    name: string
    width: number
    height: number
    /** What the notch and the home bar take. */
    safe?: { top: number; right: number; bottom: number; left: number }
    desk?: true
}
const PHONE: Screen = { name: 'iPhone upright', width: 393, height: 689 }
const DESK: Screen = { name: 'desktop', width: 1280, height: 720, desk: true }
// Phones with the browser's bars showing.
const SCREENS: Screen[] = [
    PHONE,
    { name: 'iPhone sideways', width: 852, height: 330, safe: { top: 0, right: 59, bottom: 21, left: 59 } },
    { name: 'iPhone from the home screen', width: 393, height: 852, safe: { top: 59, right: 0, bottom: 34, left: 0 } },
    { name: 'small iPhone upright', width: 320, height: 454 },
    { name: 'small iPhone sideways', width: 568, height: 232 },
    { name: 'tablet', width: 820, height: 1106 },
    DESK,
    { name: 'low window', width: 1100, height: 420, desk: true },
]

/** What the case that runs has open. */
const opened = new AsyncLocalStorage<BrowserContext[]>()
const open = async (screen: Screen, before?: (context: BrowserContext) => Promise<void>): Promise<Page> => {
    const phone = screen.desk !== true
    const { width, height } = screen
    const context = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone })
    opened.getStore()?.push(context)
    await before?.(context)
    const page = await context.newPage()
    // A slow machine draws one frame a second of the largest screens, and a run needs dozens to get anywhere.
    page.setDefaultTimeout(60_000)
    page.on('pageerror', (error) => failed.push(`${screen.name}: ${error.message}`))
    if (phone) {
        await page.addInitScript(likeAnIphone)
        const cdp = await context.newCDPSession(page)
        await cdp.send('Emulation.setSafeAreaInsetsOverride', {
            insets: screen.safe ?? { top: 0, right: 0, bottom: 0, left: 0 },
        })
    }
    await page.goto(`${address}?gl=1`)
    await page.waitForSelector('html[data-ready="1"]')
    return page
}
const shot = async (page: Page, name: string): Promise<void> => {
    if (folder !== null) {
        await page.screenshot({ path: `${folder}/${name.replaceAll(/\W+/gu, '-')}.png` })
    }
}
/** As it is for whoever has been here before: without the offer to a new player. */
const known = async (page: Page): Promise<void> => {
    await page.evaluate(() => localStorage.setItem('airstrafe/met/1', '1'))
    await page.reload()
    await page.waitForSelector('html[data-ready="1"]')
}
const title = (page: Page): Promise<string> => page.locator('#home h1').innerText()
const line = (page: Page): Promise<string> => page.locator('.line').innerText()
/** Who is watched, and where. */
const watched = (page: Page): Promise<string[]> => page.locator('.step strong').allInnerTexts()
const clock = async (page: Page): Promise<number> => Number(await page.locator('.clock').textContent())
const clockPast = async (page: Page, seconds: number): Promise<void> => {
    await page.waitForFunction((least) => Number(document.querySelector('.clock')?.textContent) > least, seconds)
}
const running = async (page: Page): Promise<void> => {
    await page.waitForSelector('#home', { state: 'hidden' })
    await page.waitForFunction(() => Number(document.querySelector('.clock')?.textContent) > 0.3)
}

/** The game two courses, two modes and ten rivals from now. Only the lists are longer. */
const grow = async (context: BrowserContext): Promise<void> => {
    const add = async (file: string, more: string): Promise<void> => {
        await context.route(`**/src/${file}*`, async (route) => {
            // The server hangs up on a quiet connection, sometimes just as this asks on it.
            const response = await route.fetch({ maxRetries: 3 })
            await route.fulfill({ response, body: `${await response.text()}\n${more}` })
        })
    }
    await add(
        'app/lists.ts',
        `PLACES.push({ ...PLACES[1], id: 'night-harbor', name: 'Night Harbor' },
                     { ...PLACES[1], id: 'glass', name: 'Glass' })
         MODES.push({ id: 'relay', name: 'Relay', about: 'Hand it on at each gate.' },
                    { id: 'still', name: 'Still', about: 'The slowest clean run.' })`,
    )
    await add(
        'ladder/people.ts',
        `PEOPLE.push(...Array.from({ length: 10 }, (_, i) =>
                     ({ ...PEOPLE[1], id: 'new' + i, name: 'Newcomer ' + (i + 1) })))`,
    )
}

interface Box {
    what: string
    box: number[]
}
/** Where things are, and nothing about what they say. */
const boxes = (page: Page, selector: string): Promise<Box[]> =>
    page.evaluate(
        (all) =>
            [...document.querySelectorAll(all)].map((element) => {
                const { left, top, right, bottom } = element.getBoundingClientRect()
                const what = `${element.tagName.toLowerCase()}.${element.className}`
                return { what, box: [left, top, right, bottom].map(Math.round) }
            }),
        selector,
    )
const layout = (page: Page): Promise<Box[]> => boxes(page, '#home :is(h1, p, button, .marks), #corners > *')

/** In sight, clear of the notch and of each other, and large enough for a finger. */
const allInside = (now: Box[], { width, height, safe = { top: 0, right: 0, bottom: 0, left: 0 } }: Screen): void => {
    for (const { what, box } of now) {
        const [left = 0, top = 0, right = 0, bottom = 0] = box
        // Around an icon there is room to press, which may reach a little under the notch.
        const air = what.includes('icon') ? 11 : 0
        const inside =
            left >= safe.left - air &&
            top >= safe.top - air &&
            right <= width - safe.right + air &&
            bottom <= height - safe.bottom + air
        assert.ok(inside, `${what} is out of sight or under the notch: ${box.join(', ')}`)
        assert.ok(!what.startsWith('button') || (right - left >= 44 && bottom - top >= 44), `${what} is small`)
    }
    for (const [i, a] of now.entries()) {
        for (const b of now.slice(i + 1)) {
            const [al = 0, at = 0, ar = 0, ab = 0] = a.box
            const [bl = 0, bt = 0, br = 0, bb = 0] = b.box
            assert.ok(ar <= bl || br <= al || ab <= bt || bb <= at, `${a.what} lies over ${b.what}`)
        }
    }
}

const fits = async (screen: Screen): Promise<void> => {
    const page = await open(screen)
    const { height, safe = { bottom: 0 } } = screen
    const now = await layout(page)
    allInside(now, screen)
    assert.ok(
        await page.evaluate(() => {
            const { scrollHeight, scrollWidth, clientHeight, clientWidth } = document.querySelector('#home') as Element
            return scrollHeight <= clientHeight && scrollWidth <= clientWidth
        }),
        'nothing to scroll',
    )
    await shot(page, `${screen.name} now`)
    await page.context().close()

    const later = await open(screen, grow)
    assert.deepEqual(await layout(later), now, 'the same with five places, five modes and seventeen rivals')
    await shot(later, `${screen.name} grown`)
    await known(later)
    await later.locator('.line').click()
    assert.equal(await later.locator('.modes .option').count(), 5)
    await later.waitForFunction(() => document.querySelectorAll('.rival').length >= 18)
    // The sheet has slid in.
    await later.evaluate(() => Promise.all(document.getAnimations().map(({ finished }) => finished)))
    await shot(later, `${screen.name} grown sheet`)
    // With lights to collect there is a Play in the sheet. It stays in reach under the longer lists.
    await later.locator('.modes .option').nth(1).click()
    const play = await later.locator('.sheet[open] .play').boundingBox()
    assert.ok(play !== null && play.y + play.height <= height - safe.bottom)
    await later.keyboard.press('Escape')

    await later.locator('.watch-door').click()
    await later.locator('[aria-label="Watch Alien"]:enabled').click()
    await later.waitForSelector('#watch:not([hidden])')
    allInside(await boxes(later, '#watch :is(button:not([hidden]), strong, span)'), screen)
    await shot(later, `${screen.name} watching`)
    // The bot's hands, and the longest of the notes: on the bar, clear of it and of each other.
    await later.locator('[aria-label="The surfer before"]').click()
    await later.waitForSelector('[data-note="watching the bot"]')
    await later.waitForFunction(() => /holds you up/u.test(document.querySelector('.hint')?.textContent ?? ''))
    const hands = '#shown-hands > :is(.touch-button:not(.tapped), .shown-caps, em), #hud .hint, .step, .watch-both, #watch > button'
    allInside(await boxes(later, hands), screen)
    await shot(later, `${screen.name} hands`)
    await later.context().close()
}

const swipe = async (page: Page, from: [number, number], by: number): Promise<void> => {
    const cdp = await page.context().newCDPSession(page)
    const send = async (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number): Promise<void> => {
        await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [{ id: 1, x, y: from[1] }] })
    }
    await send('touchStart', from[0])
    for (let i = 1; i <= 5; i += 1) {
        await send('touchMove', from[0] + (by * i) / 5)
    }
    await send('touchEnd', from[0] + by)
}

const plug = (page: Page): Promise<void> =>
    page.evaluate(async () => {
        const pad = {
            index: 0,
            connected: true,
            mapping: 'standard',
            axes: [0, 0, 0, 0],
            buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
        }
        Object.assign(globalThis, { madeUpPad: pad })
        navigator.getGamepads = () => [pad] as unknown as (Gamepad | null)[]
        // The game has to see it with nothing pressed first: a button that is down by then is how it connects.
        for (let i = 0; i < 2; i += 1) {
            await new Promise((done) => requestAnimationFrame(done))
        }
    })
const press = async (page: Page, ...buttons: number[]): Promise<void> => {
    for (const button of buttons) {
        for (const pressed of [true, false]) {
            await page.evaluate(
                async ([at, down]) => {
                    const { madeUpPad } = globalThis as unknown as { madeUpPad: { buttons: { pressed: boolean }[] } }
                    Object.assign(madeUpPad.buttons[at] ?? {}, { pressed: down })
                    // Read once a frame.
                    for (let i = 0; i < 2; i += 1) {
                        await new Promise((done) => requestAnimationFrame(done))
                    }
                },
                [button, pressed] as const,
            )
        }
    }
}
const [BOTTOM, RIGHT_FACE, START, UP, DOWN, LEFT_PAD, RIGHT] = [0, 1, 9, 12, 13, 14, 15]

const CASES: [string, () => Promise<void>][] = [
    ...SCREENS.map((screen): [string, () => Promise<void>] => [screen.name, () => fits(screen)]),
    [
        'one tap and a new player surfs',
        async () => {
            const page = await open(PHONE)
            assert.equal(await title(page), 'First Light')
            await page.tap('.play')
            await running(page)
            await page.context().close()
        },
    ],
    [
        'swiping',
        async () => {
            const page = await open(PHONE)
            await swipe(page, [300, 350], -160)
            assert.equal(await title(page), 'Long Water')
            await swipe(page, [100, 350], 160)
            assert.equal(await title(page), 'First Light')
            await swipe(page, [100, 350], 160)
            assert.equal(await title(page), 'Open Hills')
            const play = await page.locator('#home .play').boundingBox()
            assert.ok(play)
            await swipe(page, [300, play.y + 30], -160)
            assert.equal(await title(page), 'First Light')
            assert.ok(await page.locator('#home').isVisible(), 'a swipe over Play does not play')
            await swipe(page, [200, 350], -30)
            assert.equal(await title(page), 'First Light', 'a short one goes back')
            await page.context().close()
        },
    ],
    [
        'the fastest is two taps away, and one tap changes everything else',
        async () => {
            const page = await open(PHONE)
            await page.tap('.watch-door')
            assert.equal(await page.locator('.rival').first().getAttribute('data-who'), 'alien')
            await page.locator('[aria-label="Watch Alien"]:enabled').tap()
            await page.waitForSelector('#watch:not([hidden])')
            assert.deepEqual(await watched(page), ['Alien', 'First Light'])
            assert.match(await page.locator('.step span').innerText(), /^\d+\.\d\d, fastest$/u)
            await page.waitForSelector('[data-note="watching Alien"]')
            await shot(page, 'watching Alien')
            await page.tap('[aria-label="The surfer before"]')
            await page.waitForSelector('[data-note="watching the bot"]')
            await page.tap('[aria-label="The next surfer"]')
            await page.waitForSelector('[data-note="watching Alien"]')
            await page.tap('[aria-label="The next course"]')
            await page.waitForFunction(() => /^\d/u.test(document.querySelector('.step span')?.textContent ?? ''))
            assert.deepEqual(await watched(page), ['Alien', 'Long Water'])
            // Back to where it began: watching a course does not choose it.
            await page.tap('.watch-leave')
            assert.equal(await title(page), 'First Light')
            await page.reload()
            await page.waitForSelector('html[data-ready="1"]')
            assert.equal(await title(page), 'First Light')
            await page.context().close()
        },
    ],
    [
        'everybody can be watched with lights to collect chosen too, and comes along to another course',
        async () => {
            const page = await open(PHONE)
            await page.evaluate(() => {
                localStorage.setItem('airstrafe/met/1', '1')
                localStorage.setItem('airstrafe/choices/1', '{"mode":"dare"}')
            })
            await page.reload()
            await page.waitForSelector('html[data-ready="1"]')
            await page.tap('.watch-door')
            await page.locator('[aria-label="Watch Alien"]:enabled').waitFor()
            await page.locator('[aria-label="Watch Sable"]:enabled').tap()
            await page.waitForSelector('[data-note="watching Sable"]')
            await page.tap('[aria-label="The next course"]')
            // Another window comes in between: the bar says who it is all the same, and nothing moves.
            await page.evaluate(() => globalThis.dispatchEvent(new Event('blur')))
            await page.waitForFunction(() => /^\d/u.test(document.querySelector('.step span')?.textContent ?? ''))
            assert.deepEqual(await watched(page), ['Sable', 'Long Water'])
            await page.tap('.pause-resume')
            await page.waitForFunction(() => Number(document.querySelector('.clock')?.textContent) > 0.3)
            await page.tap('.watch-leave')
            assert.equal(await title(page), 'First Light')
            assert.match(await line(page), /^Dare/u)
            await page.context().close()
        },
    ],
    [
        'a new player is offered a run to watch, once, and can go on to play it',
        async () => {
            const page = await open(PHONE)
            assert.match(await line(page), /^First time\? Watch/u)
            await page.tap('.line')
            await page.waitForSelector('[data-note="watching the bot"]')
            // At once: only the second of a double press is not meant.
            await page.evaluate(() => {
                const next = document.querySelector('[aria-label="The next course"]')
                const { x = 0, y = 0 } = next?.getBoundingClientRect() ?? {}
                const at = { bubbles: true, detail: 1, clientX: x + 20, clientY: y + 20 }
                next?.dispatchEvent(new MouseEvent('click', at))
            })
            await page.waitForFunction(() => document.querySelectorAll('.step strong')[1]?.textContent === 'Long Water')
            await page.tap('.watch-play')
            await page.waitForSelector('#watch', { state: 'hidden' })
            await page.waitForSelector('[data-note="ghost: the bot"]')
            await page.waitForSelector('[data-button="menu"]')
            assert.doesNotMatch(await page.locator('.hint').innerText(), /how it is done/u, 'the hints are for the player')
            await page.reload()
            await page.waitForSelector('html[data-ready="1"]')
            assert.equal(await title(page), 'Long Water', 'played is chosen')
            assert.doesNotMatch(await line(page), /First time/u)
            await page.context().close()
        },
    ],
    [
        'one tap takes the hands and the words away, for good, and Alien has none to show',
        async () => {
            const page = await open(PHONE)
            await page.tap('.line')
            await page.waitForSelector('#shown-hands:not([hidden]) .touch-button.on')
            await page.waitForFunction(() => /holds you up/u.test(document.querySelector('.hint')?.textContent ?? ''))
            await page.tap('.watch-help')
            await page.waitForSelector('#shown-hands', { state: 'hidden' })
            await page.waitForFunction(() => document.querySelector('.hint')?.textContent === '')
            await page.tap('.watch-leave')
            await page.reload()
            await page.waitForSelector('html[data-ready="1"]')
            await page.tap('.watch-door')
            await page.locator('[aria-label="Watch the bot"]').tap()
            await page.waitForSelector('.watch-help[aria-pressed="false"]')
            assert.ok(await page.locator('#shown-hands').isHidden(), 'it stays off')
            await page.tap('.watch-help')
            await page.waitForSelector('#shown-hands:not([hidden])')
            // Round to the first one from the last.
            await page.tap('[aria-label="The next surfer"]')
            await page.waitForSelector('[data-note="watching Alien"]')
            assert.ok(await page.locator('#shown-hands').isHidden())
            assert.ok(await page.locator('.watch-help').isHidden())
            await page.context().close()
        },
    ],
    [
        'taking over on a phone: from where they were, as often as one likes, and it counts for nothing',
        async () => {
            const page = await open(PHONE)
            await page.tap('.line')
            await page.waitForSelector('[data-note="watching the bot"]')
            await page.tap('[aria-label="The next course"]')
            await page.waitForFunction(() => document.querySelectorAll('.step strong')[1]?.textContent === 'Long Water')
            // On the ramp, with the speed that brought them there.
            await clockPast(page, 2)
            await page.tap('.watch-take')
            await page.waitForSelector('.count-in:not(:empty)')
            const from = await clock(page)
            assert.ok(from >= 2)
            await page.waitForSelector('[data-note="ghost: the bot"]')
            await page.waitForSelector('[data-button="jump"]')
            await clockPast(page, from)
            await page.waitForFunction(() => document.querySelector('.count-in')?.textContent === '')
            await page.tap('[data-button="menu"]', { force: true })
            await page.waitForSelector('#pause:not([hidden])')
            await page.tap('.pause-others :text("Restart")')
            await page.waitForSelector('.count-in:not(:empty)')
            assert.equal(await clock(page), from, 'back to the same moment')
            await clockPast(page, from + 0.3)
            await page.tap('[data-button="menu"]', { force: true })
            await page.tap('.pause-others :text("Leave")')
            assert.equal(await title(page), 'First Light', 'taking over somewhere does not choose the place')
            const kept = await page.evaluate(() => JSON.stringify({ ...localStorage }))
            assert.doesNotMatch(kept, /inputs/u, 'no best run')
            assert.doesNotMatch(kept, /long-water\\+":[1-9]/u, 'no practice for the others')
            await page.context().close()
        },
    ],
    [
        'taking over with keys and with a controller',
        async () => {
            const page = await open(DESK)
            await page.click('.watch-door')
            await page.locator('[aria-label="Watch the bot"]').click()
            await clockPast(page, 1)
            await page.waitForSelector('.shown-caps b.on')
            await page.click('.watch-take')
            await page.waitForSelector('.count-in:not(:empty)')
            await page.waitForFunction(() => document.pointerLockElement !== null)
            const from = await clock(page)
            await clockPast(page, from)
            await page.keyboard.press('KeyR')
            await page.waitForSelector('.count-in:not(:empty)')
            assert.equal(await clock(page), from)
            await page.keyboard.press('Escape')
            await page.click('.pause-others :text("Leave")')
            await plug(page)
            await press(page, RIGHT, LEFT_PAD)
            for (const button of ['.watch-door', '[aria-label="Watch the bot"]']) {
                await page.locator(button).focus()
                await press(page, BOTTOM)
            }
            await clockPast(page, 1)
            await page.waitForSelector('.shown-stick i.on')
            await page.locator('.watch-take').focus()
            await press(page, BOTTOM)
            await page.waitForSelector('.count-in:not(:empty)')
            await page.waitForSelector('#watch', { state: 'hidden' })
            await page.context().close()

            // Somebody else is on their way, and the run is taken over before they are here.
            const other = await open(PHONE)
            await other.tap('.line')
            await other.waitForSelector('[data-note="watching the bot"]')
            await clockPast(other, 1)
            await other.evaluate(() => {
                document.querySelector<HTMLElement>('[aria-label="The next surfer"]')?.click()
                document.querySelector<HTMLElement>('.watch-take')?.click()
            })
            await other.waitForSelector('.count-in:not(:empty)')
            await other.waitForTimeout(2000)
            assert.ok(await other.locator('#watch').isHidden(), 'the run stays the player\'s')
            await other.context().close()
        },
    ],
    [
        'the clock starts at zero, whatever the view behind the menu had come to',
        async () => {
            const page = await open(PHONE)
            // In one go: a slow machine takes a while to the next frame, and a pause can come before it.
            const said = await page.evaluate(async () => {
                const clock = document.querySelector('.clock')
                while (Number(clock?.textContent) < 1) {
                    await new Promise((done) => requestAnimationFrame(done))
                }
                document.querySelector<HTMLElement>('#home .play')?.click()
                return [clock?.textContent, document.querySelector('.speed')?.textContent]
            })
            assert.deepEqual(said, ['0.00', '0'])
            await page.context().close()
        },
    ],
    [
        'the line over Play names who comes',
        async () => {
            const page = await open(PHONE)
            await page.evaluate(() => {
                localStorage.setItem('airstrafe/met/1', '1')
                // Nobody expects Pip to have finished here on the first day.
                localStorage.setItem('airstrafe/choices/1', '{"course":"long-water","against":"pip"}')
            })
            await page.reload()
            await page.waitForSelector('html[data-ready="1"]')
            assert.equal(await line(page), 'The bot shows the way')
            await page.tap('#home .play')
            await page.waitForSelector('[data-note="ghost: the bot"]')
            await page.context().close()
        },
    ],
    [
        'nothing starts late, and Play never stays stuck',
        async () => {
            const page = await open(PHONE)
            await page.evaluate(() => {
                localStorage.setItem('airstrafe/met/1', '1')
                localStorage.setItem('airstrafe/choices/1', '{"against":"alien"}')
            })
            let here = (): void => {}
            const held = new Promise<void>((done) => {
                here = done
            })
            await page.route('**/ladder/plans/**', async (route) => {
                await held
                await route.continue()
            })
            await page.reload()
            await page.waitForSelector('html[data-ready="1"]')
            await page.tap('#home .play')
            await page.waitForFunction(() => /gets ready/u.test(document.querySelector('#home .play')?.textContent ?? ''))
            await page.tap('.watch-door')
            await page.locator('[aria-label="Watch Sable"]:enabled').waitFor()
            await page.evaluate(() => {
                document.querySelector<HTMLElement>('[aria-label="Watch Sable"]')?.click()
                document.querySelector<HTMLDialogElement>('.plays')?.close()
            })
            here()
            await page.waitForTimeout(1500)
            assert.ok(await page.locator('#home').isVisible(), 'nobody asked for a run any more')
            assert.equal(await page.locator('#home .play').innerText(), 'Play')
            await page.tap('#home .play')
            await page.waitForSelector('[data-note="ghost: Alien"]')
            await page.context().close()
        },
    ],
    [
        'a link does not choose for good',
        async () => {
            const page = await open(PHONE)
            await page.goto(`${address}?gl=1&course=long-water&preset=cs16`)
            await page.waitForSelector('html[data-ready="1"]')
            assert.equal(await title(page), 'Long Water')
            await page.tap('.settings-door')
            await page.tap('.settings header .icon')
            await page.tap('#home .play')
            await running(page)
            await page.goto(`${address}?gl=1`)
            await page.waitForSelector('html[data-ready="1"]')
            assert.equal(await title(page), 'First Light')
            await page.context().close()
        },
    ],
    [
        'what was chosen is remembered',
        async () => {
            const page = await open(PHONE)
            await page.tap('[aria-label="The next place"]')
            await page.tap('.settings-door')
            await page.tap('.settings :text("Modern")')
            await page.tap('.settings header .icon')
            await page.tap('.watch-door')
            await page.locator('[aria-label="Race Sable"]:enabled').tap()
            await running(page)
            assert.equal(await page.locator('.clock').getAttribute('data-note'), 'ghost: Sable')
            await page.reload()
            await page.waitForSelector('html[data-ready="1"]')
            assert.equal(await title(page), 'Long Water')
            assert.match(await line(page), /^Against Sable/u)
            await page.tap('.settings-door')
            assert.match(await page.locator('.settings [aria-pressed="true"]').last().innerText(), /^Modern/u)
            await page.context().close()
        },
    ],
    [
        'keys',
        async () => {
            const page = await open(DESK)
            await page.keyboard.press('ArrowRight')
            assert.equal(await title(page), 'Long Water')
            await page.keyboard.press('ArrowLeft')
            await page.click('.watch-door')
            await page.waitForSelector('[aria-label="Watch Sable"]:enabled')
            await page.keyboard.press('ArrowDown')
            assert.match((await page.evaluate(() => document.activeElement?.ariaLabel)) ?? '', /^(Watch|Race)/u)
            await page.keyboard.press('ArrowRight')
            await page.keyboard.press('Escape')
            assert.equal(await title(page), 'First Light', 'the arrows belong to the sheet while it is open')
            await page.locator('.watch-door').focus()
            await page.keyboard.press('Enter')
            await page.waitForSelector('.plays[open]')
            // The fastest has the focus already.
            await page.locator('[aria-label="Watch Alien"]:enabled').waitFor()
            await page.locator('[aria-label="Watch Alien"]').focus()
            await page.keyboard.press('Enter')
            await page.waitForSelector('#watch:not([hidden])')
            assert.equal(await page.evaluate(() => document.pointerLockElement), null, 'the mouse stays free')
            await page.keyboard.press('Escape')
            await page.waitForSelector('#home:not([hidden])')
            await page.locator('#home .play').focus()
            await page.keyboard.press('Enter')
            await page.waitForSelector('#home', { state: 'hidden' })
            await page.context().close()
        },
    ],
    [
        'a controller',
        async () => {
            const page = await open(DESK)
            await plug(page)
            await press(page, RIGHT)
            assert.equal(await title(page), 'Long Water')
            // Up from the first thing to the message of the day, which no press may play through.
            await page.locator('.notice-door').focus()
            await press(page, BOTTOM)
            await page.waitForSelector('.notice[open]')
            await press(page, START)
            assert.equal(await page.locator('.notice').count(), 0)
            assert.ok(await page.locator('#home').isVisible(), 'Start closes the board and plays nothing')
            await page.locator('.watch-door').focus()
            await press(page, BOTTOM)
            await page.waitForSelector('.plays[open]')
            await press(page, UP, UP, DOWN, RIGHT_FACE)
            assert.equal(await page.locator('.plays[open]').count(), 0)
            await page.locator('.watch-door').focus()
            await press(page, BOTTOM)
            await page.locator('[aria-label="Watch Alien"]:enabled').focus()
            await press(page, BOTTOM)
            await page.waitForSelector('#watch:not([hidden])')
            await press(page, DOWN)
            assert.ok(await page.evaluate(() => document.activeElement?.closest('#watch') !== null), 'along the bar')
            await press(page, RIGHT_FACE)
            await page.waitForSelector('#home:not([hidden])')
            await press(page, START)
            await page.waitForSelector('#home', { state: 'hidden' })
            await page.context().close()
        },
    ],
]

const waiting = CASES.filter(([name]) => name.includes(only))
/** Side by side, as many as a small machine can draw. */
await Promise.all(
    Array.from({ length: 4 }, async () => {
        for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) {
            const [name, play] = next
            const contexts: BrowserContext[] = []
            try {
                await opened.run(contexts, play)
                process.stdout.write(`${name}\n`)
            } catch (error) {
                failed.push(`${name}: ${error instanceof Error ? error.message : String(error)}`)
            } finally {
                // Left open it would go on drawing, and slow down every test after it.
                await Promise.all(contexts.map((context) => context.close()))
            }
        }
    }),
)
await browser.close()
await server.close()
for (const text of failed) {
    process.stdout.write(`FAILED ${text}\n`)
}
process.exitCode = failed.length === 0 ? 0 : 1
