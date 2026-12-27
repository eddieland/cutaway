/** Take the pictures: the bot plays to a moment and holds still. `node tools/shots.ts [name]`, dev server or not. */
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
import { createServer } from 'vite'

import { finishAs, hurry } from './pilot.ts'

const SHOTS: [string, string][] = [
    ['first-ramp', 'course=first-light&preset=easy&bot=expert&at=5.2'],
    ['the-bend', 'course=first-light&preset=source&bot=expert&at=12&pitch=-0.12'],
    ['long-water', 'course=long-water&preset=source&bot=expert&seed=5&at=17&pitch=-0.14'],
    ['gap', 'course=long-water&preset=cs16&bot=expert&seed=2&at=26&pitch=-0.2'],
    ['open-hills', 'course=open-hills&preset=ski&bot=expert&seed=2&at=11&pitch=-0.18'],
    ['home', ''],
    ['watching', ''],
    ['finish', ''],
    ['board', 'course=first-light&preset=easy'],
]
const root = fileURLToPath(new URL('..', import.meta.url))
const only = process.argv[2]
const server = await createServer({ root, logLevel: 'error', server: { port: 5199 } })
await server.listen()
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
mkdirSync(`${root}/shots`, { recursive: true })
let bad = 0

const take = async ([name, query]: [string, string]): Promise<void> => {
    const height = 720
    // The first screen as a phone shows it, under the browser's own bars.
    const phone = ['home', 'watching', 'finish'].includes(name)
    const viewport = phone ? { width: 393, height: 689 } : { width: 1280, height }
    const page = await browser.newPage({ viewport, deviceScaleFactor: 2, isMobile: phone, hasTouch: phone })
    page.on('console', (message) => {
        // Reading a software-drawn page back stalls the driver, and it says so.
        const stall = message.text().includes('GPU stall due to ReadPixels')
        if (!stall && (message.type() === 'error' || message.type() === 'warning')) {
            bad += 1
            process.stdout.write(`${name}: ${message.text()}\n`)
        }
    })
    page.on('pageerror', (error) => {
        bad += 1
        process.stdout.write(`${name}: ${error.message}\n`)
    })
    if (name === 'board') {
        // A month in, with a seed of its own, so that the picture is the same each time.
        await page.addInitScript(() => {
            const world = { seed: 7, since: Math.floor(Date.now() / 86_400_000) - 30, runs: { 'first-light': 40 } }
            localStorage.setItem('airstrafe/world/1', JSON.stringify(world))
        })
    }
    if (name === 'finish') {
        await finishAs(page, 'regular')
        await hurry(page)
    }
    await page.goto(`http://localhost:5199/?gl=1&${query}`)
    await page.waitForSelector('html[data-ready="1"]', { timeout: 60_000 })
    // The dark over the first picture goes away in a quarter of a second.
    await page.waitForTimeout(400)
    if (name === 'watching') {
        await page.tap('.watch-door')
        await page.tap('[aria-label="Watch the bot"]')
        await page.waitForFunction(() => Number(document.querySelector('.clock')?.textContent) > 1.6)
    }
    if (name === 'finish') {
        await page.evaluate(() => void Object.assign(globalThis, { hurries: true }))
        await page.tap('#home .play')
        await page.waitForSelector('#finish:not([hidden])', { timeout: 60_000 })
        await page.evaluate(() => void Object.assign(globalThis, { hurries: false }))
        // It glides to rest, and the words arrive.
        await page.waitForTimeout(1600)
    }
    if (name === 'board') {
        await page.click('.watch-door')
        await page.waitForSelector('.board[data-busy="false"]', { timeout: 60_000 })
    }
    await page.screenshot({ path: `${root}/shots/${name}.jpg`, type: 'jpeg', quality: 86 })
    await page.close()
    process.stdout.write(`${name} taken\n`)
}

for (const shot of SHOTS.filter(([name]) => only === undefined || name === only)) {
    // oxlint-disable-next-line no-await-in-loop -- one software renderer, one page at a time
    await take(shot)
}
await browser.close()
await server.close()
process.exitCode = bad === 0 ? 0 : 1
