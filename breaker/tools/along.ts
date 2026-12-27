/**
 * Pictures of the whole course from the rider's eyes. A bot rides it here, and the built page is put where the bot was,
 * so the same distances give the same views before and after a change to the wave.
 *
 *   npm run build && npm run along -- <folder>              a picture every 130 m
 *   npm run along -- <folder> --step 50 --from 900 --to 1400
 *   npm run along -- <folder> --back                        looks back at the break instead
 *
 * It draws in software: a picture takes a few seconds.
 */
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

import { chromium } from 'playwright'
import { preview } from 'vite'

import type { Rider } from '../src/core/rider.ts'
import { FINISH_M } from '../src/core/wave.ts'
import { MINDS, ride } from './bot.ts'

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
        step: { type: 'string', default: '130' },
        from: { type: 'string', default: '100' },
        to: { type: 'string', default: String(FINISH_M - 20) },
        back: { type: 'boolean', default: false },
    },
})
const folder = positionals[0] ?? 'shots'
mkdirSync(folder, { recursive: true })

/** The ride, one state for every frame of the page: two steps. */
const seen: { rider: Rider; yaw: number }[] = []
const keeps = MINDS['keeps to the middle']
if (keeps === undefined) {
    throw new Error('no bot')
}
let yaw = 0
ride(
    (rider, hands, i) => {
        keeps(rider, hands, i)
        ;({ yaw } = hands)
    },
    (rider, i) => {
        if (i % 2 === 0) {
            seen.push({ rider: { ...rider }, yaw })
        }
    },
)

/** Frames before a picture, so that the eyes and the spray have settled. */
const LEAD = 60
const server = await preview({ root: fileURLToPath(new URL('..', import.meta.url)), logLevel: 'error' })
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 })
    await page.goto(new URL('?gl=1&step=1', server.resolvedUrls?.local[0]).href, { waitUntil: 'commit' })
    await page.waitForFunction(() => 'advance' in (globalThis.breaker ?? {}), null, { timeout: 60_000 })
    await page.evaluate(() => {
        globalThis.breaker?.game.setMode('ride')
    })
    for (let x = Number(values.from); x <= Number(values.to); x += Number(values.step)) {
        const at = seen.findIndex(({ rider }) => rider.x >= x)
        // oxlint-disable-next-line no-await-in-loop -- one page, one picture after the other
        await page.evaluate(
            ({ frames, back }) => {
                const probe = globalThis.breaker
                for (const [i, { rider, yaw: eyes }] of frames.entries()) {
                    if (probe !== undefined) {
                        Object.assign(probe.game.rider, rider)
                        Object.assign(probe.game, { pitch: back ? 0.05 : -0.05, swingS: 9 })
                        // The eyes of a person wander less than those of the bot.
                        probe.game.hands.yaw = back ? eyes - 2.7 : eyes
                        probe.game.frame(1 / 60, i === frames.length - 1)
                    }
                }
            },
            { frames: seen.slice(Math.max(0, at - LEAD), at + 1), back: values.back },
        )
        // oxlint-disable-next-line no-await-in-loop -- as above
        await page.screenshot({ path: `${folder}/${String(x).padStart(4, '0')}.png` })
    }
    console.log(`Pictures in ${folder}`)
} finally {
    await browser.close()
    await server.close()
}
