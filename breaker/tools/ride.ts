/**
 * Opens the built page as on a computer, clicks, and rides for a moment with the mouse and the keyboard. Then opens it
 * as a phone does: the wave rides itself, and after a tap, a no, another tap and a yes, it is ridden by tilting.
 *
 *   npm run build && npm run ride                      the page in dist/
 *   npm run ride -- --at https://example.com/          a page somewhere else, at its real address
 *                                                      (behind a proxy: NODE_USE_ENV_PROXY=1 in front of it)
 *   npm run ride -- --shots <folder>                   keeps a picture of the start, the ride and the phone's pages
 *
 * It draws in software on WebGL 2: it proves what is drawn and how the game answers, never how fast or how it feels.
 * It does not notice a sea that stands still or a board that is missing: open the pictures.
 */
import assert from 'node:assert/strict'
import { existsSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

import { chromium } from 'playwright'
import type { Page } from 'playwright'
import { preview } from 'vite'

import { FEELS } from '../src/core/tilt.ts'
import { STEADY, readingOf, sees } from './phone.ts'
import type { Hold, Move } from './phone.ts'

const { values: options } = parseArgs({ options: { at: { type: 'string' }, shots: { type: 'string' } } })

/** Small, because software draws it: a frame of the whole sea takes a second or two. */
const DESK = { width: 480, height: 270 }
/** Game time between two looks at the wave. */
const LOOK_MS = 50
/** How long to ride: past the first drop, onto the face, and well ahead of the break. */
const RIDE_S = 6
/** Frames of the live page to wait for: by the 60th the game itself has noticed a blank picture and said so. */
const FRAMES = 65

/**
 * How far apart two looks at the page are, at least, when the eyes turned between them, and when the wave went by.
 * Measured: 50 and 18. Two looks one after the other are 0.5 apart.
 */
const TURNED = 15
const PASSED = 6

interface Seen {
    mode: string
    timeS: number
    x: number
    speed: number
    contact: number
    side: number
    yaw: number
    /** Where the board is going, as the eyes would have to be turned to look there. */
    going: number
    falls: number
}

/** Let the game's clock run on by this much without drawing, then look. */
const run = (page: Page, ms: number): Promise<Seen> =>
    page.evaluate((forMs) => {
        const probe = globalThis.breaker
        if (probe === undefined) {
            throw new Error('the game is not there')
        }
        for (let left = forMs; left > 0; left -= 1000 / 60) {
            probe.game.frame(1 / 60, false)
        }
        const { rider, hands, mode, falls } = probe.game
        return {
            mode,
            timeS: rider.timeS,
            x: rider.x,
            speed: Math.hypot(rider.vx, rider.vy, rider.vz),
            contact: rider.contact,
            side: hands.side,
            yaw: hands.yaw,
            going: Math.atan2(rider.vz, Math.max(1, rider.vx)),
            falls,
        }
    }, ms)

/** Chromium without a window puts a locked mouse back after every move, which cancels it out: so a turn is sent. */
const turn = (page: Page, movementX: number): Promise<void> =>
    page.evaluate((x) => {
        dispatchEvent(new MouseEvent('mousemove', { movementX: x }))
    }, movementX)

/**
 * Brightest less darkest of what is on the canvas, 0 to 255. It has to be read in the same frame as the drawing, or it
 * is empty: right after the game was made to draw, or, on a page that runs by itself, after the game's own frame.
 */
const contrast = (page: Page, live = false): Promise<number> =>
    page.evaluate(async (runsByItself) => {
        if (runsByItself) {
            await new Promise((resolve) => {
                requestAnimationFrame(resolve)
            })
        } else {
            globalThis.breaker?.advance(1)
        }
        const small = document.createElement('canvas')
        const [wide, tall] = [24, 16]
        const eye = small.getContext('2d')
        const canvas = document.querySelector('canvas')
        if (eye === null || canvas === null) {
            throw new Error('no canvas')
        }
        eye.drawImage(canvas, 0, 0, wide, tall)
        const reds = eye.getImageData(0, 0, wide, tall).data.filter((_, i) => i % 4 === 0)
        return Math.max(...reds) - Math.min(...reds)
    }, live)

/**
 * What a person sees, the page and all, as small grays: the canvas can be drawn and still not be on the screen. Left
 * out is the lower part, where the clock and the speed change by themselves.
 */
async function look(page: Page): Promise<number[]> {
    await page.evaluate(() => {
        globalThis.breaker?.advance(1)
    })
    const png = (await page.screenshot()).toString('base64')
    return page.evaluate(async (data) => {
        const picture = new Image()
        picture.src = `data:image/png;base64,${data}`
        await picture.decode()
        const [wide, tall] = [24, 9]
        const small = document.createElement('canvas')
        small.width = wide
        small.height = tall
        const eye = small.getContext('2d')
        if (eye === null) {
            throw new Error('no canvas')
        }
        eye.drawImage(picture, 0, 0, picture.width, picture.height / 2, 0, 0, wide, tall)
        const { data: seen } = eye.getImageData(0, 0, wide, tall)
        return Array.from({ length: wide * tall }, (_, i) => (seen[i * 4] ?? 0) + (seen[i * 4 + 1] ?? 0)).map(
            (sum) => sum / 2,
        )
    }, png)
}

/** How far two looks are apart, 0 to 255, on average. */
const apart = (a: readonly number[], b: readonly number[]): number =>
    a.reduce((sum, gray, i) => sum + Math.abs(gray - (b[i] ?? 0)), 0) / a.length

/** The page's own script waits for the renderer, and the load event for the script: so do not wait for that here. */
const open = async (page: Page, query: string): Promise<void> => {
    await page.goto(new URL(query, address).href, { waitUntil: 'commit' })
    await ready(page)
}

/** Until the game is there, `breaker` is the page's own `<div id="breaker">`: a browser names elements by their id. */
const ready = (page: Page) =>
    page.waitForFunction(() => 'advance' in (globalThis.breaker ?? {}), null, { timeout: 60_000 })

const root = fileURLToPath(new URL('..', import.meta.url))
assert.ok(options.at !== undefined || existsSync(`${root}/dist/index.html`), 'no page in dist/: run npm run build')
const server = options.at === undefined ? await preview({ root, logLevel: 'error' }) : null
const address = options.at ?? server?.resolvedUrls?.local[0] ?? ''
const { shots } = options
if (shots !== undefined) {
    mkdirSync(shots, { recursive: true })
}
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const wrong: string[] = []

const listen = (page: Page): void => {
    page.on('pageerror', (error) => wrong.push(error.message))
    page.on('console', (message) => {
        // The driver's own remarks are about this tool reading the picture back.
        if (['error', 'warning'].includes(message.type()) && !message.text().includes('GL Driver Message')) {
            wrong.push(message.text())
        }
    })
    page.on('response', (response) => {
        if (response.status() >= 400) {
            wrong.push(`${response.status()} ${response.url()}`)
        }
    })
}
const shot = async (page: Page, name: string): Promise<void> => {
    if (shots !== undefined) {
        await page.screenshot({ path: `${shots}/${name}.png` })
    }
}

/** The page as a person opens it, running by itself until the game has looked at its own picture. */
async function byItself(): Promise<void> {
    // A smaller window and `?light=1`, fewer points in the sea: so that sixty frames are quick.
    const page = await browser.newPage({ viewport: { width: 240, height: 135 }, deviceScaleFactor: 1 })
    listen(page)
    await open(page, '?gl=1&light=1')
    await page.evaluate(async (frames) => {
        for (let i = 0; i < frames; i++) {
            // oxlint-disable-next-line no-await-in-loop -- frames come one after the other
            await new Promise((resolve) => {
                requestAnimationFrame(resolve)
            })
        }
    }, FRAMES)
    assert.equal(await page.locator('.no-picture').count(), 0, 'the page says that it cannot draw')
    assert.ok((await contrast(page, true)) > 30, 'the page that runs by itself is blank')
    await page.close()
}

/** On a computer: a click, D held, and the mouse turned to where the board goes. */
async function computer(): Promise<string> {
    // `?gl=1`: a machine with no graphics card loses a WebGPU device as soon as it shows a picture.
    const page = await browser.newPage({ viewport: DESK, deviceScaleFactor: 1 })
    listen(page)
    await open(page, '?gl=1&step=1')
    assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex')
    let seen = await run(page, 1000)
    assert.equal(seen.mode, 'wait')
    assert.ok((await contrast(page)) > 30, 'the start screen is blank')
    await shot(page, 'start')

    await page.mouse.move(DESK.width / 2, DESK.height / 2)
    await page.mouse.down()
    await page.mouse.up()
    await page.keyboard.down('KeyD')
    seen = await run(page, 1000)
    assert.equal(seen.mode, 'ride', 'a click starts the ride')
    assert.equal(seen.side, 1, 'D does not reach the board')

    assert.ok(await page.evaluate(() => document.pointerLockElement !== null), 'the click does not take the mouse')
    const { yaw } = seen
    await turn(page, 100)
    seen = await run(page, LOOK_MS)
    assert.ok(Math.abs(seen.yaw - yaw - 0.21) < 0.01, `the mouse does not turn the eyes: ${yaw} to ${seen.yaw}`)
    let top = 0
    while (seen.mode === 'ride' && seen.timeS < RIDE_S) {
        const want = Math.max(-0.7, Math.min(0.7, seen.going)) - seen.yaw
        // oxlint-disable-next-line no-await-in-loop -- one look after the other is what riding is
        await turn(page, Math.round(want / 0.0021))
        // oxlint-disable-next-line no-await-in-loop -- as above
        seen = await run(page, LOOK_MS)
        top = Math.max(top, seen.speed)
    }
    assert.equal(seen.mode, 'ride')
    assert.equal(seen.falls, 0, 'fell on the first wall')
    assert.ok(seen.x > 250 && top > 45, `not riding: ${seen.x} m along, ${top} m/s at best`)
    assert.ok((await contrast(page)) > 30, 'the ride is blank')
    const shown = Number(await page.locator('.br-speed b').textContent())
    assert.ok(Math.abs(shown - seen.speed * 3.6) < 6, `the page says ${shown} km/h`)
    await shot(page, 'ride')

    // The picture follows the eyes, and the wave goes by.
    const ahead = await look(page)
    await turn(page, -300)
    const aside = await look(page)
    assert.ok(apart(ahead, aside) > TURNED, `the picture does not turn with the eyes: ${apart(ahead, aside)}`)
    await turn(page, 300)
    await run(page, 700)
    const later = await look(page)
    assert.ok(apart(ahead, later) > PASSED, `the picture stands still: ${apart(ahead, later)}`)

    await page.keyboard.up('KeyD')
    await page.keyboard.down('KeyA')
    assert.equal((await run(page, LOOK_MS)).side, -1, 'A does not reach the board')
    await page.keyboard.up('KeyA')
    await page.keyboard.press('KeyR')
    const again = await run(page, LOOK_MS)
    assert.ok(again.mode === 'ride' && again.timeS < 1, 'R does not start over')
    assert.equal(again.side, 0, 'D is still held')
    await page.close()
    return `${Math.round(seen.x)} m in ${seen.timeS.toFixed(1)} s, ${Math.round(top * 3.6)} km/h at best`
}

/** What the page is told of the phone it runs on. */
interface Pretend {
    /** What an iPhone's person answers. */
    allowed: string
    angle: number
    reading: { alpha: number; beta: number; gamma: number }
}

const UPRIGHT: Hold = { pitch: 70 }
const ACROSS: Hold = { pitch: 50, screen: 90 }

/** The phone is held like this from now on: the page hears it sixty times a second, as from a sensor. */
const holdIt = (page: Page, hold: Hold, move: Move = {}): Promise<void> =>
    page.evaluate(
        ({ screen: angle, ...reading }) => {
            Object.assign(Reflect.get(globalThis, 'pretend'), { angle, reading })
            // One at once, so that nothing here depends on how busy the machine is.
            dispatchEvent(new DeviceOrientationEvent('deviceorientation', reading))
        },
        readingOf(hold, move),
    )

const leaned = (page: Page): Promise<{ lean: number; roll: number; rider: Parameters<typeof sees>[0] }> =>
    page.evaluate(() => {
        const { tilt, rider } = globalThis.breaker?.game ?? {}
        if (tilt === null || tilt === undefined || rider === undefined) {
            throw new Error('the phone does not steer')
        }
        return { lean: tilt.lean, roll: tilt.roll, rider: { ...rider } }
    })

/** On a phone: the wave rides itself, and goes on doing so after a no. After a yes it is ridden by tilting. */
async function phone(): Promise<string> {
    const context = await browser.newContext({
        viewport: { width: 390, height: 664 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
    })
    const page = await context.newPage()
    listen(page)
    // This machine has a mouse, which no emulation hides. So the page is told that there is none, as a phone tells it.
    // And it has no sensors: the page is told that too, and asks for them as on an iPhone.
    await page.addInitScript(() => {
        const asked = globalThis.matchMedia.bind(globalThis)
        globalThis.matchMedia = (query) => asked(query === '(any-pointer: fine)' ? 'not all' : query)
        const pretend: Pretend = { allowed: 'denied', angle: 0, reading: { alpha: 0, beta: 70, gamma: 0 } }
        Object.assign(globalThis, { pretend })
        Object.assign(DeviceOrientationEvent, { requestPermission: () => Promise.resolve(pretend.allowed) })
        Object.defineProperty(globalThis, 'orientation', { get: () => pretend.angle })
        setInterval(() => {
            dispatchEvent(new DeviceOrientationEvent('deviceorientation', pretend.reading))
        }, 16)
    })
    await open(page, '?gl=1&step=1')
    let seen = await run(page, 3000)
    assert.equal(seen.mode, 'phone', 'a phone gets the game and not its own page')
    assert.ok(seen.x > 100, 'the wave does not ride itself')
    const words = page.locator('.br-phone p')
    assert.match((await words.textContent()) ?? '', /mouse and a keyboard/u)
    assert.ok((await contrast(page)) > 30, 'the page for a phone is blank')
    await shot(page, 'phone')

    const play = page.getByRole('button', { name: 'Tilt to play' })
    await play.tap()
    await page.waitForFunction(() => document.querySelector('.br-phone p')?.textContent.includes('did not allow'))
    const { x } = seen
    seen = await run(page, 500)
    assert.ok(seen.mode === 'phone' && seen.x > x, 'after a no the wave does not go on riding itself')

    await page.evaluate(() => {
        Object.assign(Reflect.get(globalThis, 'pretend'), { allowed: 'granted' })
    })
    await play.tap()
    await page.waitForFunction(
        () => 'mode' in (globalThis.breaker?.game ?? {}) && globalThis.breaker?.game.mode === 'ride',
    )
    await holdIt(page, UPRIGHT)
    await run(page, 1500)
    let wrist = 0
    let top = 0
    while (seen.mode !== 'ride' || seen.timeS < RIDE_S) {
        // oxlint-disable-next-line no-await-in-loop -- one look after the other is what riding is
        const { rider } = await leaned(page)
        wrist += (sees(rider, STEADY) * FEELS.normal - wrist) * 0.4
        // oxlint-disable-next-line no-await-in-loop -- as above
        await holdIt(page, UPRIGHT, { wheel: wrist })
        // oxlint-disable-next-line no-await-in-loop -- as above
        seen = await run(page, LOOK_MS)
        assert.equal(seen.mode, 'ride')
        top = Math.max(top, seen.speed)
    }
    assert.equal(seen.falls, 0, 'fell on the first wall, by tilt')
    assert.ok(seen.x > 250 && top > 45, `not riding by tilt: ${seen.x} m along, ${top} m/s at best`)
    await holdIt(page, UPRIGHT, { wheel: 12 })
    await run(page, 250)
    const { lean, roll } = await leaned(page)
    assert.ok(lean > 0.5 && Math.abs(roll - 0.21) < 0.02, `12 degrees to the right are felt as ${lean}, ${roll}`)
    assert.ok((await contrast(page)) > 30, 'the ride by tilt is blank')
    await shot(page, 'tilt')

    await page.touchscreen.tap(195, 200)
    await run(page, 250)
    assert.equal((await leaned(page)).lean, 0, 'a tap does not set the middle')

    // The phone goes over on its side: the ride waits, and goes on from the new way of holding it.
    await holdIt(page, ACROSS)
    assert.equal((await run(page, LOOK_MS)).mode, 'pause', 'the ride goes on while the screen turns')
    await page.getByRole('button', { name: 'Calm' }).tap()
    await page.getByRole('button', { name: 'Go on' }).tap()
    seen = await run(page, 600)
    assert.equal(seen.mode, 'ride')
    assert.equal((await leaned(page)).lean, 0, 'the middle is not where the phone is now')
    assert.equal(await page.evaluate(() => localStorage.getItem('breaker-tilt')), '{"on":true,"feel":"calm"}')

    await page.getByRole('button', { name: 'Pause' }).tap()
    await page.getByRole('button', { name: 'Stop tilting' }).tap()
    assert.equal((await run(page, LOOK_MS)).mode, 'phone', 'the wave does not ride itself again')
    assert.ok(await play.isVisible())
    await context.close()
    return `${Math.round(top * 3.6)} km/h at best by tilt`
}

try {
    if (options.at !== undefined) {
        const { headers } = await fetch(address)
        assert.match(headers.get('x-robots-tag') ?? '', /\bnoindex\b/u, 'the server does not say noindex')
        const policy = headers.get('permissions-policy') ?? ''
        assert.doesNotMatch(policy, /(accelerometer|gyroscope|screen-wake-lock)=\(\)/u, 'a header blocks the sensors')
    }
    // One page after the other: all share one renderer, in software, and a page that draws all the time slows the
    // pictures of another. With two at a time a picture once took more than 30 seconds in CI, probably for that reason.
    // Should it happen again, the reason is another one: look for it before raising the limit.
    const rode = await computer()
    const tilted = await phone()
    await byItself()
    assert.deepEqual(wrong, [])
    console.log(`Rode at ${address}: ${rode}, and ${tilted}. ${Math.round(performance.now() / 1000)} s.`)
} catch (error) {
    // Said before the browser closes, which can take a while when it is still busy drawing.
    console.error(error, ['\nWhat the page said before it failed:', ...wrong].join('\n  '))
    process.exitCode = 1
} finally {
    await browser.close()
    await server?.close()
}
