/**
 * What a frame costs the page itself, on an emulated phone with its processor slowed down four times:
 * `node tools/frames.ts [watching|surfing|finish]`. The screen is drawn by software here, so this leaves the drawing
 * out and says nothing about a real phone's frame rate. It is for one question: did a change make frames dearer? Take
 * it before and after, on the same machine, with nothing else running.
 */
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
import { createServer } from 'vite'

import { finishAs } from './pilot.ts'

const only = process.argv[2] ?? ''
const FRAMES = 240
const ROUNDS = 5
const root = fileURLToPath(new URL('..', import.meta.url))
const server = await createServer({ root, logLevel: 'error', server: { port: 5194 } })
await server.listen()
const [address = ''] = server.resolvedUrls?.local ?? []
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })

const measure = async (scene: string): Promise<void> => {
    const page = await browser.newPage({ viewport: { width: 393, height: 689 }, isMobile: true, hasTouch: true })
    const cdp = await page.context().newCDPSession(page)
    // Every frame is a sixtieth of a second to the game, however long this machine takes to draw it.
    await page.addInitScript(() => {
        let now = 0
        const real = requestAnimationFrame.bind(globalThis)
        performance.now = () => now
        globalThis.requestAnimationFrame = (callback) =>
            real(() => {
                // To the finish there is nothing to measure: nine times as fast.
                now += Reflect.get(globalThis, 'hurries') === true ? 110 : 1000 / 60
                callback(now)
            })
    })
    if (scene === 'finish') {
        await finishAs(page)
    }
    await page.goto(`${address}?gl=1`)
    await page.waitForSelector('html[data-ready="1"]')
    // A new player's line starts the bot's run, and Play their own.
    await page.tap(scene === 'watching' ? '.line' : '#home .play')
    if (scene === 'finish') {
        await page.evaluate(() => void Object.assign(globalThis, { hurries: true }))
        await page.waitForSelector('#finish:not([hidden])', { timeout: 60_000 })
        await page.evaluate(() => void Object.assign(globalThis, { hurries: false }))
    } else {
        await page.waitForFunction(() => Number(document.querySelector('.clock')?.textContent) > 1)
    }
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    await cdp.send('Performance.enable')
    const read = async (): Promise<Record<string, number>> => {
        const { metrics } = await cdp.send('Performance.getMetrics')
        return Object.fromEntries(metrics.map(({ name, value }) => [name, value]))
    }
    const rounds: number[][] = []
    for (let i = 0; i < ROUNDS; i += 1) {
        const before = await read()
        await page.evaluate(async (frames) => {
            for (let left = frames; left > 0; left -= 1) {
                await new Promise((done) => requestAnimationFrame(done))
            }
        }, FRAMES / ROUNDS)
        const after = await read()
        rounds.push(
            ['ScriptDuration', 'RecalcStyleDuration', 'LayoutDuration'].map(
                (name) => (((after[name] ?? 0) - (before[name] ?? 0)) * 1000) / (FRAMES / ROUNDS),
            ),
        )
    }
    const middle = (at: number): string => {
        const all = rounds.map((round) => round[at] ?? 0).toSorted((a, b) => a - b)
        return (all[Math.floor(ROUNDS / 2)] ?? 0).toFixed(2)
    }
    process.stdout.write(`${scene}: script ${middle(0)} ms a frame, style ${middle(1)} ms, layout ${middle(2)} ms\n`)
    await page.close()
}
for (const scene of ['watching', 'surfing', 'finish'].filter((name) => name.includes(only))) {
    await measure(scene)
}
await browser.close()
await server.close()
