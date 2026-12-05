import { Vector3 } from 'three'

import {
    BOUNCE_GROUND_ALBEDO,
    BOUNCE_LIGHT,
    PALETTE,
    PATH_EXPOSURE,
    PATH_MAX_BOUNCES,
    RAYS_PER_FRAME,
    WALK_MAX_STEPS,
    createTracedPath,
    createWalkHit,
    sunSettings,
    tracePath,
    traceSize,
    walkRay,
} from '@cutaway/core'
import type { RayCamera, TraceSize } from '@cutaway/core'
import {
    OrbitRig,
    PathTracer,
    RayTown,
    TRACE_SCREEN_M,
    TraceFrame,
    TraceView,
    buildDuskTown,
    fetchProbeManifest,
    groundedBoxes,
    rayCameraOf,
} from '@cutaway/gfx'
import { catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { createScreenMaterial } from './screen.tsl.ts'

/** Guesses a pixel at which the picture is called settled and the tracing stops (track rule 2). */
const SETTLED_SAMPLES = 1024
/** The gallery card settles sooner, holds this long, then looks from somewhere else. */
const HERO_SAMPLES = 256
const HERO_HOLD_S = 2.5
const HERO_TURN_RAD = 0.55
/** Paths of the chosen pixel that stand in the world: its last this many. */
const PATHS_SHOWN = 64
/** A path's last ray, if it left for the sky, is drawn this long. */
const SKY_RAY_M = 12
/** Half the sun's width, as a share of its distance: the soft edge E5.8 has at its default. */
const SUN_HALF_WIDTH = 0.03
/** With only the last guess kept, a viewer who asked for less motion gets a new one this often. */
const CALM_GUESS_S = 0.5
/** A path that brought back no light at all is drawn in this. */
const DARK_HEX = 0x4a4a55

function toByte(value: number): number {
    return Math.round(Math.min(1, Math.max(0, value)) ** (1 / 2.2) * 255)
}

/** The light a path brought back, as the hex its line is drawn in: the same hue, as bright as it goes. */
function toHex(light: Float32Array): number {
    const r = light[0] ?? 0
    const g = light[1] ?? 0
    const b = light[2] ?? 0
    if (Math.max(r, g, b) * PATH_EXPOSURE < 0.02) {
        return DARK_HEX
    }
    const gain = 1 / Math.max(r, g, b)
    return toByte(r * gain) * 65_536 + toByte(g * gain) * 256 + toByte(b * gain)
}

/** A point on the camera's screen, one coordinate of it: (su, sv) runs -1 to 1 across and up. */
function onScreen(camera: RayCamera, k: 0 | 1 | 2, su: number, sv: number): number {
    return camera.eye[k] + TRACE_SCREEN_M * (camera.forward[k] + camera.right[k] * su + camera.up[k] * sv)
}

async function mount(ctx: ExhibitContext): Promise<ExhibitInstance> {
    const { gfx, panel, hud } = ctx
    const { renderer } = gfx
    const still = ctx.mode === 'shot'
    const hero = ctx.mode === 'hero'

    // ----- Controls: the reveal, the break-it switch, and how far a path goes -----
    const frozen = panel.toggle({ id: 'freeze', label: 'Freeze', value: false, primary: true })
    const averaging = panel.toggle({ id: 'average', label: 'Average', value: true, primary: true, breakIt: true })
    const bounceChoice = panel.choice({
        id: 'bounces',
        label: 'Bounces',
        value: '1',
        options: [0, 1, 2, 3, PATH_MAX_BOUNCES].map((n) => ({ value: String(n), label: String(n) })),
    })
    const stepLimit = panel.slider({
        id: 'steps',
        label: 'Steps a walk may take',
        min: 8,
        max: WALK_MAX_STEPS,
        step: 8,
        value: WALK_MAX_STEPS,
    })
    // Rays a frame the trace may spend (D80). A capture's software renderer is given fewer (D78).
    ctx.params.register({ kind: 'number', id: 'budget', value: RAYS_PER_FRAME, min: 1, max: 4_000_000, step: 1 })
    const budgetRays = ctx.params.number('budget')
    // The device pass's state, `moving`: the camera turns this fast, in radians a second, so every frame traces.
    ctx.params.register({ kind: 'number', id: 'turn', value: 0, min: -1, max: 1, step: 0.01 })
    const turnRadPerS = ctx.params.number('turn')
    // Guesses a pixel at which tracing stops. A capture stops early, at a number it can check.
    const settledAt = hero ? HERO_SAMPLES : SETTLED_SAMPLES
    ctx.params.register({ kind: 'number', id: 'until', value: settledAt, min: 1, max: SETTLED_SAMPLES, step: 1 })
    const untilSamples = ctx.params.number('until')
    const calm = !still && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches

    // ----- The world: E5.4's town at dusk as boxes in a tree, the ground one more box -----
    const dusk = buildDuskTown(gfx.artKit, await fetchProbeManifest(ctx.assetsUrl, ctx.signal), ctx.seed)
    const { world } = dusk
    const boxes = groundedBoxes(world.min, world.max, world.albedo, world.count, BOUNCE_GROUND_ALBEDO)
    const settings = sunSettings(BOUNCE_LIGHT.sun)
    settings.sunHalfWidth = SUN_HALF_WIDTH
    const town = new RayTown('a-thousand-guesses', boxes, settings, false)
    const tracer = new PathTracer('a-thousand-guesses', town, settings)
    // The observer's backdrop is E5.8's picture of the town: one ray and one to the sun, traced when it moves.
    const view = new TraceView('a-thousand-guesses', gfx.scene, town.material, createScreenMaterial)

    // ----- Cameras: one that looks at the wall across the square, and the observer that looks at it looking -----
    const narrow = Math.max(1, 1.15 / gfx.aspect)
    const player = new OrbitRig()
    player.target.set(dusk.squareX, 0.8, dusk.squareZ)
    player.distanceM = 13 * narrow ** 0.6
    player.pitchRad = 0.5
    player.yawRad = 0.72
    player.minDistanceM = 4
    player.maxDistanceM = 60
    player.minPitchRad = 0.08
    player.maxPitchRad = 1.3
    player.panEnabled = false
    ctx.bindPose(
        'cam',
        6,
        () => player.getPose(),
        (pose) => player.setPose(pose),
    )
    const observer = new OrbitRig()
    observer.panEnabled = false
    observer.minDistanceM = 6
    observer.maxDistanceM = 150
    observer.minPitchRad = 0.1
    observer.distanceM = 20 * narrow ** 0.6
    observer.pitchRad = 0.6
    let observerPlaced = false
    ctx.bindPose(
        'over',
        6,
        () => observer.getPose(),
        (pose) => {
            observer.setPose(pose)
            observerPlaced = true
        },
    )
    const cull = gfx.cameras.cull
    cull.fov = 50
    cull.near = 0.3
    cull.far = 2000
    cull.updateProjectionMatrix()
    gfx.view.fogNearM = 5000
    gfx.view.fogFarM = 9000
    gfx.view.insetCaption = 'the picture'
    gfx.stage.islandRadiusM.value = 0

    // The pixel whose paths are shown: a place on the picture, across and down, each 0 to 1. In the link.
    const chosen = [0.5, 0.7]
    ctx.bindPose(
        'pixel',
        2,
        () => chosen,
        ([across = 0.5, down = 0.5]) => {
            chosen[0] = Math.min(0.999, Math.max(0, across))
            chosen[1] = Math.min(0.999, Math.max(0, down))
        },
    )

    // ----- HUD -----
    const samplesHud = hud.headline('guesses a pixel')
    const raysHud = hud.counter('rays', 'rays this frame')
    const perPixelHud = hud.counter('perPixel', 'rays a pixel, each guess')
    const noiseHud = hud.counter('noise', 'noise: odd and even guesses differ by', '%')
    const cutHud = hud.counter('cutOff', 'pixels with a walk cut off', '%')
    const redHud = hud.counter('red', "the chosen pixel's paths that came back red")
    const disagreeHud = still ? hud.counter('disagree', 'pixels unlike script') : null

    ctx.lesson.setSteps(
        createLesson({
            frozen: () => frozen.value,
            averaging: () => averaging.value,
            bounces: () => Number(bounceChoice.value),
        }),
    )

    // ----- What was traced last: anything a path depends on starts the average again -----
    const size: TraceSize = { widthPx: 1, heightPx: 1 }
    const tracedPose = new Float32Array(16).fill(Number.NaN)
    const overPose = new Float32Array(16).fill(Number.NaN)
    let tracedControls = Number.NaN
    let overWidth = 0
    let tracedWidth = 0
    let camera = rayCameraOf(cull, 1, 1)
    let wasFrozen = false
    let lastGuessS = Number.NEGATIVE_INFINITY
    let settledS = Number.NaN
    let disagree = -1
    let checkStarted = false
    const measured = { noise: 0, cutOff: 0 }
    let measuredSamples = -1
    let measuring = false
    let restFrames = 0

    // ----- Script's side: the chosen pixel's paths, as lines -----
    const path = createTracedPath()
    const hit = createWalkHit()
    /** Per path: how many points, its color, then the points (xyz each), the eye first. */
    const PATH_FLOATS = 2 + (PATH_MAX_BOUNCES + 3) * 3
    const lines = new Float32Array(PATHS_SHOWN * PATH_FLOATS)
    let lineCount = 0
    let linesFor = -1
    let redPaths = 0
    const projected = new Vector3()

    const drawPaths = (bounces: number): void => {
        const px = Math.floor((chosen[0] ?? 0) * camera.widthPx)
        const py = Math.floor((chosen[1] ?? 0) * camera.heightPx)
        const newest = tracer.samples
        lineCount = 0
        redPaths = 0
        for (let sample = Math.max(0, newest - PATHS_SHOWN); sample < newest; sample++) {
            tracePath(town.tree, boxes.albedo, camera, px, py, sample, bounces, settings, tracer.guesses, path)
            const at = lineCount * PATH_FLOATS
            lines.set(camera.eye, at + 2)
            lines.set(path.points.subarray(0, path.hits * 3), at + 5)
            let points = path.hits + 1
            if (path.escaped) {
                // The last ray left for the sky: a stub of it, from the last landing or from the eye.
                const from = at + 2 + (points - 1) * 3
                const [dx = 0, dy = 0, dz = 0] = path.away
                const scale = SKY_RAY_M / Math.hypot(dx, dy, dz)
                lines[from + 3] = (lines[from] ?? 0) + dx * scale
                lines[from + 4] = (lines[from + 1] ?? 0) + dy * scale
                lines[from + 5] = (lines[from + 2] ?? 0) + dz * scale
                points += 1
            }
            lines[at] = points
            lines[at + 1] = toHex(path.light)
            redPaths += (path.light[0] ?? 0) > (path.light[1] ?? 0) * 2.5 && (path.light[0] ?? 0) > 0.01 ? 1 : 0
            lineCount += 1
        }
        linesFor = newest
    }

    /** The capture's check (track rule 4): the boxes each pixel's first path landed on, and what the sun said. */
    const check = async (bounces: number): Promise<void> => {
        const probe = new TraceFrame('a-thousand-guesses-check', town.material)
        const checked = camera
        tracer.code(renderer, probe, checked, settings, bounces, 0)
        const bytes = await probe.read(renderer)
        probe.dispose()
        let differ = 0
        for (let py = 0; py < checked.heightPx; py++) {
            for (let px = 0; px < checked.widthPx; px++) {
                tracePath(town.tree, boxes.albedo, checked, px, py, 0, bounces, settings, tracer.guesses, path)
                const at = (py * checked.widthPx + px) * 4
                const second = path.hits > 1 ? (path.box[1] ?? 0) + 1 : 0
                const first = path.hits > 0 ? ((path.box[0] ?? 0) + 1) % 256 : 0
                const flag = (path.lit[0] ?? 0) * Number(path.hits > 0) + 2 * (path.lit[1] ?? 0) * Number(path.hits > 1)
                const same =
                    (bytes[at] ?? 0) + (bytes[at + 1] ?? 0) * 256 === second &&
                    (bytes[at + 2] ?? 0) === first &&
                    (bytes[at + 3] ?? 0) === flag + 16 * Math.min(15, path.ranOut)
                differ += same ? 0 : 1
            }
        }
        disagree = differ
    }
    const measure = async (samples: number): Promise<void> => {
        measuring = true
        await tracer.noise(renderer, measured)
        measuredSamples = samples
        measuring = false
    }

    return {
        update() {
            // Nothing is simulated: the town stands still, and only the guesses add up.
        },

        frame(dtS) {
            const { intents } = ctx
            const watching = frozen.value
            const bounces = Number(bounceChoice.value)
            settings.maxSteps = stepLimit.value
            const controls = bounces + settings.maxSteps * 10 + (averaging.value ? 0 : 1e5)

            // ----- Cameras -----
            if (watching && !wasFrozen) {
                // A link can open already frozen: the camera still has to be where the player had it.
                player.update(intents, 0)
                player.apply(cull)
                if (!observerPlaced) {
                    observer.yawRad = player.yawRad + 0.9
                    observer.target.copy(cull.position).lerp(player.target, 0.55)
                    observer.target.y = 1
                }
                observerPlaced = false
                observer.glideFrom(cull)
                if (ctx.mode !== 'exhibit') {
                    observer.settle()
                }
            }
            wasFrozen = watching
            gfx.cameras.frozen = watching
            if (watching) {
                observer.update(intents, dtS)
                observer.apply(gfx.cameras.observer)
            } else {
                player.yawRad += turnRadPerS * dtS
                player.update(intents, dtS)
                player.apply(cull)
            }
            gfx.view.observerFogNearM = 5000
            gfx.view.observerFogFarM = 9000
            gfx.cameras.update()
            view.hold(cull, gfx.cameras.observer, watching)

            // ----- How big a picture: a guess costs two rays for each surface a path may land on (D80) -----
            const canvas = renderer.domElement
            const raysAPixel = 2 * (bounces + 1)
            traceSize(canvas.width, canvas.height, raysAPixel, budgetRays, size)

            // ----- Has anything a path depends on changed? Then the average starts again -----
            const pose = cull.matrixWorld.elements
            let moved = size.widthPx !== tracedWidth || controls !== tracedControls
            for (let i = 0; i < 16 && !moved; i++) {
                moved = tracedPose[i] !== Math.fround(pose[i] ?? 0)
            }
            if (moved) {
                tracedPose.set(pose)
                tracedWidth = size.widthPx
                tracedControls = controls
                camera = rayCameraOf(cull, size.widthPx, size.heightPx)
                tracer.reset()
                lastGuessS = Number.NEGATIVE_INFINITY
                settledS = Number.NaN
            }

            // ----- One more guess for every pixel, unless the picture has settled -----
            const lastOnly = !averaging.value
            const limit = lastOnly && !still ? Number.POSITIVE_INFINITY : untilSamples
            const waiting = lastOnly && calm && ctx.clock.timeS - lastGuessS < CALM_GUESS_S
            let raysNow = 0
            if (tracer.samples < limit && !waiting) {
                lastGuessS = ctx.clock.timeS
                gfx.passes.begin('rays')
                tracer.trace(renderer, camera, settings, bounces, lastOnly)
                tracer.show(renderer, view.picture, lastOnly)
                gfx.passes.end()
                raysNow += size.widthPx * size.heightPx * raysAPixel
            } else if (Number.isNaN(settledS)) {
                settledS = ctx.clock.timeS
            }
            restFrames = raysNow === 0 ? restFrames + 1 : 0
            const samples = tracer.samples
            if (!measuring && measuredSamples !== samples && samples > 1) {
                void measure(samples)
            }
            // The gallery card: once settled and looked at, look from somewhere else and start again.
            if (hero && !watching && ctx.clock.timeS - settledS > HERO_HOLD_S) {
                player.yawRad += HERO_TURN_RAD
            }

            // ----- The observer's view of the town, traced when the observer moves -----
            if (watching) {
                const from = gfx.cameras.observer.matrixWorld.elements
                let turned = size.widthPx !== overWidth
                for (let i = 0; i < 16 && !turned; i++) {
                    turned = overPose[i] !== Math.fround(from[i] ?? 0)
                }
                if (turned) {
                    overPose.set(from)
                    overWidth = size.widthPx
                    town.rays.setCamera(rayCameraOf(gfx.cameras.observer, size.widthPx, size.heightPx))
                    town.rays.setSun(settings)
                    gfx.passes.begin('rays')
                    view.overview.draw(renderer, size.widthPx, size.heightPx)
                    gfx.passes.end()
                    raysNow += size.widthPx * size.heightPx * 2
                }
            }
            if (still && !checkStarted && samples >= limit) {
                checkStarted = true
                void check(bounces)
            }

            // ----- A tap picks the pixel whose paths are shown -----
            if (intents.tapCount > 0 && ctx.mode === 'exhibit') {
                const tapX = intents.tapX / canvas.clientWidth
                const tapY = intents.tapY / canvas.clientHeight
                if (watching) {
                    // From outside: the place in the town under the tap, and the pixel that sees that place.
                    const eye = rayCameraOf(gfx.cameras.observer, canvas.clientWidth, canvas.clientHeight)
                    const u = tapX * 2 - 1
                    const v = 1 - tapY * 2
                    const dx = eye.forward[0] + eye.right[0] * u + eye.up[0] * v
                    const dy = eye.forward[1] + eye.right[1] * u + eye.up[1] * v
                    const dz = eye.forward[2] + eye.right[2] * u + eye.up[2] * v
                    const [ex, ey, ez] = eye.eye
                    if (walkRay(town.tree, ex, ey, ez, dx, dy, dz, 1e9, false, WALK_MAX_STEPS, hit)) {
                        projected.set(ex + dx * hit.t, ey + dy * hit.t, ez + dz * hit.t).project(cull)
                        if (Math.abs(projected.x) < 1 && Math.abs(projected.y) < 1 && projected.z < 1) {
                            chosen[0] = projected.x * 0.5 + 0.5
                            chosen[1] = 0.5 - projected.y * 0.5
                            linesFor = -1
                        }
                    }
                } else {
                    chosen[0] = Math.min(0.999, tapX)
                    chosen[1] = Math.min(0.999, tapY)
                    linesFor = -1
                }
            }
            if (linesFor !== samples || moved) {
                drawPaths(bounces)
            }

            // ----- The observer's view: the camera as an object, and the chosen pixel's last paths -----
            if (watching) {
                const draw = gfx.debugObserver
                const [ex, ey, ez] = camera.eye
                for (let corner = 0; corner < 4; corner++) {
                    const u = corner === 0 || corner === 3 ? -1 : 1
                    const v = corner < 2 ? -1 : 1
                    const nextU = corner === 0 || corner === 1 ? 1 : -1
                    const nextV = corner === 1 || corner === 2 ? 1 : -1
                    const cx = onScreen(camera, 0, u, v)
                    const cy = onScreen(camera, 1, u, v)
                    const cz = onScreen(camera, 2, u, v)
                    draw.line(ex, ey, ez, cx, cy, cz, PALETTE.frustum.hex)
                    draw.line(
                        cx,
                        cy,
                        cz,
                        onScreen(camera, 0, nextU, nextV),
                        onScreen(camera, 1, nextU, nextV),
                        onScreen(camera, 2, nextU, nextV),
                        PALETTE.frustum.hex,
                    )
                }
                // Each path a bent line in the color of the light it brought back; dark and dashed if none.
                for (let n = 0; n < lineCount; n++) {
                    const at = n * PATH_FLOATS
                    const hex = lines[at + 1] ?? 0
                    for (let p = 0; p + 1 < (lines[at] ?? 0); p++) {
                        const from = at + 2 + p * 3
                        draw.line(
                            lines[from] ?? 0,
                            lines[from + 1] ?? 0,
                            lines[from + 2] ?? 0,
                            lines[from + 3] ?? 0,
                            lines[from + 4] ?? 0,
                            lines[from + 5] ?? 0,
                            hex,
                            hex === DARK_HEX,
                        )
                    }
                }
            }

            // ----- HUD -----
            samplesHud.set(samples)
            raysHud.set(raysNow)
            perPixelHud.set(raysAPixel)
            noiseHud.set(measured.noise * 100)
            cutHud.set(measured.cutOff * 100)
            redHud.set(redPaths)
            disagreeHud?.set(Math.max(0, disagree))
        },

        shotReady() {
            // A capture waits for its count of guesses, the noise read back, the check, and the HUD's text to
            // catch up (it is written every tenth frame); a clip for a picture.
            return still ? restFrames > 12 && measuredSamples >= untilSamples && disagree >= 0 : tracer.samples > 0
        },

        dispose() {
            view.dispose()
            tracer.dispose()
            town.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('a-thousand-guesses'),
    shots: {
        // The hook, 64 guesses in: 240 by 135 pixels (D78), four rays each a guess.
        hook: { query: 'until=64&budget=129600', frames: 12 },
        // The same view after four guesses: grain.
        grain: { query: 'until=4&budget=129600', frames: 12 },
        // The reveal: the camera from outside, and one pixel's last 64 paths standing in the town.
        observer: { query: 'freeze=1&until=64&budget=129600', frames: 12 },
        // Break it: only the last guess is kept. The noise is what one guess has, however long it runs.
        last: { query: 'average=0&until=16&budget=129600', frames: 12 },
        // The second break-it: no bounces. What the sun does not reach is black, as in E5.4 with Bounce off.
        direct: { query: 'bounces=0&until=16&budget=129600', frames: 12 },
        // Play: four bounces, ten rays a guess, so fewer pixels.
        far: { query: 'bounces=4&until=16&budget=129600', frames: 12 },
        // The hook again, for the capture to run on WebGPU: the same check against script on the other backend.
        webgpu: { query: 'until=16&budget=129600', frames: 12 },
        // Track rule 3: a walk given too few steps is cut off, counted and hatched.
        cut: { query: 'steps=24&until=4&budget=129600', frames: 12 },
        // The device pass's state: the camera turns, so every frame traces, at the budget's own size (D80).
        // No capture holds it: it never settles.
        moving: { query: 'turn=0.1', frames: 12 },
    },
    clip: {
        query: 'budget=32400',
        beats: [
            { atS: 4.5, query: 'average=0', label: 'Only the last guess' },
            { atS: 6.5, query: 'average=1&freeze=1', label: "Freeze: one pixel's paths" },
        ],
        seconds: 10,
    },
    mount,
})
