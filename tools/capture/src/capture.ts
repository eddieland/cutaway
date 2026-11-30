/**
 * Capture harness. Starts the dev server, opens each shot in headless Chromium, saves a
 * screenshot and the HUD counters, and checks the counters against tools/capture/src/shots.ts.
 *
 *   npm run capture             all shots, into .lab/captures/
 *   npm run capture -- --thumbs also refresh the gallery thumbnails in apps/lab/public/thumbs/
 *   npm run capture -- --webgpu use the WebGPU backend instead of WebGL 2 (needs a real GPU)
 *
 * Spike S2: headless Chromium offers a WebGPU adapter, but on a machine with no GPU the
 * device is lost as soon as a canvas presents. So captures default to three's WebGL 2
 * backend, which is the `basic` tier every current exhibit targets.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
import type { Page } from 'playwright'
import { createServer } from 'vite'

import { SHOTS } from './shots.ts'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const outDir = `${root}.lab/captures/`
const thumbDir = `${root}apps/lab/public/thumbs/`
const wantThumbs = process.argv.includes('--thumbs')
const backend = process.argv.includes('--webgpu') ? '' : '&gl=1'

const server = await createServer({
    root: `${root}apps/lab`,
    configFile: `${root}apps/lab/vite.config.ts`,
    server: { port: 5199, strictPort: true, host: '127.0.0.1' },
    logLevel: 'warn',
})
await server.listen()
const origin = 'http://127.0.0.1:5199/'

const browser = await chromium.launch({ args: ['--enable-unsafe-webgpu'] })
const failures: string[] = []
await mkdir(outDir, { recursive: true })
if (wantThumbs) {
    await mkdir(thumbDir, { recursive: true })
}

async function newPage(warnings: string[]): Promise<Page> {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
    page.on('console', (message) => {
        if (message.type() === 'warning' || message.type() === 'error') {
            warnings.push(message.text())
        }
    })
    page.on('pageerror', (error) => warnings.push(String(error)))
    return page
}

// Shots run one at a time on purpose: a software renderer shares one CPU budget.
for (const check of SHOTS) {
    const name = `${check.exhibit}-${check.shot}${check.query === undefined ? '' : '-url'}`
    const warnings: string[] = []
    // oxlint-disable-next-line no-await-in-loop -- sequential by design, see above
    const page = await newPage(warnings)
    const extra = check.query === undefined ? '' : `&${check.query}`
    try {
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        await page.goto(`${origin}?x=${check.exhibit}&shot=${check.shot}${backend}${extra}`)
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        const handle = await page.waitForFunction(
            () => (globalThis.cutawayProbe?.ready === true ? globalThis.cutawayProbe : null),
            null,
            { timeout: 180_000 },
        )
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        const probe = await handle.jsonValue()
        if (probe === null) {
            throw new Error('no probe')
        }
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        await page.screenshot({ path: `${outDir}${name}.png` })
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        await writeFile(`${outDir}${name}.json`, `${JSON.stringify(probe, null, 2)}\n`)
        if (wantThumbs && check.thumb === true) {
            // The scene alone: a thumbnail should not show the interface.
            // oxlint-disable-next-line no-await-in-loop -- sequential by design
            await page.addStyleTag({ content: '.cw-ui, .cw-overlays { display: none !important; }' })
            // oxlint-disable-next-line no-await-in-loop -- sequential by design
            await page
                .locator('canvas.cw-canvas')
                .screenshot({ path: `${thumbDir}${check.exhibit}.jpg`, type: 'jpeg', quality: 72 })
        }
        const problems: string[] = []
        for (const [key, [min, max]] of Object.entries(check.expect)) {
            const value = probe.counters[key]
            if (value === undefined || value < min || value > max) {
                problems.push(`${key} = ${value}, expected ${min}..${max}`)
            }
        }
        const errors = warnings.filter((text) => !text.includes('GL Driver Message'))
        for (const text of errors) {
            problems.push(`console: ${text.slice(0, 200)}`)
        }
        console.log(`${problems.length === 0 ? 'ok  ' : 'FAIL'} ${name} (${probe.backend})`)
        for (const problem of problems) {
            failures.push(`${name}: ${problem}`)
        }
    } catch (error) {
        failures.push(`${name}: ${String(error).slice(0, 300)}`)
        console.log(`FAIL ${name}`)
    }
    // oxlint-disable-next-line no-await-in-loop -- sequential by design
    await page.close()
}

// Lifecycle: open an exhibit from the gallery, go back, and listen for the leak warning.
for (const exhibit of new Set(SHOTS.map((check) => check.exhibit))) {
    const warnings: string[] = []
    // oxlint-disable-next-line no-await-in-loop -- sequential by design
    const page = await newPage(warnings)
    try {
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        await page.goto(`${origin}?x=${exhibit}${backend}`)
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        await page.locator('.cw-topbar .cw-icon-button').click({ timeout: 120_000 })
        // oxlint-disable-next-line no-await-in-loop -- sequential by design
        await page.locator('.cw-hero-stat:not([hidden])').waitFor({ timeout: 120_000 })
        const leaks = warnings.filter((text) => text.includes('left GPU resources'))
        console.log(`${leaks.length === 0 ? 'ok  ' : 'FAIL'} ${exhibit} dispose leaves nothing behind`)
        failures.push(...leaks)
    } catch (error) {
        failures.push(`${exhibit} lifecycle: ${String(error).slice(0, 300)}`)
        console.log(`FAIL ${exhibit} lifecycle`)
    }
    // oxlint-disable-next-line no-await-in-loop -- sequential by design
    await page.close()
}

await browser.close()
await server.close()
if (failures.length > 0) {
    console.error(`\n${failures.length} problem(s):\n${failures.join('\n')}`)
    process.exit(1)
}
console.log(`\nAll captures passed. Screenshots and counters are in .lab/captures/`)
