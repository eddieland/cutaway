/**
 * Plays the ranch in a headless browser: presses the page's own buttons, steps the clock by hand, takes pictures,
 * and writes down what the page said. An agent plays with it, because an agent cannot see the canvas (ADR 0005).
 *
 *     pnpm play:ranch --word thunder --months 6 --out thunder [--size phone|desktop] [--style work|play|mixed]
 *
 * It writes `.shots/<out>/NN-<what>.png` and `.shots/<out>/log.txt`.
 */
/* oxlint-disable no-await-in-loop -- it plays in order, on one page */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

import { createServer } from 'vite'

interface Page {
    on: ((event: 'console', heard: (message: { type: () => string; text: () => string }) => void) => void) &
        ((event: 'pageerror', heard: (error: Error) => void) => void)
    goto: (url: string) => Promise<unknown>
    waitForFunction: (code: string, argument: undefined, options: { timeout: number }) => Promise<unknown>
    evaluate: (code: string) => Promise<unknown>
    screenshot: (options: { path: string }) => Promise<unknown>
}
interface Browser {
    newPage: (options: object) => Promise<Page>
    close: () => Promise<void>
}
interface Playwright {
    chromium: { launch: (options: object) => Promise<Browser> }
}
const { chromium } = createRequire(import.meta.url)(process.env['PLAYWRIGHT_PATH'] ?? 'playwright') as Playwright

const { values } = parseArgs({
    options: {
        word: { type: 'string', default: 'marmalade' },
        months: { type: 'string', default: '3' },
        out: { type: 'string', default: 'play' },
        size: { type: 'string', default: 'phone' },
        style: { type: 'string', default: 'mixed' },
        seed: { type: 'string', default: '7' },
        /** A `save.json` of an earlier run, to go on from. */
        load: { type: 'string' },
        /** `log` takes no pictures: a whole life in under a minute. */
        shots: { type: 'string', default: 'all' },
    },
})
const [width, height] = values.size === 'phone' ? [390, 844] : [1280, 800]
const months = Number(values.months)
const coarse = values.shots === 'log'
const dir = `.shots/${values.out}`
mkdirSync(dir, { recursive: true })
for (const old of readdirSync(dir)) {
    rmSync(join(dir, old))
}

const server = await createServer({ server: { port: 0 }, logLevel: 'error' })
await server.listen()
const url = server.resolvedUrls?.local[0] ?? ''
const browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
const log: string[] = []
const problems: string[] = []
page.on('console', (message) => {
    if (message.type() === 'error') {
        problems.push(message.text())
    }
})
page.on('pageerror', (error) => {
    problems.push(`${error.message}\n${error.stack ?? ''}`)
})

/** Steps the game's clock. The empty turns between steps let the story's promises go on. */
let played = 0
async function run(seconds: number): Promise<void> {
    played += seconds
    await page.evaluate(`(async () => {
        for (let left = ${String(seconds)}; left > 0; left -= ${coarse ? '0.6' : '0.1'}) {
            ${coarse ? 'lab.step(0.6)' : 'lab.step(0.05); lab.step(0.05)'}
            await new Promise((done) => setTimeout(done, 0))
        }
    })()`)
}

let count = 0
let lastSaid = ''
async function picture(what: string): Promise<void> {
    if (values.shots === 'log') {
        return
    }
    await page.evaluate('lab.advance(0.001)')
    count += 1
    await page.screenshot({ path: `${dir}/${String(count).padStart(2, '0')}-${what}.png` })
}

async function words(): Promise<string> {
    return String(await page.evaluate(`document.querySelector('#sheet').innerText.replace(/\\s+/g, ' ')`))
}

/** Runs until the page asks something, and notes every line it says on the way. */
async function untilAsked(what: string): Promise<string[]> {
    for (let i = 0; i < 160; i++) {
        const said = await words()
        if (said !== lastSaid && said !== '') {
            log.push(`  ${said}`)
            lastSaid = said
        }
        const buttons = (await page.evaluate(
            `[...document.querySelectorAll('#sheet button:not(:disabled), #sheet input')].map((b) => b.innerText || b.tagName)`,
        )) as string[]
        if (buttons.length > 0) {
            return buttons
        }
        if (i % 5 === 2) {
            await picture(what)
        }
        await run(coarse ? 2.4 : 0.8)
    }
    throw new Error(`the page asked nothing: ${lastSaid}`)
}

async function press(label: string): Promise<void> {
    log.push(`> ${label.replaceAll('\n', ' / ')}`)
    const found = await page.evaluate(`(() => {
        const button = [...document.querySelectorAll('#sheet button:not(:disabled)')].find((b) => b.innerText.startsWith(${JSON.stringify(label)}))
        button?.click()
        return Boolean(button)
    })()`)
    if (found !== true) {
        throw new Error(`no button "${label}"`)
    }
    await run(0.2)
}

