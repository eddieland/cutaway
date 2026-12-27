/**
 * Film the bot, frame by frame, however slowly this machine draws:
 * `node tools/film.ts <folder> "course=first-light&sparks=guide&bot=beginner&seed=2" [--from 2] [--to 14] [--fps 30]
 * [--size 667x331] [--quiet] [--desk] [--watch Alien]`. It writes numbered pictures. The page runs on a clock that this
 * script moves. With --watch it is somebody from the board, after a year of practice. With `--play beginner --seed 17`
 * it is what a player sees: the bot surfs in their place, falls included.
 */
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
import { createServer } from 'vite'

import { finishAs } from './pilot.ts'

const [folder = 'film', query = ''] = process.argv.slice(2)
const argument = (name: string, fallback: string): string => {
    const at = process.argv.indexOf(`--${name}`)
    return at === -1 ? fallback : (process.argv[at + 1] ?? fallback)
}
const from = Number(argument('from', '0'))
const to = Number(argument('to', '12'))
const fps = Number(argument('fps', '30'))
const [width = 667, height = 331] = argument('size', '667x331').split('x').map(Number)

const root = fileURLToPath(new URL('..', import.meta.url))
const server = await createServer({ root, logLevel: 'error', server: { port: Number(process.env['PORT'] ?? 5190) } })
await server.listen()
const [address = ''] = server.resolvedUrls?.local ?? []
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: Number(argument('scale', '1.5')),
    // A phone, unless asked otherwise: that is where it has to be readable.
    hasTouch: !process.argv.includes('--desk'),
    isMobile: !process.argv.includes('--desk'),
})
page.on('pageerror', (error) => {
    process.exitCode = 1
    process.stdout.write(`${error.message}\n`)
})
await page.addInitScript(() => {
    let now = 0
    let waiting: FrameRequestCallback[] = []
    performance.now = () => now
    globalThis.requestAnimationFrame = (callback) => waiting.push(callback)
    Object.assign(globalThis, {
        advance: (ms: number) => {
            now += ms
            const due = waiting
            waiting = []
            for (const callback of due) {
                callback(now)
            }
        },
    })
})
const advance = (ms: number): Promise<void> => page.evaluate(`advance(${ms})`)
await page.addInitScript(() => {
    const world = { seed: 7, since: Math.floor(Date.now() / 86_400_000) - 365, runs: {} }
    localStorage.setItem('airstrafe/world/1', JSON.stringify(world))
    localStorage.setItem('airstrafe/met/1', '1')
})
const plays = argument('play', '')
if (plays === 'beginner' || plays === 'regular' || plays === 'expert') {
    await finishAs(page, plays, Number(argument('seed', '1')))
}
await page.goto(`${address}?gl=1&${query}`)
await page.waitForSelector('#home:not([hidden])')
await advance(16)
const press = async (text: string): Promise<void> => {
    const button = page.getByRole('button', { name: text }).first()
    await (process.argv.includes('--desk') ? button.click() : button.tap())
}
const watched = argument('watch', '')
if (plays === '') {
    await page.locator(query.includes('sparks=') ? '.line' : '.watch-door').click()
    // Their best is there once all the practice is done.
    await page.waitForSelector('.board[data-busy="false"], .lights-best', { timeout: 120_000 })
    if (watched !== '') {
        await press(`Watch ${watched}`)
    } else {
        await press('Watch the bot')
    }
} else {
    await press('Play')
}
await page.waitForSelector('#home', { state: 'hidden' })
if (process.argv.includes('--quiet')) {
    // For someone who is to say what the picture alone tells them.
    await page.addStyleTag({ content: '.hint, .split { visibility: hidden }' })
}
mkdirSync(folder, { recursive: true })
const step = 1000 / fps
for (let i = 0; i < to * fps; i += 1) {
    // oxlint-disable-next-line no-await-in-loop -- one frame after the other is the point
    await advance(step)
    if (i >= from * fps) {
        const name = String(i - Math.round(from * fps)).padStart(4, '0')
        // oxlint-disable-next-line no-await-in-loop -- as above
        await page.screenshot({ path: `${folder}/${name}.jpg`, type: 'jpeg', quality: 88, animations: 'allow' })
    }
}
await browser.close()
await server.close()
