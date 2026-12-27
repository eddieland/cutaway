import assert from 'node:assert/strict'

import type { Browser } from 'playwright'

import { browser, bundle, serve } from './bundle.ts'

// No test clock. Make both browser services throw, as on a restricted embed.
async function laptop(client: Browser, id: string) {
    const { files } = await bundle(id, `import '../../${id}/main.ts'`, '')
    const site = await serve(files)
    const page = await client.newPage({ viewport: { width: 854, height: 480 } })
    const errors: string[] = []
    page.setDefaultTimeout(90000)
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (m) => {
        if (m.type() === 'warning' || m.type() === 'error') {
            errors.push(m.text())
        }
    })
    await page.addInitScript(() => {
        const reason = new DOMException('Unavailable', 'NotAllowedError')
        function unavailable(): never {
            throw reason
        }
        Object.defineProperty(globalThis, 'AudioContext', { value: unavailable })
        Object.defineProperty(globalThis, 'localStorage', { get: unavailable })
    })
    try {
        await page.goto(site.url)
        await page.locator('.resume').click()
        await page.keyboard.down('d')
        await page.waitForFunction(() => document.querySelector<HTMLElement>('.panel')?.dataset['lean'] === '1')
        await page.waitForFunction(() => Number.parseFloat(document.querySelector('.time')?.textContent ?? '0') > 0)
        await page.evaluate(() => globalThis.dispatchEvent(new Event('blur')))
        await page.waitForFunction(() => document.querySelector('.title')?.textContent === 'Paused')
        const frozen = await page.locator('.time').textContent()
        await page.keyboard.up('d')
        await page.keyboard.press('r')
        await page.waitForFunction(() => document.querySelector('.sheet')?.hasAttribute('hidden'))
        await page.keyboard.press('p')
        await page.waitForFunction(() => !document.querySelector('.sheet')?.hasAttribute('hidden'))
        assert.deepEqual(errors, [])
        process.stdout.write(`${id} live desktop, service denial, blur at ${frozen}, restart and pause OK\n`)
    } finally {
        await page.close()
        site.close()
    }
}
const client = await browser()
try {
    for (const id of 'abcd') {
        // oxlint-disable-next-line no-await-in-loop -- one software renderer at a time.
        await laptop(client, id)
    }
} finally {
    await client.close()
}
