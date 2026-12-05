import { Vector3 } from 'three'

import {
    BOUNCE_LIGHT,
    PALETTE,
    RAYS_PER_FRAME,
    WALK_ENTERED,
    WALK_HIT,
    WALK_MAX_STEPS,
    createLitPixel,
    duskColor,
    duskSky,
    sunSettings,
    traceLit,
    traceSize,
} from '@cutaway/core'
import type { RayCamera, TraceSize } from '@cutaway/core'
import {
    CODE_TESTS,
    OrbitRig,
    RayTown,
    TRACE_SCREEN_M,
    TraceFrame,
    fetchProbeManifest,
    rayCameraOf,
} from '@cutaway/gfx'
import { catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { buildView, townBoxes } from './scene.ts'
import { askEveryBox, createAsked, walk } from './technique.ts'
import type { Ray } from './technique.ts'

/** Rays walked in script each time the picture is traced, for the HUD's numbers: a grid this many across and down. */
const SAMPLE_ACROSS = 32
const SAMPLE_DOWN = 18
/** Rays the observer draws: a coarser grid. */
const RAYS_ACROSS = 12
const RAYS_DOWN = 7
/** A ray that found only sky is drawn this long. */
const SKY_RAY_M = 40
/** The lit ray's walk is shown this many boxes a second, then held this long before it starts again. */
const WALK_BOXES_PER_S = 10
const WALK_HOLD_S = 3
/** The break-it strip: one column of the picture in this many, and never fewer than two. */
const STRIP_ONE_IN = 160

function toByte(value: number): number {
    return Math.round(Math.min(1, Math.max(0, value)) ** (1 / 2.2) * 255)
}

/** The color a ray found, as the hex its line is drawn in: the same hue, as bright as it goes. */
function toHex(color: Float32Array): number {
    const r = color[0] ?? 0
    const g = color[1] ?? 0
    const b = color[2] ?? 0
    const gain = 1 / Math.max(r, g, b, 1e-3)
    return toByte(r * gain) * 65_536 + toByte(g * gain) * 256 + toByte(b * gain)
}

/** A point on the camera's screen, one coordinate of it: (su, sv) runs -1 to 1 across and up. */
function onScreen(camera: RayCamera, k: 0 | 1 | 2, su: number, sv: number): number {
    return camera.eye[k] + TRACE_SCREEN_M * (camera.forward[k] + camera.right[k] * su + camera.up[k] * sv)
}

/** The ray through the middle of pixel (px, py), made as the shader makes it. */
function pixelRay(camera: RayCamera, px: number, py: number, ray: Ray): void {
    const f = Math.fround
    const u = f(f(f(px + 0.5) * f(2 / camera.widthPx)) - 1)
    const v = f(1 - f(f(py + 0.5) * f(2 / camera.heightPx)))
    ray.ox = camera.eye[0]
    ray.oy = camera.eye[1]
    ray.oz = camera.eye[2]
    ray.dx = f(f(camera.forward[0] + f(camera.right[0] * u)) + f(camera.up[0] * v))
    ray.dy = f(f(camera.forward[1] + f(camera.right[1] * u)) + f(camera.up[1] * v))
    ray.dz = f(f(camera.forward[2] + f(camera.right[2] * u)) + f(camera.up[2] * v))
}

async function mount(ctx: ExhibitContext): Promise<ExhibitInstance> {
    const { gfx, panel, hud } = ctx
    const { renderer } = gfx
    const still = ctx.mode === 'shot'
    const manifest = await fetchProbeManifest(ctx.assetsUrl, ctx.signal)

    // ----- Controls -----
    const frozen = panel.toggle({ id: 'freeze', label: 'Freeze', value: false, primary: true })
    const usesTree = panel.toggle({ id: 'tree', label: 'Use the tree', value: true, primary: true, breakIt: true })
    const townSize = panel.choice({
        id: 'n',
        label: 'Objects in the town',
        value: '50000',
        options: [
            { value: '1000', label: '1,000' },
            { value: '10000', label: '10,000' },
            { value: '50000', label: '50,000' },
            { value: '100000', label: '100,000' },
        ],
    })
    const stepLimit = panel.slider({
        id: 'steps',
        label: 'Steps a walk may take',
        min: 16,
        max: WALK_MAX_STEPS,
        step: 16,
        value: WALK_MAX_STEPS,
    })
    // Rays a frame the trace may spend (D80). A capture's software renderer is given far fewer (D78).
    ctx.params.register({ kind: 'number', id: 'budget', value: RAYS_PER_FRAME, min: 1, max: 4_000_000, step: 1 })
    const budgetRays = ctx.params.number('budget')
    // The device pass's state, `moving`: the camera turns this fast, in radians a second, so every frame traces.
    ctx.params.register({ kind: 'number', id: 'turn', value: 0, min: -1, max: 1, step: 0.01 })
    const turnRadPerS = ctx.params.number('turn')

    // ----- The world: E2.2's town as boxes in a tree, and the two pictures of it -----
    const settings = sunSettings(BOUNCE_LIGHT.sun)
    settings.shadowRays = 0
    let objects = Number(townSize.value)
    let boxes = townBoxes(gfx.artKit, manifest, ctx.seed, objects)
    let town = new RayTown('twenty-questions', boxes, settings, true)
    const { view, screen } = buildView(gfx.scene, gfx.stage, town.material)

    // ----- Cameras: one on a rooftop near the middle, and the observer that looks at it looking -----
    const narrow = Math.max(1, 1.15 / gfx.aspect)
    const player = new OrbitRig()
    player.target.set(0, 1, 0)
    player.distanceM = 20 * narrow ** 0.5
    player.pitchRad = 0.52
    player.yawRad = 0.75
    player.minDistanceM = 6
    player.maxDistanceM = 120
    player.minPitchRad = 0.08
    player.maxPitchRad = 1.3
    player.autoRotateRadPerS = still ? 0 : 0.06
    ctx.bindPose(
        'cam',
        6,
        () => player.getPose(),
        (pose) => {
            player.setPose(pose)
            player.autoRotateRadPerS = 0
        },
    )
    const observer = new OrbitRig()
    observer.panEnabled = false
    observer.minDistanceM = 10
    observer.maxDistanceM = 400
    observer.minPitchRad = 0.1
    observer.distanceM = 46 * narrow ** 0.6
    observer.pitchRad = 0.5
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
    cull.far = 4000
    cull.updateProjectionMatrix()
    gfx.view.fogNearM = 5000
    gfx.view.fogFarM = 9000
    gfx.view.insetCaption = 'the picture'
    gfx.stage.islandRadiusM.value = 0

    // The ray that is lit: a place on the picture, across and down, each 0 to 1. In the link.
    const lit = [0.5, 0.6]
    ctx.bindPose(
        'ray',
        2,
        () => lit,
        ([across = 0.5, down = 0.5]) => {
            lit[0] = Math.min(0.999, Math.max(0, across))
            lit[1] = Math.min(0.999, Math.max(0, down))
        },
    )

    // ----- HUD -----
    const testsHud = hud.headline('box tests a ray')
    const boxesHud = hud.counter('boxes', 'boxes in the town')
    const raysHud = hud.counter('rays', 'rays this frame')
    const stripHud = hud.counter('strip', 'tests a ray in the strip')
    const cutHud = hud.counter('cutOff', `walks cut off, of ${SAMPLE_ACROSS * SAMPLE_DOWN}`)
    const disagreeHud = still ? hud.counter('disagree', 'pixels unlike script') : null

    ctx.lesson.setSteps(
        createLesson({
            lensOn: () => ctx.lens.mode.value !== 'off',
            frozen: () => frozen.value,
            usesTree: () => usesTree.value,
        }),
    )

    // ----- What was traced last, so that a frame in which nothing changed traces nothing (track rule 2) -----
    const size: TraceSize = { widthPx: 1, heightPx: 1 }
    const tracedPose = new Float32Array(16).fill(Number.NaN)
    const overPose = new Float32Array(16).fill(Number.NaN)
    /** Bumped by anything but a camera that changes what a ray finds or how the picture is made. */
    let version = 0
    let tracedVersion = -1
    let overVersion = -1
    let tracedWidth = 0
    let overWidth = 0
    let camera = rayCameraOf(cull, 1, 1)
    let stripLow = -1
    let stripHigh = -1
    let lastRays = 0
    let stillFrames = 0
    let wasFrozen = false
    let touched = false
    let disagree = -1
    let meanTests = 0
    let cutOff = 0
    let lastTree = usesTree.value
    let lastSteps = stepLimit.value

    // ----- Script's side: the numbers on the HUD, the rays the observer draws, and the lit ray's walk -----
    const ray: Ray = { ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: -1 }
    const asked = createAsked()
    const pixel = createLitPixel()
    const color = new Float32Array(3)
    const rayEnds = new Float32Array(RAYS_ACROSS * RAYS_DOWN * 4)
    const walkLog = new Int32Array(WALK_MAX_STEPS)
    let walkSteps = 0
    let walkFrom = 0
    const litEnd = new Float32Array(3)
    const projected = new Vector3()

    const sample = (): void => {
        let tests = 0
        cutOff = 0
        for (let n = 0; n < SAMPLE_ACROSS * SAMPLE_DOWN; n++) {
            const px = Math.floor((((n % SAMPLE_ACROSS) + 0.5) * camera.widthPx) / SAMPLE_ACROSS)
            const py = Math.floor(((Math.floor(n / SAMPLE_ACROSS) + 0.5) * camera.heightPx) / SAMPLE_DOWN)
            pixelRay(camera, px, py, ray)
            walk(town.tree, ray, settings.maxSteps, asked)
            tests += asked.tests
            cutOff += asked.cutOff ? 1 : 0
        }
        meanTests = tests / (SAMPLE_ACROSS * SAMPLE_DOWN)
        for (let n = 0; n < RAYS_ACROSS * RAYS_DOWN; n++) {
            const px = Math.floor((((n % RAYS_ACROSS) + 0.5) * camera.widthPx) / RAYS_ACROSS)
            const py = Math.floor(((Math.floor(n / RAYS_ACROSS) + 0.5) * camera.heightPx) / RAYS_DOWN)
            traceLit(town.tree, camera, px, py, settings, pixel)
            const [dx = 0, dy = 0, dz = 0] = pixel.direction
            let t = pixel.t
            if (pixel.box === -1) {
                t = SKY_RAY_M / Math.hypot(dx, dy, dz)
                duskSky(pixel.direction, color)
            } else {
                duskColor(boxes.albedo, pixel.box, pixel.normal, settings.sun, 1, color)
            }
            rayEnds.set([camera.eye[0] + dx * t, camera.eye[1] + dy * t, camera.eye[2] + dz * t, toHex(color)], n * 4)
        }
    }
    const walkLitRay = (): void => {
        const px = Math.floor((lit[0] ?? 0) * camera.widthPx)
        const py = Math.floor((lit[1] ?? 0) * camera.heightPx)
        traceLit(town.tree, camera, px, py, settings, pixel, walkLog)
        walkSteps = pixel.firstTests
        walkFrom = ctx.clock.timeS
        const [dx = 0, dy = 0, dz = 0] = pixel.direction
        const t = pixel.box === -1 ? SKY_RAY_M / Math.hypot(dx, dy, dz) : pixel.t
        litEnd.set([camera.eye[0] + dx * t, camera.eye[1] + dy * t, camera.eye[2] + dz * t])
    }

    /** The capture's check (track rule 4): the box and the test count of every pixel, by shader and by script. */
    const check = async (): Promise<void> => {
        const probe = new TraceFrame('twenty-questions-check', town.material)
        const checked = camera
        town.rays.setCamera(checked)
        town.rays.showCode.value = 1
        town.rays.codeFlag.value = CODE_TESTS
        probe.draw(renderer, checked.widthPx, checked.heightPx)
        town.rays.showCode.value = 0
        const bytes = await probe.read(renderer)
        probe.dispose()
        let differ = 0
        for (let py = 0; py < checked.heightPx; py++) {
            for (let px = 0; px < checked.widthPx; px++) {
                pixelRay(checked, px, py, ray)
                if (px >= stripLow && px < stripHigh) {
                    askEveryBox(town.tree, ray, asked)
                } else {
                    walk(town.tree, ray, settings.maxSteps, asked)
                }
                const at = (py * checked.widthPx + px) * 4
                const found = (bytes[at] ?? 0) + (bytes[at + 1] ?? 0) * 256 + (bytes[at + 2] ?? 0) * 65_536 - 1
                const same = found === asked.box && (bytes[at + 3] ?? 0) === Math.min(255, asked.tests)
                differ += same ? 0 : 1
            }
        }
        disagree = differ
    }
    let checkStarted = false

    return {
        update() {
            // Nothing is simulated: the town stands still, and only the question is asked again.
        },

        frame(dtS) {
            const { intents } = ctx
            touched ||= intents.touched
            const watching = frozen.value

            // ----- The town's size is a new town, and a new tree -----
            if (Number(townSize.value) !== objects) {
                objects = Number(townSize.value)
                town.dispose()
                boxes = townBoxes(gfx.artKit, manifest, ctx.seed, objects)
                town = new RayTown('twenty-questions', boxes, settings, true)
                version += 1
            }
            if (lastTree !== usesTree.value || lastSteps !== stepLimit.value) {
                lastTree = usesTree.value
                lastSteps = stepLimit.value
                version += 1
            }
            settings.maxSteps = stepLimit.value

            // ----- Cameras -----
            if (watching && !wasFrozen) {
                // A link can open already frozen: the camera still has to be where the player had it.
                player.update(intents, 0)
                player.apply(cull)
                if (!observerPlaced) {
                    // Stand to one side, looking at the middle of the rays.
                    observer.yawRad = player.yawRad + 1.1
                    observer.target.copy(cull.position).lerp(player.target, 0.45)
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
                observer.autoRotateRadPerS = ctx.mode === 'hero' ? 0.05 : 0
                observer.update(intents, dtS)
                observer.apply(gfx.cameras.observer)
            } else {
                // The hook turns by itself until the viewer touches it; then it holds still, and so do the rays.
                if (touched) {
                    player.autoRotateRadPerS = 0
                }
                player.yawRad += turnRadPerS * dtS
                player.update(intents, dtS)
                player.apply(cull)
            }
            gfx.view.observerFogNearM = 5000
            gfx.view.observerFogFarM = 9000
            gfx.cameras.update()
            view.hold(cull, gfx.cameras.observer, watching)

            // ----- How big a picture: the canvas's shape, inside the ray budget -----
            const canvas = renderer.domElement
            traceSize(canvas.width, canvas.height, 1, budgetRays, size)

            // ----- Trace the camera's picture, if anything a ray depends on has changed -----
            const pose = cull.matrixWorld.elements
            let moved = size.widthPx !== tracedWidth || version !== tracedVersion
            for (let i = 0; i < 16 && !moved; i++) {
                moved = tracedPose[i] !== Math.fround(pose[i] ?? 0)
            }
            let raysNow = 0
            if (moved) {
                tracedPose.set(pose)
                tracedWidth = size.widthPx
                tracedVersion = version
                camera = rayCameraOf(cull, size.widthPx, size.heightPx)
                const stripPx = Math.max(2, Math.round(size.widthPx / STRIP_ONE_IN))
                stripLow = usesTree.value ? -1 : Math.floor(size.widthPx / 2) - (stripPx >> 1)
                stripHigh = usesTree.value ? -1 : stripLow + stripPx
                town.rays.setCamera(camera)
                town.rays.setSun(settings)
                town.rays.strip.value.x = stripLow
                town.rays.strip.value.y = stripHigh
                screen.strip.value.set(stripLow / size.widthPx, stripHigh / size.widthPx)
                gfx.passes.begin('rays')
                view.picture.draw(renderer, size.widthPx, size.heightPx, town.material)
                gfx.passes.end()
                raysNow += size.widthPx * size.heightPx
                lastRays = raysNow
                sample()
                walkLitRay()
            }

            // ----- And the observer's, which is the same town asked from outside -----
            if (watching) {
                const from = gfx.cameras.observer.matrixWorld.elements
                let turned = size.widthPx !== overWidth || version !== overVersion
                for (let i = 0; i < 16 && !turned; i++) {
                    turned = overPose[i] !== Math.fround(from[i] ?? 0)
                }
                if (turned) {
                    overPose.set(from)
                    overWidth = size.widthPx
                    overVersion = version
                    town.rays.setCamera(rayCameraOf(gfx.cameras.observer, size.widthPx, size.heightPx))
                    town.rays.setSun(settings)
                    town.rays.strip.value.x = -1
                    town.rays.strip.value.y = -1
                    gfx.passes.begin('rays')
                    view.overview.draw(renderer, size.widthPx, size.heightPx, town.material)
                    gfx.passes.end()
                    raysNow += size.widthPx * size.heightPx
                }
            }
            stillFrames = raysNow === 0 ? stillFrames + 1 : 0
            if (still && !checkStarted && stillFrames > 2) {
                checkStarted = true
                void check()
            }

            // ----- A tap picks the ray to light -----
            if (intents.tapCount > 0 && ctx.mode === 'exhibit') {
                const tapX = intents.tapX / canvas.clientWidth
                const tapY = intents.tapY / canvas.clientHeight
                if (watching) {
                    // From outside: the drawn ray whose end is nearest the tap on screen.
                    let nearest = Infinity
                    for (let n = 0; n < RAYS_ACROSS * RAYS_DOWN; n++) {
                        projected.set(rayEnds[n * 4] ?? 0, rayEnds[n * 4 + 1] ?? 0, rayEnds[n * 4 + 2] ?? 0)
                        projected.project(gfx.cameras.observer)
                        const d = Math.hypot(projected.x * 0.5 + 0.5 - tapX, 0.5 - projected.y * 0.5 - tapY)
                        if (d < nearest) {
                            nearest = d
                            lit[0] = ((n % RAYS_ACROSS) + 0.5) / RAYS_ACROSS
                            lit[1] = (Math.floor(n / RAYS_ACROSS) + 0.5) / RAYS_DOWN
                        }
                    }
                } else {
                    lit[0] = Math.min(0.999, tapX)
                    lit[1] = Math.min(0.999, tapY)
                }
                walkLitRay()
            }

            // ----- The observer's view: the camera, its screen, its rays, and one ray's walk -----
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
                for (let n = 0; n < RAYS_ACROSS * RAYS_DOWN; n++) {
                    draw.line(
                        ex,
                        ey,
                        ez,
                        rayEnds[n * 4] ?? 0,
                        rayEnds[n * 4 + 1] ?? 0,
                        rayEnds[n * 4 + 2] ?? 0,
                        rayEnds[n * 4 + 3] ?? 0,
                    )
                }
                // The lit ray's boxes, in the order it asked them: a box it went inside yellow, a box it missed
                // red and dashed, a box it stopped on green. A capture shows the whole walk at once.
                const sinceS = (ctx.clock.timeS - walkFrom) % (walkSteps / WALK_BOXES_PER_S + WALK_HOLD_S)
                const shown = still ? walkSteps : Math.min(walkSteps, Math.floor(sinceS * WALK_BOXES_PER_S) + 1)
                draw.line(ex, ey, ez, litEnd[0] ?? 0, litEnd[1] ?? 0, litEnd[2] ?? 0, 0xffffff)
                const { bounds } = town.tree
                for (let step = 0; step < shown; step++) {
                    const entry = walkLog[step] ?? 0
                    const b = (entry >> 2) * 6
                    const outcome = entry % 4
                    const swatch =
                        outcome === WALK_HIT
                            ? PALETTE.nodeAccepted
                            : outcome === WALK_ENTERED
                              ? PALETTE.nodeSplit
                              : PALETTE.nodeRejected
                    draw.box(
                        bounds[b] ?? 0,
                        bounds[b + 1] ?? 0,
                        bounds[b + 2] ?? 0,
                        bounds[b + 3] ?? 0,
                        bounds[b + 4] ?? 0,
                        bounds[b + 5] ?? 0,
                        swatch.hex,
                        outcome !== WALK_HIT && outcome !== WALK_ENTERED,
                    )
                }
            }

            // ----- HUD -----
            testsHud.set(Math.round(meanTests))
            boxesHud.set(boxes.count)
            raysHud.set(raysNow)
            stripHud.set(usesTree.value ? 0 : boxes.count)
            cutHud.set(cutOff)
            disagreeHud?.set(Math.max(0, disagree))
        },

        shotReady() {
            // A capture waits for the picture to settle and be checked; a clip only for the first picture.
            return still && turnRadPerS === 0 ? stillFrames > 4 && disagree >= 0 : lastRays > 0
        },

        dispose() {
            view.dispose()
            town.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('twenty-questions'),
    shots: {
        // The hook: 50,000 objects, a ray for every pixel of a 480 by 270 picture (D78), walked through the tree.
        hook: { query: 'budget=129600', frames: 12 },
        // The Lens: box tests a pixel, cool to hot.
        heat: { query: 'lens=full&budget=129600', frames: 12 },
        // The reveal: the camera from outside, its rays, and one ray's walk through the boxes.
        observer: { query: 'freeze=1&budget=129600', frames: 12 },
        // Break it: every box for every ray, in one strip. A smaller town, or the software renderer takes minutes.
        broken: { query: 'tree=0&n=10000&lens=full&budget=129600', frames: 12 },
        // Play: a thousand objects and a hundred thousand.
        small: { query: 'n=1000&budget=129600', frames: 12 },
        large: { query: 'n=100000&budget=129600', frames: 12 },
        // The hook again, for the capture to run on WebGPU: the same check against script on the other backend.
        webgpu: { query: 'budget=129600', frames: 12 },
        // Track rule 3: a walk given too few steps is cut off, counted and hatched.
        cut: { query: 'steps=48&budget=129600', frames: 12 },
        // The device pass's state: the camera turns, so every frame traces, at the budget's own size (D80).
        // No capture holds it: it never settles.
        moving: { query: 'turn=0.1', frames: 12 },
    },
    clip: {
        query: 'budget=32400',
        beats: [
            { atS: 2.6, query: 'lens=full', label: 'Lens: box tests a pixel' },
            { atS: 5, query: 'lens=off&freeze=1', label: 'Freeze: one ray, box by box' },
        ],
        seconds: 9,
    },
    mount,
})
