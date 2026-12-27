/**
 * The end of a run, as a player meets it, on every size of screen and with every hand: what it says, that the way back
 * into a run is one press, and that the spot that cost the most can be watched. `node tools/finish.ts [words]` plays the
 * ones whose name has that in it. `--shots <folder>` keeps pictures. CI runs it.
 */
import assert from 'node:assert/strict'
import { AsyncLocalStorage } from 'node:async_hooks'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
import type { BrowserContext, Page } from 'playwright'
import { createServer } from 'vite'

import { finishAs, hurry } from './pilot.ts'
import { likeAnIphone } from './without.ts'

const only = process.argv.slice(2).find((word, i, all) => !word.startsWith('--') && all[i - 1] !== '--shots') ?? ''
const shotsAt = process.argv.indexOf('--shots')
const folder = shotsAt === -1 ? null : (process.argv[shotsAt + 1] ?? null)
if (folder !== null) {
    mkdirSync(folder, { recursive: true })
}
const root = fileURLToPath(new URL('..', import.meta.url))
const server = await createServer({ root, logLevel: 'error', server: { port: 5193 } })
await server.listen()
const [address = ''] = server.resolvedUrls?.local ?? []
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })

interface Setting {
    width?: number
    height?: number
    desk?: true
    safe?: { top: number; right: number; bottom: number; left: number }
    skill?: 'beginner' | 'regular' | 'expert'
    query?: string
    choices?: string
}
const failed: string[] = []
/** What the case that runs has open. */
const opened = new AsyncLocalStorage<BrowserContext[]>()

const open = async ({ width = 393, height = 689, desk, safe, skill = 'regular', query = '', choices }: Setting): Promise<Page> => {
    const phone = desk !== true
    const context = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone })
    opened.getStore()?.push(context)
    const page = await context.newPage()
    page.setDefaultTimeout(60_000)
    page.on('pageerror', (error) => failed.push(error.message))
    if (phone) {
        await page.addInitScript(likeAnIphone)
        const cdp = await context.newCDPSession(page)
        const insets = safe ?? { top: 0, right: 0, bottom: 0, left: 0 }
        await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets })
    }
    await page.addInitScript((kept) => {
        // Two weeks in, so that there is somebody on the board, and the same ones each time.
        const world = { seed: 7, since: Math.floor(Date.now() / 86_400_000) - 14, runs: {} }
        localStorage.setItem('airstrafe/world/1', JSON.stringify(world))
        if (kept !== undefined && localStorage.getItem('airstrafe/choices/1') === null) {
            localStorage.setItem('airstrafe/choices/1', kept)
        }
    }, choices)
    await hurry(page)
    await finishAs(page, skill)
    await page.goto(`${address}?gl=1&${query}`)
    await page.waitForSelector('html[data-ready="1"]')
    return page
}
const fast = (page: Page, on: boolean): Promise<void> =>
    page.evaluate((now) => void Object.assign(globalThis, { hurries: now }), on)
/** To the finish, quickly, and then until its buttons take a press. */
const toFinish = async (page: Page): Promise<void> => {
    await fast(page, true)
    await page.waitForSelector('#finish:not([hidden])', { timeout: 180_000 })
    await fast(page, false)
    await page.waitForTimeout(1200)
}
const start = async (page: Page, desk?: true): Promise<void> => {
    await (desk === true ? page.click('#home .play') : page.tap('#home .play'))
    await toFinish(page)
}
const text = (page: Page, selector: string): Promise<string> => page.locator(selector).innerText()
const clock = async (page: Page): Promise<number> => Number(await page.locator('.clock').textContent())
const shot = async (page: Page, name: string): Promise<void> => {
    if (folder !== null) {
        await page.screenshot({ path: `${folder}/${name.replaceAll(/\W+/gu, '-')}.png` })
    }
}
/** Until the watched ramp has gone by and begins again. Seen frame by frame, so it does not matter when one starts to look. */
const comesAgain = async (page: Page): Promise<void> => {
    await fast(page, true)
    await page.evaluate(() => void Object.assign(globalThis, { latest: 0 }))
    await page.waitForFunction(() => {
        const now = Number(document.querySelector('.clock')?.textContent)
        const latest = Math.max(now, Number(Reflect.get(globalThis, 'latest')))
        Object.assign(globalThis, { latest })
        return now < latest - 1
    })
    await fast(page, false)
}
const inARun = async (page: Page): Promise<void> => {
    await page.waitForSelector('#finish', { state: 'hidden' })
    assert.ok(await page.locator('#home').isHidden())
    assert.ok((await clock(page)) < 5, 'from the start')
}

