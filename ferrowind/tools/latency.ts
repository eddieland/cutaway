// Input to photon, counted in rendered frames, measured inside the running page.
//
// The game runs on its real clock (not the capture's manual one). Input goes in through the same functions the mouse
// and the keys call (the test hook's injectMouse and injectButton), from a timer, at a different moment of the frame
// interval on every trial, the way a real event arrives. Then frames are counted until the result is there to see:
//
//   mouse move  ->  the world camera's matrix has turned (half the injected angle or more)
//   mouse move  ->  the canvas itself has changed (a 64x36 readback, against the stillness measured beforehand)
//   fire press  ->  a muzzle flash mesh is visible in the first-person scene
//
// "1" means the very next frame drawn after the input shows it: nothing in the loop holds input back a frame.
// Frames are the unit because that is what the code decides; software GL frame times say nothing about a real GPU.
//
//   node tools/latency.ts                the table
//   node tools/latency.ts --trials 40    more trials of each (20 by default)
//   node tools/latency.ts --size 640x360 a larger viewport than the default 320x180, which is small only so that
//                                        software GL draws a frame in 50 ms and not in half a second
//   node tools/latency.ts --no-build     use the dist that is there
//
// Exits non-zero when an input is never seen, when a console or page error is raised, or when the hook is missing.

import { spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

import { chromium } from 'playwright'

import type { TestHook } from '../src/game/main.ts'
import { BTN_FIRE } from '../src/sim/types.ts'

type PageGlobals = { __fps?: TestHook }

type Options = { trials: number; counts: number; fireBit: number }

type Measured = {
    error: string
    frameMs: number // mean interval between rendered frames
    ticksPerFrame: number
    turnDeg: number // what the injected counts turned the view by
    stillness: number // largest frame-to-frame canvas change with no input, mean absolute level of 255
    moved: number // smallest canvas change on a frame counted as "changed"
    camera: number[] // frames until seen, one per trial; -1 when never
    pixels: number[]
    flash: number[]
    flashTicks: number[] // simulation ticks between the press and the frame that showed the flash
    // The same two inputs when the first frame after them holds no simulation tick, as every other frame does on a
    // 240 Hz display. Played on the manual clock, where that can be arranged: frames until seen, -1 when never.
    emptyCamera: number
    emptyFlash: number
    weapon: string
}

const ROOT = path.resolve(import.meta.dirname, '..')
const DIST = path.join(ROOT, 'dist/ferrowind.html')
const BOOT_TIMEOUT_MS = 60_000
const RUN_TIMEOUT_MS = 300_000

const { values: args } = parseArgs({
    options: {
        trials: { type: 'string', default: '20' },
        counts: { type: 'string', default: '600' },
        size: { type: 'string', default: '320x180' },
        'no-build': { type: 'boolean', default: false },
    },
})

function fail(message: string): never {
    console.error(`latency: ${message}`)
    process.exit(1)
}

const sizeMatch = /^(\d+)x(\d+)$/.exec(args.size)
if (sizeMatch === null) fail(`--size: expected WxH, got ${args.size}`)
const width = Number(sizeMatch[1])
const height = Number(sizeMatch[2])
const trials = Number(args.trials)
if (!Number.isInteger(trials) || trials < 1) fail(`--trials: expected a whole number above 0, got ${args.trials}`)
const counts = Number(args.counts)
if (!Number.isInteger(counts) || counts < 50) fail(`--counts: expected a whole number above 49, got ${args.counts}`)

if (!args['no-build']) {
    const built = spawnSync(process.execPath, [path.join(ROOT, 'tools/build.ts')], { cwd: ROOT, stdio: 'inherit' })
    if (built.status !== 0) fail('the build failed, nothing to measure')
}
if (!fs.existsSync(DIST)) fail(`${path.relative(process.cwd(), DIST)} does not exist: run without --no-build`)

/**
 * Runs in the page (Playwright sends this function's source, so it uses nothing from the module around it).
 * Its animation-frame callbacks are always asked for after the game's own, so each one runs just after the game has
 * drawn a frame, in the same task: the canvas still holds that frame and the camera is the one it was drawn with.
 */
async function measureInPage(o: Options): Promise<Measured> {
    const out: Measured = {
        error: '',
        frameMs: 0,
        ticksPerFrame: 0,
        turnDeg: 0,
        stillness: 0,
        moved: 0,
        camera: [],
        pixels: [],
        flash: [],
        flashTicks: [],
        emptyCamera: -1,
        emptyFlash: -1,
        weapon: '',
    }
    const fps = (window as PageGlobals).__fps
    if (fps === undefined) return { ...out, error: 'window.__fps is not there' }
    try {
        await fps.ready
    } catch (err) {
        return { ...out, error: `boot failed: ${String(err)}` }
    }
    for (const k of ['game', 'frames', 'injectMouse', 'injectButton']) {
        if (!(k in fps)) return { ...out, error: `window.__fps has no ${k}` }
    }
    const game = fps.game
    fps.manual = false

    const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()))
    const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
    /** Waits for the game to draw its next frame (a capped frame rate skips some animation frames). */
    const nextDrawn = async (): Promise<boolean> => {
        const before = fps.frames
        for (let i = 0; i < 600; i++) {
            await nextFrame()
            if (fps.frames !== before) return true
        }
        return false
    }

    const W = 64
    const H = 36
    const sampler = document.createElement('canvas')
    sampler.width = W
    sampler.height = H
    const ctx = sampler.getContext('2d', { willReadFrequently: true })
    if (ctx === null) return { ...out, error: 'no 2D canvas to read the frame back with' }
    let prev = new Uint8ClampedArray(W * H * 4)
    let cur = new Uint8ClampedArray(W * H * 4)
    const sample = (into: Uint8ClampedArray): void => {
        ctx.drawImage(game.canvas, 0, 0, W, H)
        into.set(ctx.getImageData(0, 0, W, H).data)
    }
    const change = (a: Uint8ClampedArray, b: Uint8ClampedArray): number => {
        let sum = 0
        for (let i = 0; i < a.length; i += 4) {
            sum += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])
        }
        return sum / (W * H * 3)
    }
    // Where the camera looks, around the vertical axis, read from the matrix the frame was drawn with: its third
    // column is the camera's backward axis in the world.
    const cameraYaw = (): number => {
        const e = game.camera.matrixWorld.elements
        return Math.atan2(e[8], e[10])
    }
    const turned = (from: number, to: number): number => {
        const d = Math.abs(to - from) % (2 * Math.PI)
        return d > Math.PI ? 2 * Math.PI - d : d
    }

    // ---- warm up, and measure the frame interval and how still an untouched view is -----------------------------
    for (let i = 0; i < 20; i++) if (!(await nextDrawn())) return { ...out, error: 'the game is not drawing frames' }
    const QUIET = 40
    const startMs = performance.now()
    const startTick = game.world.tick
    const startFrames = fps.frames
    sample(prev)
    for (let i = 0; i < QUIET; i++) {
        await nextDrawn()
        sample(cur)
        out.stillness = Math.max(out.stillness, change(cur, prev))
        ;[prev, cur] = [cur, prev]
    }
    const drawn = fps.frames - startFrames
    out.frameMs = (performance.now() - startMs) / drawn
    out.ticksPerFrame = (game.world.tick - startTick) / drawn
    // A real change has to stand clear of drifting targets, grain and idle sway.
    const pixelThreshold = Math.max(out.stillness * 4, 1)
    out.moved = Infinity

    /** A moment inside the frame interval, a different one each trial. */
    const phase = (trial: number): Promise<void> => sleep(((trial + 0.5) / o.trials) * out.frameMs)
    const LIMIT_FRAMES = 120

    // ---- mouse ---------------------------------------------------------------------------------------------------
    for (let trial = 0; trial < o.trials; trial++) {
        await nextDrawn()
        await phase(trial)
        // The frame on screen as the input arrives: drawn again by nobody, so this reads the camera it was drawn
        // with. Its pixels were sampled when it was drawn (the drawing buffer does not outlive that task).
        const yaw0 = cameraYaw()
        const view0 = game.viewYaw
        const frames0 = fps.frames
        // Alternate the direction, so the view ends where it began.
        fps.injectMouse(trial % 2 === 0 ? o.counts : -o.counts, 0)
        const want = Math.abs(game.viewYaw - view0)
        out.turnDeg = (want * 180) / Math.PI
        if (want === 0) return { ...out, error: 'injectMouse did not turn the view' }
        let camera = -1
        let pixels = -1
        for (let i = 0; i < LIMIT_FRAMES && (camera < 0 || pixels < 0); i++) {
            await nextDrawn()
            sample(cur)
            const seen = fps.frames - frames0
            if (camera < 0 && turned(yaw0, cameraYaw()) >= want / 2) camera = seen
            const moved = change(cur, prev)
            if (pixels < 0 && moved > pixelThreshold) {
                pixels = seen
                out.moved = Math.min(out.moved, moved)
            }
            ;[prev, cur] = [cur, prev]
        }
        out.camera.push(camera)
        out.pixels.push(pixels)
        // Let the picture settle (camera smoothing, effects) before the next baseline frame.
        for (let i = 0; i < 4; i++) {
            await nextDrawn()
            sample(prev)
        }
    }

    // ---- fire ----------------------------------------------------------------------------------------------------
    type Node3 = { name: string; visible: boolean; parent: Node3 | null }
    const flashes: Node3[] = []
    game.viewScene.traverse((obj) => {
        if (obj.name.endsWith('-flash')) flashes.push(obj)
    })
    if (flashes.length === 0) return { ...out, error: 'nothing named *-flash in the first-person scene' }
    const flashShown = (): string => {
        for (const f of flashes) {
            let node: Node3 | null = f
            while (node !== null && node.visible) node = node.parent
            if (node === null) return f.name
        }
        return ''
    }
    const actor = game.world.actors[game.localActor]
    const ready = (): boolean =>
        flashShown() === '' && actor.alive && actor.switchTicks === 0 && actor.refire[actor.weapon] === 0

    for (let trial = 0; trial < o.trials; trial++) {
        for (let i = 0; i < 600 && !ready(); i++) await nextDrawn()
        if (!ready()) return { ...out, error: 'the weapon never came ready to fire' }
        await nextDrawn()
        await phase(trial)
        const frames0 = fps.frames
        const tick0 = game.world.tick
        fps.injectButton(o.fireBit, true)
        let flash = -1
        for (let i = 0; i < LIMIT_FRAMES && flash < 0; i++) {
            await nextDrawn()
            const name = flashShown()
            if (name !== '') {
                flash = fps.frames - frames0
                out.weapon = name.replace(/^vm-|-flash$/g, '')
            }
        }
        fps.injectButton(o.fireBit, false)
        out.flash.push(flash)
        out.flashTicks.push(game.world.tick - tick0)
    }

    // ---- a frame with no tick in it ------------------------------------------------------------------------------
    // Software GL never draws faster than the simulation ticks, so the fast-display case is staged: the hook's clock
    // draws one frame with no tick (renderNow), then one with a single tick (advance).
    fps.manual = true
    await nextFrame()
    for (let i = 0; i < 600 && !ready(); i++) fps.advance(1)
    const yaw0 = cameraYaw()
    const view0 = game.viewYaw
    fps.injectMouse(o.counts, 0)
    const want = Math.abs(game.viewYaw - view0)
    fps.renderNow()
    if (turned(yaw0, cameraYaw()) >= want / 2) out.emptyCamera = 1
    fps.injectButton(o.fireBit, true)
    fps.renderNow()
    if (flashShown() !== '') out.emptyFlash = 1
    else {
        fps.advance(1)
        if (flashShown() !== '') out.emptyFlash = 2
    }
    fps.injectButton(o.fireBit, false)
    fps.manual = false
    return out
}

