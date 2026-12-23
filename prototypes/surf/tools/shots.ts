/** Take the pictures: the bot plays to a moment and holds still. `node tools/shots.ts [name]`, dev server or not. */
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
import { createServer } from 'vite'

const SHOTS: [string, string][] = [
    ['first-ramp', 'course=first-light&preset=easy&bot=expert&at=5.2'],
    ['the-bend', 'course=first-light&preset=source&bot=expert&at=12&pitch=-0.12'],
    ['long-water', 'course=long-water&preset=source&bot=expert&seed=5&at=17&pitch=-0.14'],
    ['gap', 'course=long-water&preset=cs16&bot=expert&seed=2&at=26&pitch=-0.2'],
    ['open-hills', 'course=open-hills&preset=ski&bot=expert&seed=2&at=11&pitch=-0.18'],
    ['menu', 'course=long-water&preset=cs16'],
]
const root = fileURLToPath(new URL('..', import.meta.url))
const only = process.argv[2]
const server = await createServer({ root, logLevel: 'error', server: { port: 5199 } })
await server.listen()
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
mkdirSync(`${root}/shots`, { recursive: true })
let bad = 0

const take = async ([name, query]: [string, string]): Promise<void> => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 })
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
    await page.goto(`http://localhost:5199/?gl=1&${query}`)
    await page.waitForSelector('html[data-ready="1"]', { timeout: 60_000 })
    if (name === 'menu') {
        await page.click('summary')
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
