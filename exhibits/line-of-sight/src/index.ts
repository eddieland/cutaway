import { Vector3 } from 'three'

import {
    BOUNCE_GROUND_ALBEDO,
    BOUNCE_LIGHT,
    MAX_SHADOW_RAYS,
    PALETTE,
    RAYS_PER_FRAME,
    WALK_ENTERED,
    WALK_HIT,
    WALK_MAX_STEPS,
    createLitPixel,
    createWalkHit,
    duskColor,
    duskSky,
    sunSettings,
    traceLit,
    traceSize,
    walkRay,
} from '@cutaway/core'
import type { RayCamera, TraceSize } from '@cutaway/core'
import {
    CODE_LIT,
    OrbitRig,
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
import { askTheSun, createLanding, createSunAnswer, land } from './technique.ts'

/** Pixels traced in script each time the picture is, for the HUD's numbers: a grid this many across and down. */
const SAMPLE_ACROSS = 32
const SAMPLE_DOWN = 18
/** Rays the observer draws: a coarser grid, each with its rays to the sun, two at most. */
const RAYS_ACROSS = 10
const RAYS_DOWN = 6
const SUN_RAYS_DRAWN = 2
/** A first ray that found only sky is drawn this long, and a ray that reached the sun this long. */
const SKY_RAY_M = 30
const SUN_RAY_M = 5
/** The lit ray's walk is shown this many boxes a second, then held this long before it starts again. */
const WALK_BOXES_PER_S = 10
const WALK_HOLD_S = 3
/** A ray that reached the sun is drawn in the sun's own color. */
const SUN_HEX = 0xffd08a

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

async function mount(ctx: ExhibitContext): Promise<ExhibitInstance> {
    const { gfx, panel, hud } = ctx
    const { renderer } = gfx
    const still = ctx.mode === 'shot'

    // ----- Controls: the reveal, the two break-it switches, and the two things to play with -----
    const frozen = panel.toggle({ id: 'freeze', label: 'Freeze', value: false, primary: true })
    const secondRay = panel.toggle({ id: 'second', label: 'Second ray', value: true, primary: true, breakIt: true })
    const offSurface = panel.toggle({ id: 'off', label: 'Off the surface', value: true, breakIt: true })
    const sunWidth = panel.slider({
        id: 'sun',
        label: "The sun's width",
        min: 0,
        max: 0.2,
        step: 0.01,
        value: 0.06,
        primary: true,
    })
    const shadowRays = panel.choice({
        id: 'spp',
        label: 'Rays to the sun a pixel',
        value: '4',
        options: [
            { value: '1', label: '1' },
            { value: '2', label: '2' },
            { value: '4', label: '4' },
            { value: '8', label: '8' },
        ],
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

    // ----- The world: E5.4's town at dusk as boxes in a tree, the ground one more box -----
    const dusk = buildDuskTown(gfx.artKit, await fetchProbeManifest(ctx.assetsUrl, ctx.signal), ctx.seed)
    const { world } = dusk
    const boxes = groundedBoxes(world.min, world.max, world.albedo, world.count, BOUNCE_GROUND_ALBEDO)
    const settings = sunSettings(BOUNCE_LIGHT.sun)
    const town = new RayTown('line-of-sight', boxes, settings, false)
    const view = new TraceView('line-of-sight', gfx.scene, town.material, createScreenMaterial)

    // ----- Cameras: one that looks across the square, and the observer that looks at it looking -----
    const narrow = Math.max(1, 1.15 / gfx.aspect)
    const player = new OrbitRig()
    player.target.set(dusk.squareX, 1, dusk.squareZ)
    player.distanceM = 15 * narrow ** 0.6
    player.pitchRad = 0.42
    player.yawRad = 2.1
    player.minDistanceM = 4
    player.maxDistanceM = 60
    player.minPitchRad = 0.08
    player.maxPitchRad = 1.3
    player.panEnabled = false
    player.autoRotateRadPerS = still ? 0 : 0.07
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
    observer.minDistanceM = 8
    observer.maxDistanceM = 150
    observer.minPitchRad = 0.1
    observer.distanceM = 27 * narrow ** 0.6
    observer.pitchRad = 0.55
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

    // The ray that is lit: a place on the picture, across and down, each 0 to 1. In the link.
    const lit = [0.5, 0.62]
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
    const raysHud = hud.headline('rays this frame')
    const lastHud = hud.counter('lastRays', 'rays in the picture')
    const perPixelHud = hud.counter('perPixel', 'rays a pixel')
    const seenHud = hud.counter('sunSeen', 'rays that reached the sun', '%')
    const cutHud = hud.counter('cutOff', `walks cut off, of ${SAMPLE_ACROSS * SAMPLE_DOWN} pixels`)
    const disagreeHud = still ? hud.counter('disagree', 'pixels unlike script') : null

    ctx.lesson.setSteps(
        createLesson({
            frozen: () => frozen.value,
            secondRay: () => secondRay.value,
            offSurface: () => offSurface.value,
        }),
    )

    // ----- What was traced last, so that a frame in which nothing changed traces nothing (track rule 2) -----
    const size: TraceSize = { widthPx: 1, heightPx: 1 }
    const tracedPose = new Float32Array(16).fill(Number.NaN)
    const overPose = new Float32Array(16).fill(Number.NaN)
    /** What the controls say, as one number: when it changes, both pictures are stale. */
    let controls = Number.NaN
    let tracedControls = Number.NaN
    let overControls = Number.NaN
    let tracedWidth = 0
    let overWidth = 0
    let camera = rayCameraOf(cull, 1, 1)
    let lastRays = 0
    let stillFrames = 0
    let wasFrozen = false
    let touched = false
    let disagree = -1
    let sunSeenPct = 100
    let cutOff = 0

    // ----- Script's side: the HUD's numbers, the rays the observer draws, and the lit ray's walk -----
    const pixel = createLitPixel()
    const hit = createWalkHit()
    const landing = createLanding()
    const answer = createSunAnswer(MAX_SHADOW_RAYS)
    const color = new Float32Array(3)
    /** Per drawn first ray: where it ends (xyz) and its color; then whether it hit, and its pixel. */
    const rayEnds = new Float32Array(RAYS_ACROSS * RAYS_DOWN * 4)
    /** Per drawn ray to the sun: from (xyz), to (xyz), and 1 if it was stopped. */
    const sunLines = new Float32Array(RAYS_ACROSS * RAYS_DOWN * SUN_RAYS_DRAWN * 7)
    let sunLineCount = 0
    const walkLog = new Int32Array(WALK_MAX_STEPS)
    let walkSteps = 0
    let walkFrom = 0
    const litEnd = new Float32Array(3)
    const litSunLines = new Float32Array(MAX_SHADOW_RAYS * 7)
    let litSunCount = 0
    const projected = new Vector3()

    /** The rays to the sun of the pixel last traced into `pixel`, by `technique.ts`, as lines. Returns how many. */
    const sunLinesOf = (px: number, py: number, most: number, out: Float32Array, at: number): number => {
        if (pixel.box === -1) {
            return 0
        }
        const [dx = 0, dy = 0, dz = 0] = pixel.direction
        walkRay(town.tree, camera.eye[0], camera.eye[1], camera.eye[2], dx, dy, dz, 1e9, false, settings.maxSteps, hit)
        land(town.tree, hit.node, camera.eye, pixel.direction, hit.t, settings.offsetM, landing)
        askTheSun(town.tree, landing, px, py, settings, answer)
        const [sx = 0, sy = 0, sz = 0] = landing.start
        const count = Math.min(most, answer.asked)
        for (let ray = 0; ray < count; ray++) {
            const rx = answer.direction[ray * 3] ?? 0
            const ry = answer.direction[ray * 3 + 1] ?? 0
            const rz = answer.direction[ray * 3 + 2] ?? 0
            const stopped = (answer.blockedAt[ray] ?? -1) >= 0
            const t = stopped ? (answer.blockedAt[ray] ?? 0) : SUN_RAY_M / Math.hypot(rx, ry, rz)
            out.set([sx, sy, sz, sx + rx * t, sy + ry * t, sz + rz * t, stopped ? 1 : 0], (at + ray) * 7)
        }
        return count
    }

    const sample = (): void => {
        let seen = 0
        let asked = 0
        cutOff = 0
        for (let n = 0; n < SAMPLE_ACROSS * SAMPLE_DOWN; n++) {
            const px = Math.floor((((n % SAMPLE_ACROSS) + 0.5) * camera.widthPx) / SAMPLE_ACROSS)
            const py = Math.floor(((Math.floor(n / SAMPLE_ACROSS) + 0.5) * camera.heightPx) / SAMPLE_DOWN)
            traceLit(town.tree, camera, px, py, settings, pixel)
            seen += pixel.lit
            asked += pixel.box === -1 ? 0 : settings.shadowRays
            cutOff += pixel.ranOut
        }
        sunSeenPct = asked === 0 ? 100 : (100 * seen) / asked
        sunLineCount = 0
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
                const share = settings.shadowRays === 0 ? 1 : pixel.lit / settings.shadowRays
                duskColor(boxes.albedo, pixel.box, pixel.normal, settings.sun, share, color)
            }
            rayEnds.set([camera.eye[0] + dx * t, camera.eye[1] + dy * t, camera.eye[2] + dz * t, toHex(color)], n * 4)
            sunLineCount += sunLinesOf(px, py, SUN_RAYS_DRAWN, sunLines, sunLineCount)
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
        litSunCount = sunLinesOf(px, py, MAX_SHADOW_RAYS, litSunLines, 0)
    }

    /** The capture's check (track rule 4): each pixel's box, rays that reached the sun and walks cut off. */
    const check = async (): Promise<void> => {
        const probe = new TraceFrame('line-of-sight-check', town.material)
        const checked = camera
        town.rays.setCamera(checked)
        town.rays.setSun(settings)
        town.rays.showCode.value = 1
        town.rays.codeFlag.value = CODE_LIT
        probe.draw(renderer, checked.widthPx, checked.heightPx)
        town.rays.showCode.value = 0
        const bytes = await probe.read(renderer)
        probe.dispose()
        let differ = 0
        for (let py = 0; py < checked.heightPx; py++) {
            for (let px = 0; px < checked.widthPx; px++) {
                traceLit(town.tree, checked, px, py, settings, pixel)
                const at = (py * checked.widthPx + px) * 4
                const found = (bytes[at] ?? 0) + (bytes[at + 1] ?? 0) * 256 + (bytes[at + 2] ?? 0) * 65_536 - 1
                const flag = pixel.lit + 16 * Math.min(15, pixel.ranOut)
                differ += found === pixel.box && (bytes[at + 3] ?? 0) === flag ? 0 : 1
            }
        }
        disagree = differ
    }
    let checkStarted = false

    const drawSunLines = (lines: Float32Array, count: number): void => {
        const draw = gfx.debugObserver
        for (let n = 0; n < count; n++) {
            const stopped = (lines[n * 7 + 6] ?? 0) > 0
            draw.line(
                lines[n * 7] ?? 0,
                lines[n * 7 + 1] ?? 0,
                lines[n * 7 + 2] ?? 0,
                lines[n * 7 + 3] ?? 0,
                lines[n * 7 + 4] ?? 0,
                lines[n * 7 + 5] ?? 0,
                stopped ? PALETTE.rejectedOcclusion.hex : SUN_HEX,
                stopped,
            )
        }
    }

    return {
        update() {
            // Nothing is simulated: the town stands still, and only the questions are asked again.
        },

        frame(dtS) {
            const { intents } = ctx
            touched ||= intents.touched
            const watching = frozen.value

            // ----- The controls, as the settings script and shader both take -----
            settings.shadowRays = secondRay.value ? Number(shadowRays.value) : 0
            settings.sunHalfWidth = sunWidth.value / 2
            settings.offsetM = offSurface.value ? 0.01 : 0
            settings.maxSteps = stepLimit.value
            controls =
                settings.shadowRays + settings.sunHalfWidth * 100 + settings.offsetM * 1e5 + settings.maxSteps * 1e4

            // ----- Cameras -----
            if (watching && !wasFrozen) {
                // A link can open already frozen: the camera still has to be where the player had it.
                player.update(intents, 0)
                player.apply(cull)
                if (!observerPlaced) {
                    // Stand to one side, looking at the middle of the rays.
                    observer.yawRad = player.yawRad + 1.05
                    observer.target.copy(cull.position).lerp(player.target, 0.4)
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

            // ----- How big a picture: as many pixels as the budget allows at this many rays each (D80) -----
            const canvas = renderer.domElement
            const raysAPixel = 1 + settings.shadowRays
            traceSize(canvas.width, canvas.height, raysAPixel, budgetRays, size)

            // ----- Trace the camera's picture, if anything a ray depends on has changed -----
            const pose = cull.matrixWorld.elements
            let moved = size.widthPx !== tracedWidth || controls !== tracedControls
            for (let i = 0; i < 16 && !moved; i++) {
                moved = tracedPose[i] !== Math.fround(pose[i] ?? 0)
            }
            let raysNow = 0
            if (moved) {
                tracedPose.set(pose)
                tracedWidth = size.widthPx
                tracedControls = controls
                camera = rayCameraOf(cull, size.widthPx, size.heightPx)
                town.rays.setCamera(camera)
                town.rays.setSun(settings)
                gfx.passes.begin('rays')
                view.picture.draw(renderer, size.widthPx, size.heightPx)
                gfx.passes.end()
                raysNow += size.widthPx * size.heightPx * raysAPixel
                lastRays = raysNow
                sample()
                walkLitRay()
            }

            // ----- And the observer's, which is the same town asked from outside -----
            if (watching) {
                const from = gfx.cameras.observer.matrixWorld.elements
                let turned = size.widthPx !== overWidth || controls !== overControls
                for (let i = 0; i < 16 && !turned; i++) {
                    turned = overPose[i] !== Math.fround(from[i] ?? 0)
                }
                if (turned) {
                    overPose.set(from)
                    overWidth = size.widthPx
                    overControls = controls
                    town.rays.setCamera(rayCameraOf(gfx.cameras.observer, size.widthPx, size.heightPx))
                    town.rays.setSun(settings)
                    gfx.passes.begin('rays')
                    view.overview.draw(renderer, size.widthPx, size.heightPx)
                    gfx.passes.end()
                    raysNow += size.widthPx * size.heightPx * raysAPixel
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

            // ----- The observer's view: the camera as an object, its rays, and their second rays -----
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
                // Each first ray to where it landed, in the color it found; then from there towards the sun:
                // solid where the line arrives, orange and dashed where something stood in the way.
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
                drawSunLines(sunLines, sunLineCount)

                // The lit ray's boxes, in the order it asked them: a box it went inside yellow, a box it missed
                // red and dashed, the box it stopped on green. Then its own rays to the sun. A capture shows the
                // whole walk at once.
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
                if (shown >= walkSteps) {
                    drawSunLines(litSunLines, litSunCount)
                }
            }

            // ----- HUD -----
            raysHud.set(raysNow)
            lastHud.set(lastRays)
            perPixelHud.set(raysAPixel)
            seenHud.set(Math.round(sunSeenPct))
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
    meta: catalogEntry('line-of-sight'),
    shots: {
        // The hook, settled: 480 by 270 pixels (D78), a first ray and four to the sun for each.
        hook: { query: 'budget=648000', frames: 12 },
        // The reveal: the camera from outside, its rays, and from each hit the lines towards the sun.
        observer: { query: 'freeze=1&budget=648000', frames: 12 },
        // Break it, the first way: no second ray. Everything is lit, and the picture has five times the pixels.
        unasked: { query: 'second=0&budget=648000', frames: 12 },
        // Break it, the second way: the ray to the sun starts on the surface it is leaving.
        speckled: { query: 'off=0&budget=648000', frames: 12 },
        // Play: a point sun, one ray; and a wide one, eight.
        sharp: { query: 'sun=0&spp=1&budget=648000', frames: 12 },
        wide: { query: 'sun=0.2&spp=8&budget=648000', frames: 12 },
        // The hook again, for the capture to run on WebGPU: the same check against script on the other backend.
        webgpu: { query: 'budget=648000', frames: 12 },
        // Track rule 3: a walk given too few steps is cut off, counted and hatched.
        cut: { query: 'steps=24&budget=648000', frames: 12 },
        // The device pass's state: the camera turns, so every frame traces, at the budget's own size (D80).
        // No capture holds it: it never settles.
        moving: { query: 'turn=0.1', frames: 12 },
    },
    clip: {
        query: 'budget=162000',
        beats: [
            { atS: 3, query: 'second=0', label: 'No second ray' },
            { atS: 4.6, query: 'second=1&freeze=1', label: 'Freeze: every hit asks the sun' },
        ],
        seconds: 9,
    },
    mount,
})