/** As long as the words can get. */
const longest = (page: Page): Promise<void> =>
    page.evaluate(() => {
        const say = (selector: string, text: string): void => {
            for (const one of document.querySelectorAll(`#finish ${selector}`)) {
                one.textContent = text
            }
        }
        say('h2', '1:22.09')
        document.querySelector('#finish h2')?.classList.add('long')
        say('p', '11.55\u00A0s behind Dozer')
        say('.finish-spot strong', 'Ramp 10: 2 falls, 11.55\u00A0s\u00A0lost')
        say('.finish-spot span', 'Watch your best run take it')
    })

/** Everything in sight, clear of the notch and of each other, large enough, and Again the largest. */
const fits = async (page: Page, { width = 393, height = 689, safe = { top: 0, right: 0, bottom: 0, left: 0 } }: Setting): Promise<void> => {
    const boxes = await page.evaluate(() =>
        [...document.querySelectorAll('#finish :is(h2, p, button)')].map((element) => {
            const { left, top, right, bottom } = element.getBoundingClientRect()
            return { what: `${element.tagName} ${element.textContent}`, left, top, right, bottom }
        }),
    )
    assert.equal(boxes.length, 7, 'a time, two lines, a spot, Again and two doors')
    for (const [i, { what, left, top, right, bottom }] of boxes.entries()) {
        const inside =
            left >= safe.left && top >= safe.top && right <= width - safe.right && bottom <= height - safe.bottom
        assert.ok(inside, `${what} is out of sight: ${[left, top, right, bottom].map(Math.round).join(', ')}`)
        assert.ok(!what.startsWith('BUTTON') || bottom - top >= 44, `${what} is small`)
        for (const other of boxes.slice(i + 1)) {
            const clear = right <= other.left || other.right <= left || bottom <= other.top || other.bottom <= top
            assert.ok(clear, `${what} lies over ${other.what}`)
        }
    }
}

const SCREENS: [string, Setting][] = [
    ['iPhone upright', {}],
    ['iPhone sideways', { width: 852, height: 330, safe: { top: 0, right: 59, bottom: 21, left: 59 } }],
    ['iPhone from the home screen', { width: 393, height: 852, safe: { top: 59, right: 0, bottom: 34, left: 0 } }],
    ['small iPhone upright', { width: 320, height: 454 }],
    ['small iPhone sideways', { width: 568, height: 232 }],
    ['desktop', { width: 1280, height: 720, desk: true }],
]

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
const press = async (page: Page, button: number): Promise<void> => {
    for (const pressed of [true, false]) {
        await page.evaluate(
            async ([at, down]) => {
                const { madeUpPad } = globalThis as unknown as { madeUpPad: { buttons: { pressed: boolean }[] } }
                Object.assign(madeUpPad.buttons[at] ?? {}, { pressed: down })
                for (let i = 0; i < 2; i += 1) {
                    await new Promise((done) => requestAnimationFrame(done))
                }
            },
            [button, pressed] as const,
        )
    }
}
const [BOTTOM, RIGHT_FACE, TOP, DOWN] = [0, 1, 3, 13]