async function say(word: string): Promise<void> {
    log.push(`> says "${word}"`)
    await page.evaluate(`(() => {
        const input = document.querySelector('#sheet input')
        input.value = ${JSON.stringify(word)}
        input.dispatchEvent(new Event('input', { bubbles: true }))
    })()`)
    await run(0.6)
}

try {
    await page.goto(`${url}?still&seed=${values.seed}`)
    const ready = (): Promise<unknown> =>
        page.waitForFunction('globalThis.lab?.ready === true', undefined, { timeout: 60_000 })
    await ready()
    if (values.load === undefined) {
        await run(0.5)
        for (const label of ['Hello', 'To the jar']) {
            await run(1.6)
            await picture('gate')
            log.push(`  ${await words()}`)
            await press(label)
        }
        await run(1.6)
        log.push(`  ${await words()}`)
        await say(values.word)
        await picture('jar')
        await press('Say it')
        await untilAsked('hatch')
        await picture('born')
        await press('Take')
    } else {
        const save = readFileSync(values.load, 'utf8')
        await page.evaluate(`localStorage.setItem('onomancy.ranch.save', ${JSON.stringify(save)})`)
        await page.goto(`${url}?still`)
        await ready()
        await untilAsked('doing')
        await page.evaluate(`document.querySelector('#top-about').click()`)
        await run(2)
        await picture('about')
        await press('Back')
    }
    let turn = 0
    for (let step = 0; step < months * 6 && turn <= months; step++) {
        const buttons = await untilAsked('doing')
        const has = (label: string): boolean => buttons.some((button) => button.startsWith(label))
        if (has('Strike')) {
            await picture('corner')
            await press(['Strike', 'Feint', 'Ward'][step % 3] ?? 'Strike')
            await picture('call')
        } else if (has('Praise')) {
            await picture('moment')
            await press(['Praise', 'Scold', 'Let it be'][turn % 3] ?? 'Praise')
        } else if (has('Nothing tonight')) {
            await picture('supper')
            await press(buttons[turn % 3] ?? 'Nothing tonight')
        } else if (has('Do it for me')) {
            await run(1.5)
            await picture('hand')
            await press('Do it for me')
            await run(2)
            await picture('stroke')
            await run(2.2)
            await picture('friends')
            await press('Show')
        } else if (has('Something else')) {
            await run(1.5)
            await picture('outing')
            await press(values.style === 'work' ? 'Something else' : (buttons[Number(values.seed) % 3] ?? ''))
        } else if (has('Stay for next month')) {
            await run(2.5)
            await picture('page')
            await press('Stay for next month')
        } else if (has('Compete')) {
            turn += 1
            log.push(`-- month ${String(turn)}, after ${String(Math.round(played))} s`)
            await run(1.5)
            await picture('month')
            const fair = buttons.some((button) => button.includes('A meet today'))
            const kind = fair
                ? 'Compete'
                : turn % 4 === 0
                  ? 'Rest'
                  : turn % 3 === 0 || values.style === 'play'
                    ? 'Play'
                    : 'Work'
            await press(kind)
            if (kind !== 'Rest') {
                const inside = await untilAsked('list')
                await picture(kind.toLowerCase())
                const choices = inside.filter((button) => !['Back', 'Easy', 'Steady', 'Hard'].includes(button))
                await press(choices[turn % choices.length] ?? 'Back')
            }
        } else if (has('Sit a while') || has('When you are ready')) {
            await run(1.5)
            await picture('goodbye')
            await press(buttons[0] ?? '')
        } else if (has('Call it that')) {
            await picture('title')
            await say('The Bucket Book')
            await press('Call it that')
        } else if (has('Go to the jar')) {
            await picture('farewell')
            await press('Go to the jar')
            await run(3)
            await say(`${values.word} two`)
            await picture('next')
            await press('It is')
            await untilAsked('hatch')
            await picture('child')
            await press('Take')
        } else {
            throw new Error(`unknown page: ${buttons.join(' | ')}`)
        }
    }
} catch (error) {
    problems.push(error instanceof Error ? error.message : String(error))
    await picture('stuck')
}
const saved = await page.evaluate(`localStorage.getItem('onomancy.ranch.save')`)
if (typeof saved === 'string') {
    writeFileSync(`${dir}/save.json`, saved)
}
writeFileSync(`${dir}/log.txt`, `${log.join('\n')}\n\nproblems:\n${problems.join('\n')}\n`)
process.stdout.write(
    `${dir}: ${String(count)} pictures, ${String(log.length)} lines\n${problems.join('\n').slice(0, 1500)}\n`,
)
await browser.close()
await server.close()
process.exitCode = problems.length === 0 ? 0 : 1
