/**
 * Spike SR1 in a browser (docs/ROADMAP.md, Track R): open /spike-sr1.html on a phone for WebGPU, and
 * /spike-sr1.html?gl=1 for WebGL 2. It walks a ray for every pixel through a town of boxes in the fragment stage,
 * three ways (one walk, a second ray from the hit, a loop of walks), compares each picture with the same walk in
 * script, and times the first draw, which carries the compile. The device pass runs the same probes on both backends
 * without this page; the page is for looking at the picture.
 *
 *   ?gl=1          the WebGL 2 backend
 *   ?offscreen=1   never present (a machine with no GPU loses its WebGPU device when a canvas presents, D13)
 */
import type { ProbeResult } from '@cutaway/core'
import { rayTown } from '@cutaway/core'
import { RaySpike, createGfx, runWalkProbes } from '@cutaway/gfx'
import { report } from '@cutaway/shell'

/** What a headless check reads from the page. */
interface SpikeProbe {
    done: boolean
    backend: string
    results: readonly ProbeResult[]
}

declare global {
    // oxlint-disable-next-line eslint/no-var, vars-on-top -- only `var` declares a property of globalThis
    var cutawaySpike: SpikeProbe | undefined
}

const status = document.querySelector('#status')
const out = document.querySelector('#out')
const picture = document.querySelector<HTMLCanvasElement>('#picture')
const PICTURE_PX = 240

/** The shadow trace as a picture: each box a gray of its own, darker where the second ray was stopped. */
async function paint(gfx: Awaited<ReturnType<typeof createGfx>>): Promise<void> {
    const context = picture?.getContext('2d')
    if (context === null || context === undefined) {
        return
    }
    const spike = new RaySpike(rayTown(1, 4096))
    try {
        const trace = await spike.trace(gfx.renderer, 'shadow', PICTURE_PX, PICTURE_PX, 0, false)
        const image = context.createImageData(PICTURE_PX, PICTURE_PX)
        for (let i = 0; i < PICTURE_PX * PICTURE_PX; i++) {
            const [r = 0, g = 0, b = 0, flag = 0] = trace.pixels.subarray(i * 4, i * 4 + 4)
            const sky = r + g + b === 0
            const shade = sky ? 0 : (flag === 255 ? 1 : 0.35) * (110 + ((r * 7) % 120))
            image.data.set(sky ? [22, 30, 48, 255] : [shade, shade * 0.95, shade * 0.85, 255], i * 4)
        }
        context.putImageData(image, 0, 0)
    } finally {
        spike.dispose()
    }
}

async function main(): Promise<void> {
    const query = new URLSearchParams(location.search)
    // The renderer needs a canvas of its own; nothing is ever drawn to it.
    const gfx = await createGfx({
        canvas: document.createElement('canvas'),
        forceWebGL: query.get('gl') === '1',
        offscreen: query.get('offscreen') === '1',
    })
    const results = await runWalkProbes(gfx.renderer, gfx.backend)
    await paint(gfx)
    const list = document.createElement('ul')
    for (const result of results) {
        list.append(
            Object.assign(document.createElement('li'), {
                textContent: `${result.name}: ${result.status}. ${result.detail}`,
            }),
        )
    }
    const copy = document.createElement('textarea')
    copy.readOnly = true
    copy.value = results.map((result) => `- ${result.name}: **${result.status}** (${result.detail}).`).join('\n')
    out?.replaceChildren(list, copy)
    if (status !== null) {
        status.textContent = `Done on ${gfx.backend}. Copy the lines below under SR1 in docs/ROADMAP.md.`
    }
    if (import.meta.env.DEV) {
        report('spike-sr1', { ua: navigator.userAgent, backend: gfx.backend, results })
    }
    globalThis.cutawaySpike = { done: true, backend: gfx.backend, results }
    gfx.dispose()
}

try {
    await main()
} catch (error) {
    if (status !== null) {
        status.textContent = `Failed: ${String(error)}`
    }
    globalThis.cutawaySpike = { done: true, backend: 'none', results: [] }
}
