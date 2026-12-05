import { Vector3 } from 'three'
import type { PerspectiveCamera } from 'three'

import { PALETTE, RAYS_PER_FRAME, traceSize } from '@cutaway/core'
import type { RayCamera, TraceSize } from '@cutaway/core'
import { OrbitRig, TraceFrame, buildDuskTown, fetchProbeManifest } from '@cutaway/gfx'
import { catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { SCREEN_M, buildOneRayScene } from './scene.ts'
import { boxesNear, createRay, createRayAnswer, hitBox, pixelRay, shade, traceRay } from './technique.ts'

/** Boxes within this distance of the square's middle are in the scene: a few dozen. */
const SCENE_RADIUS_M = 11
/** The hook: the picture starts in squares this many pixels across, and they halve this often. */
const HOOK_START_PX = 64
const HOOK_HALVE_S = 0.6
/** Rays the observer draws: one through every square of the picture, up to this many across and down. */
const RAYS_ACROSS = 20
const RAYS_DOWN = 12
/** A ray that found only sky is drawn this long. */
const SKY_RAY_M = 9
const f = Math.fround

/** One linear channel as a display byte. */
function toByte(value: number): number {
    return Math.round(Math.min(1, Math.max(0, value)) ** (1 / 2.2) * 255)
}

/**
 * The color a ray found, as the hex its line is drawn in: the same hue made as bright as it goes, because a line
 * in the true color of a dusk wall cannot be seen against that wall.
 */
function toHex(color: Float32Array): number {
    const r = color[0] ?? 0
    const g = color[1] ?? 0
    const b = color[2] ?? 0
    const gain = 1 / Math.max(r, g, b, 1e-3)
    return toByte(r * gain) * 65_536 + toByte(g * gain) * 256 + toByte(b * gain)
}

/** A point on the camera's screen, one coordinate of it: (su, sv) runs -1 to 1 across and up. */
function onScreen(camera: RayCamera, k: 0 | 1 | 2, su: number, sv: number): number {
    return camera.eye[k] + SCREEN_M * (camera.forward[k] + camera.right[k] * su + camera.up[k] * sv)
}

/** The camera as the rays take it: an eye and three vectors, rounded as a shader holds them. */
function rayCameraOf(camera: PerspectiveCamera, widthPx: number, heightPx: number): RayCamera {
    const m = camera.matrixWorld.elements
    const tan = Math.tan((camera.fov * Math.PI) / 360)
    const wide = tan * camera.aspect
    return {
        widthPx,
        heightPx,
        eye: [f(m[12]), f(m[13]), f(m[14])],
        forward: [f(-m[8]), f(-m[9]), f(-m[10])],
        right: [f(m[0] * wide), f(m[1] * wide), f(m[2] * wide)],
        up: [f(m[4] * tan), f(m[5] * tan), f(m[6] * tan)],
    }
}

async function mount(ctx: ExhibitContext): Promise<ExhibitInstance> {
    const { gfx, panel, hud } = ctx
    const { renderer } = gfx
    const still = ctx.mode === 'shot'

    // ----- The world: E33's square, as boxes -----
    const town = buildDuskTown(gfx.artKit, await fetchProbeManifest(ctx.assetsUrl, ctx.signal), ctx.seed)
    const boxes = boxesNear(town.world, town.squareX, town.squareZ, SCENE_RADIUS_M)
    const scene = buildOneRayScene(gfx.scene, boxes)

    // ----- Controls: the reveal, the break-it switch, and the play slider -----
    const frozen = panel.toggle({ id: 'freeze', label: 'Freeze', value: false, primary: true })
    const nearestWins = panel.toggle({
        id: 'nearest',
        label: 'Nearest wins',
        value: true,
        primary: true,
        breakIt: true,
    })
    const pixelPx = panel.slider({
        id: 'px',
        label: 'Pixel size',
        min: 1,
        max: HOOK_START_PX,
        step: 1,
        value: 1,
        unit: ' px',
        primary: true,
    })
    // Rays a frame the trace may spend (D80). A capture's software renderer is given far fewer (D78).
    ctx.params.register({ kind: 'number', id: 'budget', value: RAYS_PER_FRAME, min: 1, max: 4_000_000, step: 1 })
    const budgetRays = ctx.params.number('budget')
    // Compare the shader's picture with script's, pixel by pixel, once. Captures always do.
    ctx.params.register({ kind: 'bool', id: 'check', value: false })
    const checking = still || ctx.params.bool('check')

    // ----- Cameras: one that looks at the square, and the observer that looks at it looking -----
    const narrow = Math.max(1, 1.15 / gfx.aspect)
    const player = new OrbitRig()
    player.target.set(town.squareX, 1.1, town.squareZ)
    player.distanceM = 12.5 * narrow ** 0.7
    player.pitchRad = 0.24
    player.yawRad = 0.7
    player.minDistanceM = 4
    player.maxDistanceM = 22
    player.minPitchRad = 0.08
    player.maxPitchRad = 1.2
    player.panEnabled = false
    player.autoRotateRadPerS = still ? 0 : 0.1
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
    observer.target.set(town.squareX, 1, town.squareZ)
    observer.minDistanceM = 8
    observer.maxDistanceM = 80
    observer.minPitchRad = 0.1
    observer.distanceM = 25 * narrow ** 0.6
    observer.pitchRad = 0.42
    observer.yawRad = player.yawRad + 0.95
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
    cull.far = 200
    cull.updateProjectionMatrix()
    gfx.view.fogNearM = 500
    gfx.view.fogFarM = 900
    gfx.view.insetCaption = 'the picture'
    gfx.stage.islandRadiusM.value = 0

    // The ray that is lit: a place on the picture, across and down, each 0 to 1. In the link.
    const lit = [0.5, 0.56]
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
    const testsHud = hud.counter('tests', 'box tests a ray')
    const stillHud = hud.counter('still', 'frames at rest')
    const disagreeHud = checking ? hud.counter('disagree', 'pixels unlike script') : null

    ctx.lesson.setSteps(
        createLesson({
            frozen: () => frozen.value,
            nearestWins: () => nearestWins.value,
            pixelPx: () => pixelPx.value,
        }),
    )

    // ----- What was traced last, so that a frame in which nothing changed traces nothing (track rule 2) -----
    const size: TraceSize = { widthPx: 1, heightPx: 1 }
    const tracedPose = new Float32Array(16).fill(Number.NaN)
    let tracedWidth = 0
    let tracedHeight = 0
    let tracedNearest = true
    let camera = rayCameraOf(cull, 1, 1)
    let lastRays = 0
    let stillFrames = 0
    let wasFrozen = false
    let touched = false
    let disagree = -1

    // ----- The observer's rays: traced here, in script, whenever the picture changes -----
    const ray = createRay()
    const answer = createRayAnswer()
    const color = new Float32Array(3)
    /** Per drawn ray: where it ends (x, y, z) and the color it found, as hex. */
    const rayEnds = new Float32Array(RAYS_ACROSS * RAYS_DOWN * 4)
    let rayCount = 0
    const projected = new Vector3()
    const traceObserverRays = (): void => {
        const across = Math.min(size.widthPx, RAYS_ACROSS)
        const down = Math.min(size.heightPx, RAYS_DOWN)
        rayCount = across * down
        for (let n = 0; n < rayCount; n++) {
            const px = Math.floor((((n % across) + 0.5) * size.widthPx) / across)
            const py = Math.floor(((Math.floor(n / across) + 0.5) * size.heightPx) / down)
            pixelRay(camera, px, py, ray)
            traceRay(boxes, ray, nearestWins.value, answer)
            shade(boxes, ray, answer, color)
            const t = answer.box === -1 ? SKY_RAY_M / Math.hypot(ray.dx, ray.dy, ray.dz) : answer.t
            rayEnds.set([ray.ox + ray.dx * t, ray.oy + ray.dy * t, ray.oz + ray.dz * t, toHex(color)], n * 4)
        }
    }

    /** The capture's check (track rule 4): which box each pixel found, by the shader and by script. */
    const check = async (): Promise<void> => {
        const probe = new TraceFrame('e70-check', scene.rays.material)
        scene.rays.showBox.value = 1
        probe.draw(renderer, size.widthPx, size.heightPx)
        scene.rays.showBox.value = 0
        const bytes = await probe.read(renderer)
        probe.dispose()
        const checked = camera
        let differ = 0
        for (let py = 0; py < checked.heightPx; py++) {
            for (let px = 0; px < checked.widthPx; px++) {
                pixelRay(checked, px, py, ray)
                traceRay(boxes, ray, tracedNearest, answer)
                const at = (py * checked.widthPx + px) * 4
                const found = (bytes[at] ?? 0) + (bytes[at + 1] ?? 0) * 256 + (bytes[at + 2] ?? 0) * 65_536 - 1
                differ += found === answer.box ? 0 : 1
            }
        }
        disagree = differ
    }
    let checkStarted = false

    return {
        update() {
            // Nothing is simulated: the world stands still, and only the question is asked again.
        },

        frame(dtS) {
            const { intents } = ctx
            touched ||= intents.touched
            const watching = frozen.value

            // ----- Cameras -----
            if (watching && !wasFrozen) {
                // A link can open already frozen: the camera still has to be where the player had it.
                player.update(intents, 0)
                player.apply(cull)
                if (!observerPlaced) {
                    // Stand to one side, looking at the middle of the rays: most of the way from the eye to the square.
                    observer.yawRad = player.yawRad + 1.15
                    observer.target.copy(cull.position).add(player.target).multiplyScalar(0.5)
                    observer.target.lerp(player.target, 0.5)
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
                player.update(intents, dtS)
                player.apply(cull)
            }
            gfx.view.observerFogNearM = 500
            gfx.view.observerFogFarM = 900
            gfx.cameras.update()
            scene.holdScreen(cull)

            // ----- How big a picture: the pixel size, inside the ray budget -----
            const canvas = renderer.domElement
            const halvings = still ? 99 : Math.floor(ctx.clock.timeS / HOOK_HALVE_S)
            const squarePx = Math.max(pixelPx.value, halvings > 6 ? 1 : HOOK_START_PX >> halvings)
            traceSize(Math.ceil(canvas.width / squarePx), Math.ceil(canvas.height / squarePx), 1, budgetRays, size)

            // ----- Trace, if anything a ray depends on has changed -----
            const pose = cull.matrixWorld.elements
            let moved = size.widthPx !== tracedWidth || size.heightPx !== tracedHeight
            moved ||= tracedNearest !== nearestWins.value
            for (let i = 0; i < 16 && !moved; i++) {
                moved = tracedPose[i] !== f(pose[i] ?? 0)
            }
            let raysNow = 0
            if (moved) {
                tracedPose.set(pose)
                tracedWidth = size.widthPx
                tracedHeight = size.heightPx
                tracedNearest = nearestWins.value
                camera = rayCameraOf(cull, size.widthPx, size.heightPx)
                scene.rays.setCamera(camera)
                scene.rays.nearestWins.value = tracedNearest ? 1 : 0
                gfx.passes.begin('rays')
                scene.trace.draw(renderer, size.widthPx, size.heightPx)
                gfx.passes.end()
                raysNow = size.widthPx * size.heightPx
                lastRays = raysNow
                stillFrames = 0
                traceObserverRays()
            } else {
                stillFrames += 1
            }
            if (checking && !checkStarted && stillFrames > 2) {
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
                    const across = Math.min(size.widthPx, RAYS_ACROSS)
                    const down = Math.min(size.heightPx, RAYS_DOWN)
                    for (let n = 0; n < rayCount; n++) {
                        projected.set(rayEnds[n * 4] ?? 0, rayEnds[n * 4 + 1] ?? 0, rayEnds[n * 4 + 2] ?? 0)
                        projected.project(gfx.cameras.observer)
                        const d = Math.hypot(projected.x * 0.5 + 0.5 - tapX, 0.5 - projected.y * 0.5 - tapY)
                        if (d < nearest) {
                            nearest = d
                            lit[0] = ((n % across) + 0.5) / across
                            lit[1] = (Math.floor(n / across) + 0.5) / down
                        }
                    }
                } else {
                    // From the camera's own place, the tap is on the picture: that pixel's ray.
                    lit[0] = Math.min(0.999, tapX)
                    lit[1] = Math.min(0.999, tapY)
                }
            }

            // ----- The observer's view: the camera, its screen, and the rays leaving it -----
            if (watching) {
                const draw = gfx.debugObserver
                const [ex, ey, ez] = camera.eye
                // The eye and the four corners of the screen it looks through.
                for (let corner = 0; corner < 4; corner++) {
                    const u = corner === 0 || corner === 3 ? -1 : 1
                    const v = corner < 2 ? -1 : 1
                    const nextU = corner === 0 || corner === 1 ? 1 : -1
                    const nextV = corner === 1 || corner === 2 ? 1 : -1
                    draw.line(
                        ex,
                        ey,
                        ez,
                        onScreen(camera, 0, u, v),
                        onScreen(camera, 1, u, v),
                        onScreen(camera, 2, u, v),
                        PALETTE.frustum.hex,
                    )
                    draw.line(
                        onScreen(camera, 0, u, v),
                        onScreen(camera, 1, u, v),
                        onScreen(camera, 2, u, v),
                        onScreen(camera, 0, nextU, nextV),
                        onScreen(camera, 1, nextU, nextV),
                        onScreen(camera, 2, nextU, nextV),
                        PALETTE.frustum.hex,
                    )
                }
                // One ray through each square of the screen, to where it landed, in the color it found.
                for (let n = 0; n < rayCount; n++) {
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
            }
            // The lit ray, and every box it asked: green for the answer, yellow for a box it met that lost,
            // red and dashed for a box it missed. Seen by the observer, who has the boxes to see them on.
            if (watching) {
                const draw = gfx.debugObserver
                pixelRay(
                    camera,
                    Math.floor((lit[0] ?? 0) * size.widthPx),
                    Math.floor((lit[1] ?? 0) * size.heightPx),
                    ray,
                )
                traceRay(boxes, ray, tracedNearest, answer)
                const won = answer.box
                const t = won === -1 ? SKY_RAY_M / Math.hypot(ray.dx, ray.dy, ray.dz) : answer.t
                draw.line(
                    ray.ox,
                    ray.oy,
                    ray.oz,
                    ray.ox + ray.dx * t,
                    ray.oy + ray.dy * t,
                    ray.oz + ray.dz * t,
                    0xffffff,
                )
                for (let box = 1; box < boxes.count; box++) {
                    const met = hitBox(boxes, box, ray) !== Infinity
                    const swatch = box === won ? PALETTE.nodeAccepted : met ? PALETTE.nodeSplit : PALETTE.nodeRejected
                    draw.box(
                        boxes.min[box * 3] ?? 0,
                        boxes.min[box * 3 + 1] ?? 0,
                        boxes.min[box * 3 + 2] ?? 0,
                        boxes.max[box * 3] ?? 0,
                        boxes.max[box * 3 + 1] ?? 0,
                        boxes.max[box * 3 + 2] ?? 0,
                        swatch.hex,
                        !met,
                    )
                }
            }

            // ----- HUD -----
            raysHud.set(raysNow)
            lastHud.set(lastRays)
            testsHud.set(boxes.count)
            stillHud.set(stillFrames)
            disagreeHud?.set(Math.max(0, disagree))
        },

        shotReady() {
            // A capture waits for the picture to settle and be checked; a clip only for the first picture.
            return still ? stillFrames > 4 && disagree >= 0 : lastRays > 0
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('70-one-ray'),
    shots: {
        // The hook, settled: a ray for every pixel of a 480 by 270 picture (D78), each asked of every box.
        hook: { query: 'budget=129600', frames: 12 },
        // The squares the picture arrives in: 40 pixels across.
        squares: { query: 'px=40&budget=129600', frames: 12 },
        // The reveal: the camera from outside, a ray through each square of its screen, and one ray lit.
        observer: { query: 'freeze=1&px=48&budget=129600', frames: 12 },
        // Break it: the last box asked wins.
        broken: { query: 'nearest=0&budget=129600', frames: 12 },
        brokenObserver: { query: 'nearest=0&freeze=1&px=48&budget=129600', frames: 12 },
    },
    clip: {
        query: 'budget=32400',
        beats: [{ atS: 4.4, query: 'freeze=1&px=40', label: 'Freeze: a ray for each square' }],
        seconds: 8,
    },
    mount,
})
