/**
 * The device pass, checked headless. A phone is the only thing that can give its numbers meaning; this proves
 * the page runs from the tap to the summary, and runs the GPU probes on whatever adapter the machine has.
 *
 *   npm run pass-check               both runs below
 *   npm run pass-check -- --only frustum  the second run on fewer exhibits
 *
 * 1. `?pass=probes` on the WebGPU backend. Headless Chromium has a software WebGPU adapter that works until
 *    a canvas presents (D13), and the probes never present, so both spikes' logic runs here.
 * 2. `?pass` on the WebGL 2 backend with seconds cut to fractions: every exhibit must mount in its shot's
 *    state, report frames and counters, and unmount; then a short soak; then the summary and its Markdown.
 *    A `full` exhibit cannot run there and is reported skipped, which is what a `basic` phone would see.
 * 3. `?pass&needs=full` on WebGPU drawn off screen (D52): the `full` exhibits, measured the same way, so
 *    the pass a phone runs is known to reach them.
 * 4. `?pass&pending=1` on WebGL 2, as a phone with a thumb: the guided steps are driven by taps (a tap in the
 *    canvas, Done, then an answer to each question), and the run must measure exactly the exhibits whose notes
 *    have no device-pass row.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
import type { Page } from 'playwright'
import { createServer } from 'vite'

import type { PassReport } from '@cutaway/core'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const outDir = `${root}.lab/captures/`
const onlyAt = process.argv.indexOf('--only')
const only = onlyAt === -1 ? '' : (process.argv[onlyAt + 1] ?? '')
/** `--pending` runs the fourth run alone. */
const pendingAlone = process.argv.includes('--pending')

const server = await createServer({
    root: `${root}apps/lab`,
    configFile: `${root}apps/lab/vite.config.ts`,
    server: { port: 5198, strictPort: true, host: '127.0.0.1' },
    logLevel: 'warn',
})
await server.listen()
const origin = 'http://127.0.0.1:5198/'
const browser = await chromium.launch({ args: ['--enable-unsafe-webgpu'] })
await mkdir(outDir, { recursive: true })
const failures: string[] = []

async function run(
    name: string,
    query: string,
    phone: boolean,
    drive?: (page: Page) => Promise<void>,
): Promise<PassReport | null> {
    const warnings: string[] = []
    const page = await browser.newPage(
        phone
            ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
            : { viewport: { width: 960, height: 540 } },
    )
    page.on('console', (message) => {
        if (message.type() === 'warning' || message.type() === 'error') {
            warnings.push(message.text())
        }
    })
    page.on('pageerror', (error) => warnings.push(String(error)))
    try {
        await page.goto(`${origin}?${query}`)
        await drive?.(page)
        const handle = await page.waitForFunction(
            () => (globalThis.cutawayPass?.done === true ? globalThis.cutawayPass : null),
            null,
            { timeout: 900_000 },
        )
        const result = await handle.jsonValue()
        if (result === null) {
            throw new Error('no result')
        }
        await page.screenshot({ path: `${outDir}pass-${name}.png`, fullPage: true })
        await writeFile(`${outDir}pass-${name}.md`, result.markdown)
        for (const text of warnings.filter((line) => !line.includes('GL Driver Message'))) {
            failures.push(`${name}: console: ${text.slice(0, 200)}`)
        }
        return result.report
    } catch (error) {
        failures.push(`${name}: ${String(error).slice(0, 300)}`)
        return null
    } finally {
        await page.close()
    }
}

const probes = pendingAlone ? null : await run('probes', 'pass=probes&auto=1&device=headless', false)
for (const probe of probes?.probes ?? []) {
    console.log(
        `${probe.status === 'pass' ? 'ok  ' : 'FAIL'} probe ${probe.id} (${probes?.facts.backend}): ${probe.detail}`,
    )
    if (probe.status !== 'pass') {
        failures.push(`probe ${probe.id}: ${probe.status}: ${probe.detail}`)
    }
}

const full = pendingAlone
    ? null
    : await run('full', `pass&auto=1&gl=1&warm=0.3&measure=1&soak=4&only=${only}&device=headless`, true)
/**
 * A thumb for the guided steps, if any spike is still pending: tap the ground, say Done, and answer yes to the first
 * question and no to the rest.
 */
async function thumb(page: Page): Promise<void> {
    const card = page.locator('.cw-pass-ask:not([hidden])')
    for (let answered = 0; ; answered++) {
        // With no spike left pending there is no card at all: the pass starts by itself and runs to its end.
        // oxlint-disable-next-line no-await-in-loop -- one card after another, as a person meets them
        const next = await page.waitForFunction(
            () => {
                if (document.querySelector('.cw-pass-ask:not([hidden])') !== null) {
                    return 'card'
                }
                return globalThis.cutawayPass?.done === true ? 'done' : null
            },
            null,
            { timeout: 900_000 },
        )
        // oxlint-disable-next-line no-await-in-loop -- as above
        if ((await next.jsonValue()) === 'done') {
            return
        }
        const choices = card.locator('button')
        // oxlint-disable-next-line no-await-in-loop -- as above
        const labels = await choices.allTextContents()
        if (labels.includes('Go')) {
            // oxlint-disable-next-line no-await-in-loop -- as above
            await choices.first().tap()
            return
        }
        if (labels.includes('Done')) {
            // Low in the picture, where the ground is, and clear of the stick in the corner.
            // oxlint-disable-next-line no-await-in-loop -- as above
            await page.touchscreen.tap(195, 520)
            // oxlint-disable-next-line no-await-in-loop -- as above
            await page.waitForTimeout(400)
        }
        // oxlint-disable-next-line no-await-in-loop -- as above
        await (answered % 2 === 0 ? choices.first() : choices.last()).tap()
        // oxlint-disable-next-line no-await-in-loop -- the card is hidden and shown again for the next question
        await page.waitForTimeout(100)
    }
}