// ---- run -----------------------------------------------------------------------------------------------------------

const problems: string[] = []
const browser = await chromium.launch({
    // Headless Chromium has no GPU: ANGLE on SwiftShader is the software path, and it has to be asked for by name.
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
let measured: Measured | undefined
try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
    page.on('console', (msg) => {
        if (msg.type() === 'error') problems.push(`console error: ${msg.text()}`)
    })
    page.on('pageerror', (err) => problems.push(`page error: ${err.stack ?? err.message}`))
    await page.goto(`${pathToFileURL(DIST).href}?auto=1&quiet=1`, { waitUntil: 'load', timeout: BOOT_TIMEOUT_MS })
    let timer: NodeJS.Timeout | undefined
    const limit = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`no result in ${RUN_TIMEOUT_MS / 1000} s`)), RUN_TIMEOUT_MS)
    })
    const options: Options = { trials, counts, fireBit: BTN_FIRE }
    measured = await Promise.race([page.evaluate(measureInPage, options), limit]).finally(() => clearTimeout(timer))
} catch (err) {
    problems.push(err instanceof Error ? err.message : String(err))
} finally {
    await browser.close()
}

if (measured !== undefined && measured.error !== '') problems.push(measured.error)

// ---- report --------------------------------------------------------------------------------------------------------

