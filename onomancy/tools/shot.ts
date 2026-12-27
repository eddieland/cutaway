// Takes screenshots. Usage:
//   pnpm shot '<path and query>' [--out name] [--size phone|desktop|square|WxH] [--at 1,2.5] [--scale 1]
//                      [--script file.js]
// The page is stepped by hand (`?still`), so a picture at 2.5 s is always the same picture. `--at` takes several.
// `--script` is a function body run in the page before the pictures (it can click things; `await` works).
// Everything lands in .shots/<name>-<time>.png. Prints the counters and any console error; exits 1 on an error.
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { parseArgs } from 'node:util'

import { createServer } from 'vite'

/** The part of Playwright this tool uses. */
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

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
        out: { type: 'string', default: 'shot' },
        size: { type: 'string', default: 'square' },
        at: { type: 'string', default: '1' },
        scale: { type: 'string', default: '1' },
        script: { type: 'string' },
    },
})
const sizes: Record<string, [number, number]> = { phone: [390, 844], desktop: [1280, 800], square: [900, 900] }
const [width, height] = sizes[values.size] ?? values.size.split('x').map(Number)
const path = positionals[0] ?? 'lab.html?view=sheet'
const server = await createServer({ server: { port: 0, hmr: false, watch: null }, logLevel: 'error' })
await server.listen()
// Playwright is not a dependency of this package. Install it globally, or name its folder in PLAYWRIGHT_PATH.
const { chromium } = createRequire(import.meta.url)(process.env['PLAYWRIGHT_PATH'] ?? 'playwright') as Playwright
const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: Number(values.scale),
    hasTouch: values.size === 'phone',
})
let failed = false
page.on('console', (message: { type: () => string; text: () => string }) => {
    if (message.type() === 'error' || message.type() === 'log') {
        failed ||= message.type() === 'error' && !message.text().includes('favicon')
        console.log(`[${message.type()}]`, message.text().slice(0, 1500))
    }
})
page.on('pageerror', (error: Error) => {
    failed = true
    console.log('[pageerror]', error.stack ?? error.message)
})
mkdirSync('.shots', { recursive: true })
try {
    const url = `${server.resolvedUrls?.local[0] ?? ''}${path}${path.includes('?') ? '&' : '?'}still`
    await page.goto(url)
    await page.waitForFunction('globalThis.lab && globalThis.lab.ready', undefined, { timeout: 120_000 })
    if (values.script) {
        await page.evaluate(`(async () => { ${readFileSync(values.script, 'utf8')} })()`)
    }
    let now = 0
    // One page, one clock: each picture has to wait for the one before it.
    /* oxlint-disable no-await-in-loop -- the pictures are taken in order on one page */
    for (const at of values.at.split(',').map(Number)) {
        await page.evaluate(`globalThis.lab.advance(${Math.max(0.001, at - now)})`)
        now = at
        const file = `.shots/${values.out}-${at}.png`
        await page.screenshot({ path: file })
        console.log(file, JSON.stringify(await page.evaluate('globalThis.lab.info()')))
    }
    /* oxlint-enable no-await-in-loop */
} catch (error) {
    failed = true
    console.log(String(error))
}
await browser.close()
await server.close()
process.exit(failed ? 1 : 0)
