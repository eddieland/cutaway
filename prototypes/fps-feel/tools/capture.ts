// Eyes for the build. Builds dist/ferrowind.html, opens it from file:// in headless Chromium (WebGL on software GL),
// plays each shot of tools/shots.ts through the game's test hook and saves the marked frames to .captures/.
//
//   node tools/capture.ts                      every shot
//   node tools/capture.ts --only kill          one shot (repeat the flag or separate names with commas)
//   node tools/capture.ts --seq wallrun        a numbered frame every 6 ticks through that shot, for motion study;
//                                              --every N changes the spacing, --from T and --to T bound it in ticks,
//                                              and any script of src/bots/scripted.ts (lap, climb-steps) works too
//   node tools/capture.ts --seq fire-kickshot --around flash
//                                              every tick around the frame that shot saves as `flash`: 4 ticks before
//                                              it to 30 after (--before N, --after N; --every N thins it). Frames go
//                                              to seq/<shot>--<suffix>/ named by their offset from that tick: m004 ..
//                                              m001 before it, p000 on it, p001 .. after. m sorts before p, so a
//                                              listing is in time order.
//   node tools/capture.ts --size 1920x1080     viewport, 1280x720 by default
//   node tools/capture.ts --no-build           use the dist that is there
//   node tools/capture.ts --list               print the shots and stop
//
// It exits non-zero on a console error or page error (printed), a missing test hook, a blank canvas (fewer than 4
// distinct colors), a shot whose scripted moment never came (no muzzle flash to capture), or a replay that ends
// somewhere else than its plan (the page is not deterministic). Draw calls and triangles are renderer.info for the
// saved frame. Software GL proves what is drawn, never how fast.
//
// Every shot is played twice in the page: once with nothing drawn to find the ticks its frames fall on, then again
// drawing only those. See tools/shots.ts.

import { spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

import * as esbuild from 'esbuild'
import type { Page } from 'playwright'
import { chromium } from 'playwright'

import { findScript, SCRIPTS } from '../src/bots/scripted.ts'
import type { TestHook } from '../src/game/main.ts'
import type * as shotsModule from './shots.ts'
import type { FrameStats, Plan } from './shots.ts'
import { SHOTS } from './shots.ts'

type PageGlobals = { __fps?: TestHook; __shots?: typeof shotsModule }

const ROOT = path.resolve(import.meta.dirname, '..')
const DIST = path.join(ROOT, 'dist/ferrowind.html')
const OUT = path.join(ROOT, '.captures')
const STEP_TIMEOUT_MS = 60_000 // software GL: the first frames compile every shader and a full frame is slow
const MIN_COLORS = 4
// The driver's remark about our own blank-canvas readback (and the screenshot's): expected, and not the game's.
const READBACK_NOISE = /GPU stall due to ReadPixels/

const { values: args } = parseArgs({
    options: {
        only: { type: 'string', multiple: true },
        seq: { type: 'string' },
        every: { type: 'string' },
        around: { type: 'string' },
        before: { type: 'string', default: '4' },
        after: { type: 'string', default: '30' },
        from: { type: 'string', default: '0' },
        to: { type: 'string' },
        size: { type: 'string', default: '1280x720' },
        seed: { type: 'string', default: '1' },
        'no-build': { type: 'boolean', default: false },
        list: { type: 'boolean', default: false },
    },
})

function fail(message: string): never {
    console.error(`capture: ${message}`)
    process.exit(1)
}

function wholeNumber(text: string, flag: string, min: number): number {
    const n = Number(text)
    if (!Number.isInteger(n) || n < min) fail(`${flag}: expected a whole number of at least ${min}, got ${text}`)
    return n
}

if (args.list) {
    for (const s of SHOTS) console.log(`${s.name.padEnd(16)}${s.about}`)
    console.log(`\n--seq also takes a script: ${SCRIPTS.map((s) => s.name).join(', ')}`)
    process.exit(0)
}

const sizeMatch = /^(\d+)x(\d+)$/.exec(args.size)
if (sizeMatch === null) fail(`--size: expected WxH, got ${args.size}`)
const width = Number(sizeMatch[1])
const height = Number(sizeMatch[2])
const around = args.around
// Around a moment every tick is the point; through a whole shot a frame every 6 is enough to read motion.
const every = wholeNumber(args.every ?? (around === undefined ? '6' : '1'), '--every', 1)
const beforeTicks = wholeNumber(args.before, '--before', 0)
const afterTicks = wholeNumber(args.after, '--after', 0)
if (around !== undefined && args.seq === undefined) fail('--around: needs --seq <shot>')
const fromTick = wholeNumber(args.from, '--from', 0)
const toTick = args.to === undefined ? Infinity : wholeNumber(args.to, '--to', 1)
const seed = wholeNumber(args.seed, '--seed', 0)

const only = (args.only ?? []).flatMap((s) => s.split(',')).filter((s) => s !== '')
for (const name of only) {
    if (!SHOTS.some((s) => s.name === name)) fail(`--only: no shot named ${name} (see --list)`)
}
if (args.seq !== undefined && !SHOTS.some((s) => s.name === args.seq) && findScript(args.seq) === undefined) {
    fail(`--seq: no shot or script named ${args.seq} (see --list)`)
}

// ---- build ---------------------------------------------------------------------------------------------------------

if (!args['no-build']) {
    // A child process: build.ts runs on import and reads the command line, and ours is not its own.
    const built = spawnSync(process.execPath, [path.join(ROOT, 'tools/build.ts')], { cwd: ROOT, stdio: 'inherit' })
    if (built.status !== 0) fail('the build failed, nothing to capture')
}
if (!fs.existsSync(DIST)) fail(`${path.relative(process.cwd(), DIST)} does not exist: run without --no-build`)

/** tools/shots.ts and the simulation code it drives, as one script that leaves `__shots` on the page. */
async function bundleDrivers(): Promise<string> {
    const result = await esbuild.build({
        absWorkingDir: ROOT,
        stdin: {
            contents: `import * as shots from './tools/shots.ts'\nObject.assign(window, { __shots: shots })\n`,
            resolveDir: ROOT,
            loader: 'ts',
        },
        bundle: true,
        format: 'iife',
        platform: 'browser',
        target: 'es2022',
        write: false,
        logLevel: 'warning',
    })
    return result.outputFiles[0].text
}

// ---- the page ------------------------------------------------------------------------------------------------------

const problems: string[] = []
let warnings = 0

function withTimeout<T>(work: Promise<T>, what: string): Promise<T> {
    let timer: NodeJS.Timeout | undefined
    const limit = new Promise<never>((_, reject) => {
        const late = (): void => reject(new Error(`${what}: no answer in ${STEP_TIMEOUT_MS / 1000} s`))
        timer = setTimeout(late, STEP_TIMEOUT_MS)
    })
    return Promise.race([work, limit]).finally(() => clearTimeout(timer))
}

const browser = await chromium.launch({
    // Headless Chromium has no GPU: ANGLE on SwiftShader is the software path, and it has to be asked for by name.
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})

async function openGame(): Promise<Page> {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
    page.on('console', (msg) => {
        if (msg.type() === 'error') problems.push(`console error: ${msg.text()}`)
        else if (msg.type() === 'warning' && !READBACK_NOISE.test(msg.text())) {
            warnings++
            console.log(`  console warning: ${msg.text()}`)
        }
    })
    page.on('pageerror', (err) => problems.push(`page error: ${err.stack ?? err.message}`))

    // manual=1 hands the clock to the hook from the first frame: nothing ticks or draws that a shot did not ask for.
    const url = `${pathToFileURL(DIST).href}?auto=1&manual=1&quiet=1&seed=${seed}`
    await page.goto(url, { waitUntil: 'load', timeout: STEP_TIMEOUT_MS })
    const hook = await withTimeout(
        page.evaluate(async () => {
            const fps = (window as PageGlobals).__fps
            if (fps === undefined) return 'window.__fps is not there'
            try {
                await fps.ready
            } catch (err) {
                return `boot failed: ${String(err)}`
            }
            const missing = ['game', 'advance', 'renderNow'].filter((k) => !(k in fps))
            return missing.length > 0 ? `window.__fps has no ${missing.join(', ')}` : ''
        }),
        'waiting for the game to boot',
    )
    if (hook !== '') {
        for (const p of problems) console.error(`  ${p}`)
        fail(`missing hook: ${hook}`)
    }
    await page.addScriptTag({ content: await bundleDrivers() })
    return page
}

/** Plans a shot (or a script, as a shot with no frames marked) in the page. */
function plan(page: Page, name: string): Promise<Plan> {
    return withTimeout(
        page.evaluate((shotName) => {
            const { __fps, __shots } = window as PageGlobals
            if (__fps === undefined || __shots === undefined) throw new Error('the drivers are not on the page')
            const shot = __shots.makeShots().find((s) => s.name === shotName)
            if (shot !== undefined) return __shots.planShot(__fps, shot)
            const script = __shots.findScript(shotName)
            if (script === undefined) throw new Error(`no shot or script named ${shotName}`)
            return __shots.planShot(__fps, __shots.shotFromScript(script))
        }, name),
        `planning ${name}`,
    )
}

function replayTo(page: Page, name: string, tick: number): Promise<FrameStats> {
    return withTimeout(
        page.evaluate((t) => {
            const { __fps, __shots } = window as PageGlobals
            if (__fps === undefined || __shots === undefined) throw new Error('the drivers are not on the page')
            return __shots.replayTo(__fps, t)
        }, tick),
        `drawing ${name} at tick ${tick}`,
    )
}

const count = (n: number): string => n.toLocaleString('en-US')

/** Draws the frame at `tick`, saves it, checks it, prints its line. */
async function frame(page: Page, name: string, tick: number, file: string): Promise<FrameStats> {
    const startedMs = performance.now()
    const stats = await replayTo(page, name, tick)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    await page.screenshot({ path: file, timeout: STEP_TIMEOUT_MS })
    const tookS = ((performance.now() - startedMs) / 1000).toFixed(1)
    console.log(
        `  ${path.relative(ROOT, file).padEnd(40)} tick ${String(stats.tick).padStart(5)}  ` +
            `${stats.speedMps.toFixed(1).padStart(5)} m/s  ` +
            `kick ${stats.kickPitchDeg.toFixed(2).padStart(6)} pitch ` +
            `${stats.kickRollDeg.toFixed(2).padStart(6)} roll deg  ` +
            `${String(stats.drawCalls).padStart(4)} draw calls  ` +
            `${count(stats.triangles).padStart(9)} triangles  ${String(stats.colors).padStart(4)} colors  ${tookS} s`,
    )
    if (stats.colors < MIN_COLORS) {
        problems.push(`${path.basename(file)}: blank canvas (${stats.colors} distinct colors, need ${MIN_COLORS})`)
    }
    if (stats.diverged) {
        problems.push(`${name}: the replay ended somewhere else than its plan: the page's simulation is not repeatable`)
    }
    return stats
}

function reportPlan(p: Plan): void {
    for (const m of p.missed) problems.push(`${p.name}: ${m}: the frames after it do not show what they are named for`)
}

async function captureShots(page: Page): Promise<void> {
    const shots = only.length > 0 ? SHOTS.filter((s) => only.includes(s.name)) : SHOTS
    for (const shot of shots) {
        const p = await plan(page, shot.name)
        console.log(`${shot.name}: ${shot.about} (${p.ticks} ticks)`)
        reportPlan(p)
        for (const save of p.saves) {
            const file = save.suffix === '' ? `${shot.name}.png` : `${shot.name}-${save.suffix}.png`
            await frame(page, shot.name, save.tick, path.join(OUT, file))
        }
        // Played to its end even when the last frame is earlier: that is where the replay is checked against the plan.
        if (p.saves.length === 0 || p.saves[p.saves.length - 1].tick < p.ticks) {
            const stats = await replayTo(page, shot.name, p.ticks)
            if (stats.diverged) problems.push(`${shot.name}: the replay ended somewhere else than its plan`)
        }
    }
}

/** Every `every` ticks from `beforeTicks` before the frame saved as `suffix` to `afterTicks` after it. */
async function captureAround(page: Page, p: Plan, suffix: string): Promise<void> {
    const s = p.saves.find((save) => save.suffix === suffix)
    if (s === undefined) {
        const have = p.saves.map((save) => `'${save.suffix}'`).join(', ')
        fail(`--around: ${p.name} saves no frame named '${suffix}' (it has ${have === '' ? 'none' : have})`)
    }
    const dir = path.join(OUT, 'seq', `${p.name}--${suffix}`)
    fs.rmSync(dir, { recursive: true, force: true })
    // A tick the plan does not hold cannot be drawn: past its end the replay would hand back its last frame again.
    const first = Math.max(1, s.tick - beforeTicks)
    const last = Math.min(p.ticks, s.tick + afterTicks)
    const cut = last < s.tick + afterTicks ? `, cut at +${last - s.tick}: the plan ends there` : ''
    console.log(`${p.name}: '${suffix}' is tick ${s.tick}; every ${every} ticks from ${first} to ${last}${cut}`)
    let drawn = 0
    for (let t = s.tick - beforeTicks; t <= last; t += every) {
        if (t < first) continue
        drawn = t
        const offset = t - s.tick
        const file = `${offset < 0 ? 'm' : 'p'}${String(Math.abs(offset)).padStart(3, '0')}.png`
        await frame(page, p.name, t, path.join(dir, file))
    }
    // Played to its end even when the window stops short: that is where the replay is checked against the plan.
    if (drawn < p.ticks) {
        const stats = await replayTo(page, p.name, p.ticks)
        if (stats.diverged) problems.push(`${p.name}: the replay ended somewhere else than its plan`)
    }
}

async function captureSequence(page: Page, name: string): Promise<void> {
    const p = await plan(page, name)
    reportPlan(p)
    if (around !== undefined) return captureAround(page, p, around)
    const dir = path.join(OUT, 'seq', name)
    fs.rmSync(dir, { recursive: true, force: true })
    const last = Math.min(p.ticks, toTick)
    console.log(`${name}: a frame every ${every} ticks, ${Math.max(fromTick, every)} to ${last} of ${p.ticks}`)
    for (let tick = every; tick <= last; tick += every) {
        if (tick < fromTick) continue
        await frame(page, name, tick, path.join(dir, `t${String(tick).padStart(5, '0')}.png`))
    }
    // The whole run was asked for: play out its tail too, which is where the replay is checked against the plan.
    if (last === p.ticks && p.ticks % every !== 0) {
        const stats = await replayTo(page, name, p.ticks)
        if (stats.diverged) problems.push(`${name}: the replay ended somewhere else than its plan`)
    }
}

let page: Page | undefined
try {
    page = await openGame()
    if (args.seq !== undefined) await captureSequence(page, args.seq)
    else await captureShots(page)
} catch (err) {
    problems.push(err instanceof Error ? err.message : String(err))
} finally {
    await browser.close()
}

if (problems.length > 0) {
    console.error(`\ncapture: ${problems.length} problem${problems.length === 1 ? '' : 's'}`)
    for (const p of problems) console.error(`  ${p}`)
    process.exit(1)
}
const warned = warnings > 0 ? `, ${warnings} console warnings` : ''
console.log(`\ncapture: ok, frames in ${path.relative(process.cwd(), OUT)}${warned}`)
