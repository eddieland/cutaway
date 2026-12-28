import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

import { chromium } from 'playwright'
import type { Browser, Page } from 'playwright'
import { preview } from 'vite'

import type { Attempt } from '../src/attempts.ts'
import type { Swim } from '../src/swim.ts'

interface Moment {
    name: string
    seconds: number
    visit?: Attempt
    pose?: Partial<Pick<Swim, 'x' | 'y' | 'z' | 'pitch' | 'yaw'>>
}

const cove = { x: -17.33, y: -3.15, z: 8, pitch: -0.03, yaw: -1.571 }
const moments: Moment[] = [
    { name: 'title', seconds: 0 },
    { name: 'opening', seconds: 67 / 60 },
    { name: 'beach', seconds: 18, pose: { x: 5, z: 20, pitch: 0.07, yaw: -2.8 } },
    { name: 'ladder', seconds: 43, visit: 'pier' },
    { name: 'school', seconds: 10, pose: { x: 1, y: -1.74, z: 5, pitch: 0, yaw: -0.25 } },
    { name: 'window', seconds: 13, pose: { x: 1, y: -3.28, z: 4, pitch: 1.48, yaw: 0 } },
    { name: 'deck', seconds: 40, visit: 'boat' },
    { name: 'cove', seconds: 35, pose: cove },
    { name: 'wheel', seconds: 35, pose: cove },
    { name: 'drop', seconds: 351, visit: 'boat' },
    { name: 'mast', seconds: 380, visit: 'boat' },
    { name: 'last', seconds: 394, visit: 'float' },
]
const all = process.argv.includes('--all')
const sample = new Set(['title', 'opening', 'wheel', 'last'])

// Only the part of the browser's ?lab API used by the shots.
declare const sunloop: {
    swim: Swim
    start: (minutes: number, choices: { at: number; visit?: Attempt; keys?: { guide: boolean } }[]) => void
    step: (ticks: number) => void
    frame: (
        width: number,
        height: number,
    ) => {
        url: string
        backend: string
        drawCalls: number
        triangles: number
        frameCalls: number
        textureMiB: number
    }
}

async function capture(page: Page, directory: string, moment: Moment) {
    const counts = await page.evaluate(async ({ name, seconds, visit, pose }) => {
        const lab = sunloop
        const s = lab.swim
        if (name !== 'title') {
            const guide = name === 'opening'
            lab.start(seconds / 60, visit ? [{ at: 30, visit }] : [{ at: 0, keys: { guide } }])
            Object.assign(s, pose)
            if (name === 'wheel') {
                s.diving = true
                if (!s.hand.take(s)) {
                    throw new Error('Out of reach of the wheel')
                }
                lab.step(136)
            }
        }
        const { url, ...stats } = lab.frame(innerWidth, innerHeight)
        // Inspect the canvas itself. The HTML controls can hide an empty frame.
        const image = new Image()
        image.src = url
        await image.decode()
        const context = document.createElement('canvas').getContext('2d')
        if (!context || image.width !== innerWidth || image.height !== innerHeight) {
            throw new Error('Cannot read the frame at the requested size')
        }
        context.drawImage(image, 0, 0, 32, 32)
        const pixels = new Uint32Array(context.getImageData(0, 0, 32, 32).data.buffer)
        return { ...stats, colors: new Set(pixels).size, tick: s.clock.tick }
    }, moment)
    const path = `${directory}/${moment.name}.png`
    await page.screenshot({ path })
    console.log(path, counts)
    assert.equal(counts.tick, Math.round(moment.seconds * 60) + (moment.name === 'wheel' ? 136 : 0))
    assert.equal(counts.backend, 'webgl2')
    assert.ok(counts.drawCalls > 0 && counts.triangles > 0 && counts.colors > 10, `Blank frame at ${path}`)
}

async function series(browser: Browser, url: string, width: number, height: number) {
    const directory = `captures/${width}x${height}`
    await mkdir(directory, { recursive: true })
    const phone = width < height
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: phone, isMobile: phone })
    page.setDefaultTimeout(120_000)
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
        if (message.type() === 'error' || message.type() === 'warning') {
            errors.push(message.text())
        }
    })
    await page.goto(`${url}?lab&gl`)
    await page.waitForSelector('#start:enabled')
    // A single paused swim owns the canvas. Draw each moment before resetting it.
    for (const moment of moments) {
        if (all || sample.has(moment.name)) {
            // oxlint-disable-next-line no-await-in-loop -- a page can show only one moment at a time
            await capture(page, directory, moment)
        }
    }
    await page.close()
    assert.deepEqual(errors, [])
}

const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
try {
    const url = server.resolvedUrls?.local[0]
    assert.ok(url)
    const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
    try {
        await series(browser, url, 1440, 900)
        await series(browser, url, 390, 844)
    } finally {
        await browser.close()
    }
} finally {
    await server.close()
}