const CASES: [string, () => Promise<Page>][] = [
    ...SCREENS.map(([name, setting]): [string, () => Promise<Page>] => [
        name,
        async () => {
            const page = await open(setting)
            await start(page, setting.desk)
            await fits(page, setting)
            await shot(page, name)
            await longest(page)
            await fits(page, setting)
            await shot(page, `${name} longest`)
            return page
        },
    ]),
    [
        'one tap and the next run begins, and the best is kept',
        async () => {
            const page = await open({})
            await start(page)
            assert.match(await text(page, '#finish h2'), /^\d+\.\d\d$/u)
            assert.equal(await text(page, '#finish p >> nth=0'), 'A first time to beat')
            assert.match(await text(page, '#finish p >> nth=1'), /^\d+\.\d\d\ss (behind|ahead of) the bot$/u)
            assert.equal(await page.locator('[data-button]').count(), 0, 'nothing else to press')
            await page.tap('.finish-again')
            await inARun(page)
            await toFinish(page)
            assert.match(await text(page, '#finish p >> nth=0'), /^(\d+\.\d\d\ss off your best|A new best, by .*|Level with your best)$/u)
            await page.tap('.finish-others :text("Leave")')
            await page.waitForSelector('#home:not([hidden])')
            assert.ok(await page.locator('#finish').isHidden())
            assert.match(await text(page, '.line'), /^Against your best/u)
            return page
        },
    ],
    [
        'the thumb that was still surfing presses nothing',
        async () => {
            const page = await open({})
            await page.tap('#home .play')
            await page.evaluate(() => {
                // At once, on every button, the moment the screen comes.
                const finish = document.querySelector<HTMLElement>('#finish')
                new MutationObserver(() => {
                    if (finish?.hidden === false) {
                        for (const button of finish.querySelectorAll('button')) {
                            button.click()
                        }
                        // And what the other hand was steering with.
                        for (const code of ['ArrowRight', 'KeyR', 'Escape']) {
                            document.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }))
                        }
                    }
                }).observe(finish ?? document.body, { attributes: true })
            })
            await toFinish(page)
            assert.ok(await page.locator('#finish').isVisible())
            assert.equal(await page.locator('dialog[open]').count(), 0)
            assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Again')
            return page
        },
    ],
    [
        'the spot that cost the most, taken by somebody better, again and again, and then by the player',
        async () => {
            const page = await open({ skill: 'beginner', query: 'course=long-water' })
            await start(page)
            const said = await text(page, '.finish-spot strong')
            const ramp = /^Ramp (\d+): (one fall, |\d+ falls, )?\d+\.\d\d\ss\slost$/u.exec(said)?.[1]
            assert.ok(ramp, said)
            assert.equal(await text(page, '.finish-spot span'), 'Watch the bot take it')
            assert.equal(await page.locator('.finish-map .here').count(), 1)
            await page.tap('.finish-spot')
            await page.waitForSelector('#watch:not([hidden])')
            // The bar comes a frame before the clock's real time.
            await page.waitForFunction(() => Number(document.querySelector('.clock')?.textContent) > 0)
            assert.equal(await text(page, '.step strong >> nth=1'), `Ramp ${ramp}, Long Water`)
            const from = await clock(page)
            assert.ok(Number(ramp) === 1 || from > 2, `not from the start: ${from}`)
            await shot(page, 'the spot watched')
            await comesAgain(page)
            // And back to how it went, also in the dark moment between two times.
            const time = await page.locator('#finish h2').textContent()
            await page.evaluate(() => {
                const veil = document.querySelector('#veil')
                const seen = new MutationObserver(() => {
                    if (veil?.classList.contains('dark')) {
                        seen.disconnect()
                        document.querySelector<HTMLElement>('.watch-leave')?.click()
                    }
                })
                seen.observe(veil ?? document.body, { attributes: true })
            })
            await fast(page, true)
            await page.waitForSelector('#finish:not([hidden])')
            await fast(page, false)
            await page.waitForTimeout(500)
            assert.equal(await page.locator('#veil.dark').count(), 0)
            assert.ok(await page.locator('#watch').isHidden())
            assert.equal(await text(page, '#finish h2'), time)
            await page.waitForTimeout(800)
            await page.tap('.finish-spot')
            await page.waitForSelector('#watch:not([hidden])')
            await page.waitForTimeout(500)
            await page.tap('.watch-take')
            await page.waitForSelector('.count-in:not(:empty)')
            await toFinish(page)
            assert.equal(await text(page, '#finish p >> nth=0'), 'Taken over, so it is not kept')
            await page.tap('.finish-again')
            await page.waitForSelector('.count-in:not(:empty)')
            return page
        },
    ],
    [
        'ramp by ramp, behind its door',
        async () => {
            const page = await open({ skill: 'beginner' })
            await start(page)
            await page.tap('.finish-others :text("Ramp by ramp")')
            await page.waitForSelector('.ramps[open]')
            assert.equal(await page.locator('.ramps li').count(), 4)
            assert.equal(await page.locator('.ramps li.here').count(), 1)
            await page.waitForTimeout(400)
            await shot(page, 'ramp by ramp')
            // Twice, as an impatient thumb does. The second press is not for what comes.
            await page.locator('.ramps li:nth-child(2) .watch').dblclick()
            await page.waitForSelector('#watch:not([hidden])')
            assert.equal(await text(page, '.step strong >> nth=1'), 'Ramp 2, First Light')
            assert.equal(await page.locator('dialog[open]').count(), 0)

            // The last one ends at the line, and comes again all the same.
            await page.tap('.watch-leave')
            await page.waitForTimeout(800)
            await page.tap('.finish-others :text("Ramp by ramp")')
            await page.waitForTimeout(400)
            await page.tap('.ramps li:nth-child(4) .watch')
            await page.waitForSelector('#watch:not([hidden])')
            await comesAgain(page)
            return page
        },
    ],
    [
        'gates and lights',
        async () => {
            const page = await open({ query: 'course=open-hills' })
            await start(page)
            assert.equal(await text(page, '.finish-others button >> nth=0'), 'Gate by gate')
            await shot(page, 'gates')
            await page.goto(`${address}?gl=1&sparks=dare`)
            await page.waitForSelector('html[data-ready="1"]')
            await start(page)
            assert.match(await text(page, '#finish p >> nth=0'), /^\d+ of \d+ lights/u)
            assert.ok(await page.locator('.finish-spot').isHidden(), 'the race is not the point')
            await shot(page, 'lights')
            await page.tap('.finish-others :text("Leave")')
            await page.tap('.watch-door')
            await page.tap('[aria-label="Watch the bot"]')
            await page.waitForFunction(() => Number(document.querySelector('.clock')?.textContent) > 1)
            await page.tap('.watch-take')
            await page.waitForSelector('.count-in:not(:empty)')
            await toFinish(page)
            assert.equal(await text(page, '#finish p >> nth=1'), 'Taken over, so it is not kept')
            return page
        },
    ],
    [
        'a mouse and keys',
        async () => {
            const page = await open({ width: 1280, height: 720, desk: true })
            await start(page, true)
            assert.equal(await page.evaluate(() => document.pointerLockElement), null, 'the mouse is free')
            await page.waitForTimeout(200)
            assert.ok(await page.locator('#finish').isVisible(), 'letting go of the mouse is no pause')
            await page.click('.finish-again')
            await inARun(page)
            await toFinish(page)
            await page.keyboard.press('ArrowDown')
            await page.keyboard.press('Enter')
            await page.waitForSelector('.ramps[open]')
            await page.keyboard.press('KeyR')
            assert.ok(await page.locator('#finish').isVisible(), 'nothing starts under a sheet')
            await page.keyboard.press('Escape')
            assert.ok(await page.locator('#finish').isVisible(), 'and its Esc is its own')
            await page.keyboard.press('KeyR')
            await inARun(page)
            await toFinish(page)
            await page.keyboard.press('Enter')
            await inARun(page)
            await toFinish(page)
            await page.keyboard.press('Escape')
            await page.waitForSelector('#home:not([hidden])')
            return page
        },
    ],
    [
        'a controller',
        async () => {
            const page = await open({ width: 1280, height: 720, desk: true })
            await plug(page)
            await press(page, BOTTOM)
            await toFinish(page)
            await press(page, BOTTOM)
            await inARun(page)
            await toFinish(page)
            await press(page, DOWN)
            await press(page, BOTTOM)
            await page.waitForSelector('.ramps[open]')
            await press(page, TOP)
            assert.ok(await page.locator('#finish').isVisible(), 'nothing starts under a sheet')
            await press(page, RIGHT_FACE)
            assert.equal(await page.locator('dialog[open]').count(), 0)
            assert.ok(await page.locator('#finish').isVisible())
            await press(page, TOP)
            await inARun(page)
            await toFinish(page)
            await press(page, RIGHT_FACE)
            await page.waitForSelector('#home:not([hidden])')
            return page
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
for (const line of failed) {
    process.stdout.write(`FAILED ${line}\n`)
}
process.exitCode = failed.length === 0 ? 0 : 1