// Before the third run: a software GPU is still working through that run's frames long after it ends.
const pending =
    only === ''
        ? await run(
              'pending',
              'pass&auto=1&gl=1&pending=1&warm=0.3&measure=1&soak=2&needs=basic&device=headless',
              true,
              thumb,
          )
        : null
const gpu = pendingAlone
    ? null
    : await run(
          'gpu',
          `pass&auto=1&offscreen=1&warm=0.3&measure=1&soak=0&needs=full&only=${only}&device=headless`,
          true,
      )
// The Rays track's probes need no compute, so the WebGL 2 run has them too, with SR2 again warm and after the soak.
for (const probe of full?.probes.filter((item) => item.id.startsWith('sr')) ?? []) {
    console.log(`${probe.status === 'pass' ? 'ok  ' : 'FAIL'} probe ${probe.id} (webgl2 run): ${probe.detail}`)
    if (probe.status !== 'pass') {
        failures.push(`probe ${probe.id}: ${probe.status}: ${probe.detail}`)
    }
}
if (full !== null && only === '' && !full.probes.some((item) => item.id === 'sr2-soak')) {
    failures.push('probe sr2-soak: the million rays were not timed again after the soak')
}
const skippedHere = new Set<string>()
for (const exhibit of full?.exhibits ?? []) {
    if (exhibit.status === 'skipped') {
        // A `full` exhibit on WebGL 2: measured by the third run instead.
        skippedHere.add(exhibit.id)
        console.log(`skip ${exhibit.id} on WebGL 2: ${exhibit.detail}`)
        continue
    }
    const ok = exhibit.status === 'ok' && exhibit.frame.frames > 0 && exhibit.detail === ''
    console.log(
        `${ok ? 'ok  ' : 'FAIL'} ${exhibit.id} shot "${exhibit.shot}": ${exhibit.frame.frames} frames, ` +
            `${Object.keys(exhibit.counters).length} counters ${exhibit.detail}`,
    )
    if (!ok) {
        failures.push(`${exhibit.id}: ${exhibit.status} ${exhibit.detail}, ${exhibit.frame.frames} frames`)
    }
}
for (const exhibit of gpu?.exhibits ?? []) {
    skippedHere.delete(exhibit.id)
    const ok = exhibit.status === 'ok' && exhibit.frame.frames > 0 && exhibit.detail === ''
    console.log(
        `${ok ? 'ok  ' : 'FAIL'} ${exhibit.id} shot "${exhibit.shot}" on WebGPU off screen: ` +
            `${exhibit.frame.frames} frames, ${Object.keys(exhibit.counters).length} counters ${exhibit.detail}`,
    )
    if (!ok) {
        failures.push(`${exhibit.id} (WebGPU): ${exhibit.status} ${exhibit.detail}, ${exhibit.frame.frames} frames`)
    }
}
for (const id of skippedHere) {
    failures.push(`${id}: skipped on WebGL 2 and not measured on WebGPU`)
}
if (full !== null) {
    const soakOk = full.soak?.status === 'ok' && full.soak.end.frames > 0
    console.log(`${soakOk ? 'ok  ' : 'FAIL'} soak of ${full.soak?.id ?? 'nothing'}: ${full.soak?.detail ?? ''}`)
    if (!soakOk) {
        failures.push(`soak: ${full.soak?.detail ?? 'did not run'}`)
    }
    if (full.exhibits.length === 0) {
        failures.push('no exhibit was measured')
    }
}

for (const step of pending?.guided ?? []) {
    const answered = step.answers.every((item) => item.answer === 'yes' || item.answer === 'no')
    const ok = answered && step.answers.length > 0 && step.readyMs >= 0
    console.log(
        `${ok ? 'ok  ' : 'FAIL'} guided ${step.spike} in ${step.state}: ` +
            `${step.answers.map((item) => item.answer).join(', ')}; counters ${JSON.stringify(step.counters)}`,
    )
    if (!ok) {
        failures.push(`guided ${step.spike}: ${JSON.stringify(step.answers)}`)
    }
}
if (pending !== null) {
    const dug = pending.guided?.find((step) => step.spike === 'SW3')?.counters['digs'] ?? -1
    if (pending.guided?.some((step) => step.spike === 'SW3') === true && dug < 1) {
        failures.push(`guided SW3: the tap in the canvas dug nothing (digs ${dug})`)
    }
    console.log(`ok   pending run measured: ${pending.exhibits.map((exhibit) => exhibit.id).join(', ')}`)
    for (const exhibit of pending.exhibits) {
        if (exhibit.status === 'error') {
            failures.push(`pending ${exhibit.id}: ${exhibit.detail}`)
        }
    }
    if (pending.exhibits.length === 0) {
        failures.push('pending: nothing was measured')
    }
}

await browser.close()
await server.close()
if (failures.length > 0) {
    console.error(`\n${failures.length} problem(s):\n${failures.join('\n')}`)
    process.exit(1)
}
console.log('\nThe device pass runs end to end. Summary and Markdown are in .lab/captures/pass-*')