function row(input: string, seenAs: string, frames: number[]): string {
    const seen = frames.filter((f) => f >= 0).sort((a, b) => a - b)
    const lost = frames.length - seen.length
    if (frames.length === 0) return `${input.padEnd(13)}${seenAs.padEnd(42)}not measured`
    if (lost > 0) problems.push(`${input}: ${seenAs}: never seen in ${lost} of ${frames.length} trials`)
    if (seen.length === 0) return `${input.padEnd(13)}${seenAs.padEnd(42)}never`
    const median = seen[seen.length >> 1]
    const cells = [seen[0], median, seen[seen.length - 1]].map((n) => String(n).padStart(7)).join('')
    return `${input.padEnd(13)}${seenAs.padEnd(42)}${cells}${lost > 0 ? `   (${lost} never)` : ''}`
}

if (measured !== undefined && measured.camera.length > 0) {
    const m = measured
    console.log(`\nFERROWIND input to photon, in rendered frames (${trials} trials each, ${width}x${height})\n`)
    const heads = ['min', 'median', 'max'].map((h) => h.padStart(7)).join('')
    console.log(`${'input'.padEnd(13)}${'seen as'.padEnd(42)}${heads}`)
    console.log('-'.repeat(13 + 42 + 21))
    console.log(row('mouse move', `camera matrix turned (${m.turnDeg.toFixed(1)} degrees sent)`, m.camera))
    console.log(row('mouse move', 'canvas pixels changed', m.pixels))
    console.log(row('fire press', `muzzle flash visible (${m.weapon || 'no weapon'})`, m.flash))
    console.log(row('mouse move', 'camera turned, next frame has no tick', [m.emptyCamera]))
    console.log(row('fire press', 'muzzle flash, next frame has no tick', [m.emptyFlash]))
    const ticks = m.flashTicks.slice().sort((a, b) => a - b)
    console.log(
        `\nframe interval ${m.frameMs.toFixed(1)} ms, ${m.ticksPerFrame.toFixed(2)} simulation ticks a frame ` +
            '(software GL: the interval says nothing about a GPU)',
    )
    if (Number.isFinite(m.moved)) {
        console.log(
            `canvas change, mean level of 255: ${m.stillness.toFixed(2)} at most with no input, ` +
                `${m.moved.toFixed(2)} at least on a frame counted as changed`,
        )
    }
    if (ticks.length > 0) {
        console.log(`fire: ${ticks[0]} to ${ticks[ticks.length - 1]} ticks ran between the press and the flash's frame`)
        console.log(
            'the last two rows are staged on the manual clock: the view turns at frame rate, a shot waits for a ' +
                '120 Hz tick,',
        )
        console.log('so above 120 frames a second the flash can come one frame (4 ms at 240 Hz) later than the turn')
    }
}

if (problems.length > 0) {
    console.error(`\nlatency: ${problems.length} problem${problems.length === 1 ? '' : 's'}`)
    for (const p of problems) console.error(`  ${p}`)
    process.exit(1)
}
