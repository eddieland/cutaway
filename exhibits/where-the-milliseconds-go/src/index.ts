import { PerspectiveCamera, Vector2, Vector3 } from 'three'

import { PALETTE } from '@cutaway/core'
import { OrbitRig } from '@cutaway/gfx'
import { catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { buildFrame } from './scene.ts'
import { PASS_NAMES, layoutStack, planFrame, rulerStepMs, stackScale } from './technique.ts'
import type { PassName } from './technique.ts'

/** The exploded stack's length, front to back, whatever the frame took. */
const STACK_M = 6
const CARD_H_M = 2
/** Seconds the explosion takes to open or close. */
const EXPLODE_S = 0.9
const SUN_RAD_PER_S = 0.11

const scratch = new Vector3()
const front = new Vector3()
const lookFront = new Vector3()
const lookBack = new Vector3()

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx
    const { renderer, stage, passes } = gfx
    const frame = buildFrame(stage, gfx.artKit, ctx.seed)
    stage.islandRadiusM.value = frame.townRadiusM * 1.55
    gfx.view.fogNearM = 45
    gfx.view.fogFarM = 110

    // ----- Controls -----
    const explode = panel.toggle({ id: 'explode', label: 'Explode', value: false, primary: true })
    const shadows = panel.toggle({ id: 'shadows', label: 'Shadows', value: true, primary: true })
    const post = panel.toggle({ id: 'post', label: 'Post', value: true, primary: true })
    const timed = panel.toggle({ id: 'timing', label: 'Per-pass timing', value: true, primary: true, breakIt: true })
    const mapSize = panel.choice({
        id: 'shadowpx',
        label: 'Shadow map',
        value: '1024',
        options: ['512', '1024', '2048', '4096'].map((value) => ({ value, label: `${value} px` })),
    })

    // ----- Cameras: the eye looks at the town; kit's camera looks at the town, or at the stack -----
    const narrow = Math.max(1, 1.2 / gfx.aspect)
    const eye = new PerspectiveCamera(50, gfx.aspect, 0.3, 300)
    eye.name = 'where-the-milliseconds-go-eye'
    const eyeRig = new OrbitRig()
    eyeRig.target.set(0, 1.2, 0)
    eyeRig.distanceM = frame.townRadiusM * 1.75 * narrow ** 0.5
    eyeRig.pitchRad = 0.5
    eyeRig.minDistanceM = 6
    eyeRig.maxDistanceM = 80
    eyeRig.autoRotateRadPerS = 0.05
    ctx.bindPose(
        'cam',
        6,
        () => eyeRig.getPose(),
        (pose) => eyeRig.setPose(pose),
    )
    const stackRig = new OrbitRig()
    stackRig.target.set(0, CARD_H_M / 2, -STACK_M / 2)
    stackRig.yawRad = 0.62
    stackRig.pitchRad = 0.24
    stackRig.distanceM = (STACK_M + 4.5) * narrow ** 0.6
    stackRig.minDistanceM = 3
    stackRig.maxDistanceM = 40
    const stackCamera = new PerspectiveCamera()
    stackCamera.name = 'where-the-milliseconds-go-stack-camera'

    // ----- HUD -----
    const gpu = passes.ledger.source === 'gpu'
    const headline = hud.headline(gpu ? 'GPU microseconds' : 'CPU microseconds, submit')
    const plannedHud = hud.counter('passes', 'passes planned')
    const timedHud = hud.counter('timed', 'timed apart')
    const passHud: Record<PassName, ReturnType<typeof hud.counter>> = {
        shadow: hud.counter('shadowMs', 'shadow', 'ms'),
        scene: hud.counter('sceneMs', 'scene', 'ms'),
        bloom: hud.counter('bloomMs', 'bloom', 'ms'),
        composite: hud.counter('compositeMs', 'composite', 'ms'),
    }
    const drawsHud = hud.counter('passDraws', 'draws in passes')

    ctx.lesson.setSteps(
        createLesson({
            exploded: () => explode.value,
            shadows: () => shadows.value,
            post: () => post.value,
            timed: () => timed.value,
        }),
    )

    // ----- State -----
    const size = new Vector2()
    let widthPx = 0
    let heightPx = 0
    let mapPx = 1024
    let explodeT = explode.value ? 1 : 0
    let townInKit = false
    const positions = new Float64Array(PASS_NAMES.length)
    const ms = new Float64Array(PASS_NAMES.length)

    /** With per-pass timing off, every pass is counted under one label: the frame, as a strip would see it. */
    const label = (name: string): string => (timed.value ? name : 'frame')

    const fitTargets = (): void => {
        renderer.getDrawingBufferSize(size)
        const w = Math.max(1, size.x)
        const h = Math.max(1, size.y)
        if (w !== widthPx || h !== heightPx) {
            widthPx = w
            heightPx = h
            frame.sceneTarget.setSize(w, h)
            frame.compositeTarget.setSize(w, h)
            const hw = Math.max(1, Math.floor(w / 2))
            const hh = Math.max(1, Math.floor(h / 2))
            frame.bloomA.setSize(hw, hh)
            frame.bloomB.setSize(hw, hh)
            frame.setBlurTexel(hw, hh)
        }
        const wanted = Number(mapSize.value)
        if (wanted !== mapPx) {
            mapPx = wanted
            frame.shadowTarget.setSize(mapPx, mapPx)
        }
        frame.shadow.sizePx.value = mapPx
    }

    /** The town lives in kit's scene only when the scene pass is the frame's last and kit's render is that pass. */
    const placeTown = (inKit: boolean): void => {
        if (inKit === townInKit) {
            return
        }
        townInKit = inKit
        if (inKit) {
            gfx.scene.add(frame.town)
        } else {
            frame.world.add(frame.town)
        }
    }

    gfx.scene.add(frame.compositeOnScreen, ...frame.cards)

    /** Kit's own camera: the eye's view of the town, or a glide out to the stack as it opens. */
    const placeKitCamera = (s: number): void => {
        const camera = gfx.cameras.cull
        camera.fov = eye.fov
        camera.near = eye.near
        camera.far = eye.far
        camera.updateProjectionMatrix()
        if (s <= 0) {
            camera.position.copy(eye.position)
            camera.quaternion.copy(eye.quaternion)
            return
        }
        // Face-on, the front card fills the view exactly: the frame as you saw it.
        const half = Math.tan((camera.fov * Math.PI) / 360)
        // The card is the canvas's shape, so filling it top to bottom fills it side to side as well.
        const fill = CARD_H_M / 2 / half
        front.set(0, CARD_H_M / 2, fill)
        lookFront.set(0, CARD_H_M / 2, 0)
        stackRig.apply(stackCamera)
        lookBack.copy(stackRig.target)
        const ease = s * s * (3 - 2 * s)
        camera.position.lerpVectors(front, stackCamera.position, ease)
        camera.lookAt(scratch.lerpVectors(lookFront, lookBack, ease))
    }

    /** The exploded frame: cards for the passes that ran, gaps as milliseconds, a ruler underneath. */
    const drawStack = (s: number, plan: ReturnType<typeof planFrame>): void => {
        const { debug } = gfx
        for (const card of frame.cards) {
            card.visible = false
        }
        const unit = gpu ? 'ms' : 'ms cpu'
        const count = timed.value ? plan.length : 1
        for (let i = 0; i < count; i++) {
            const pass = plan[timed.value ? i : plan.length - 1]
            ms[i] = timed.value && pass !== undefined ? passes.ledger.ms(pass.name) : passes.ledger.ms('frame')
        }
        const totalMs = layoutStack(ms, count, 1, positions)
        const metersPerMs = stackScale(totalMs, STACK_M)
        layoutStack(ms, count, metersPerMs * s, positions)
        const widthM = CARD_H_M * gfx.aspect
        const x0 = -widthM / 2
        let backM = 0
        for (let i = 0; i < count; i++) {
            const pass = plan[timed.value ? i : plan.length - 1]
            if (pass === undefined) {
                continue
            }
            const card = frame.cards[PASS_NAMES.indexOf(pass.name)]
            if (card === undefined) {
                continue
            }
            const z = positions[i] ?? 0
            const square = pass.name === 'shadow'
            card.visible = true
            card.scale.set(square ? CARD_H_M : widthM, CARD_H_M, 1)
            card.position.set(0, CARD_H_M / 2, z)
            card.updateMatrix()
            const durationM = (ms[i] ?? 0) * metersPerMs * s
            backM = Math.min(backM, z - durationM)
            // The pass's duration, as the slab of space behind its picture.
            debug.box(x0, 0, z - durationM, -x0, CARD_H_M, z, PALETTE.ink.hex, true)
            const name = timed.value ? pass.name : 'frame'
            debug.label(`${name} · ${(ms[i] ?? 0).toFixed(2)} ${unit}`, 0, CARD_H_M + 0.18, z, PALETTE.ink.hex)
        }
        // The ruler: the frame's first instant at the back, its last at the front.
        const y = -0.12
        debug.line(x0, y, backM, x0, y, 0, PALETTE.ink.hex)
        const stepMs = rulerStepMs(totalMs)
        let tick = 0
        for (let t = 0; t <= totalMs + 1e-9 && tick < 16; t += stepMs, tick++) {
            const z = backM + t * metersPerMs * s
            debug.line(x0, y, z, x0, y - 0.12, z, PALETTE.ink.hex)
            if (tick % 2 === 0) {
                debug.label(`${Number(t.toPrecision(3))} ms`, x0 - 0.3, y - 0.3, z, PALETTE.ink.hex)
            }
        }
    }

    let drawsInPasses = 0

    return {
        update(dtS) {
            eyeRig.yawRad += eyeRig.autoRotateRadPerS * dtS
            // The sun swings slowly, so the shadows sweep: a hook should never be still.
            const a = 0.6 + ctx.clock.timeS * SUN_RAD_PER_S
            stage.keyDirection.value.set(Math.cos(a) * 0.8, 0.52, Math.sin(a) * 0.8).normalize()
            if (ctx.mode === 'hero') {
                // The gallery's loop: open the frame, hold, close it again.
                const t = ctx.clock.timeS % 14
                explode.value = t > 2.5 && t < 10
            }
        },

        frame(dtS) {
            const { intents } = ctx
            // ----- Cameras -----
            const goal = explode.value ? 1 : 0
            explodeT =
                ctx.mode === 'shot'
                    ? goal
                    : goal > explodeT
                      ? Math.min(1, explodeT + dtS / EXPLODE_S)
                      : Math.max(0, explodeT - dtS / EXPLODE_S)
            const showingStack = explodeT > 0
            const spin = eyeRig.autoRotateRadPerS
            eyeRig.autoRotateRadPerS = 0
            if (showingStack) {
                stackRig.update(intents, dtS)
            } else {
                eyeRig.update(intents, dtS)
            }
            eyeRig.autoRotateRadPerS = spin
            eye.aspect = gfx.aspect
            eye.updateProjectionMatrix()
            eyeRig.apply(eye)
            eye.updateMatrixWorld()
            placeKitCamera(explodeT)
            gfx.cameras.update()

            // ----- The sun, as a camera -----
            const { sun, shadow } = frame
            sun.position.copy(stage.keyDirection.value).multiplyScalar(40)
            sun.lookAt(0, 0, 0)
            sun.updateMatrixWorld()
            shadow.viewProjection.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse)

            // ----- The frame, pass by pass -----
            const plan = planFrame({ shadows: shadows.value, post: post.value })
            fitTargets()
            const sceneIsLast = !post.value && !showingStack
            placeTown(sceneIsLast)
            frame.compositeOnScreen.visible = post.value && !showingStack
            for (const card of frame.cards) {
                card.visible = false
            }
            const previous = renderer.getRenderTarget()
            const autoClear = renderer.autoClear
            renderer.autoClear = true
            const drawsBefore = renderer.info.render.drawCalls
            shadow.on.value = shadows.value ? 1 : 0
            if (shadows.value) {
                passes.begin(label('shadow'))
                renderer.setRenderTarget(frame.shadowTarget)
                renderer.render(frame.casters, sun)
                passes.end()
            }
            if (!sceneIsLast) {
                passes.begin(label('scene'))
                renderer.setRenderTarget(frame.sceneTarget)
                renderer.render(frame.world, eye)
                passes.end()
            }
            if (post.value) {
                passes.begin(label('bloom'))
                renderer.setRenderTarget(frame.bloomA)
                renderer.render(frame.bright, eye)
                renderer.setRenderTarget(frame.bloomB)
                renderer.render(frame.blurX, eye)
                renderer.setRenderTarget(frame.bloomA)
                renderer.render(frame.blurY, eye)
                passes.end()
                if (showingStack) {
                    passes.begin(label('composite'))
                    renderer.setRenderTarget(frame.compositeTarget)
                    renderer.render(frame.compositeOff, eye)
                    passes.end()
                }
            }
            renderer.setRenderTarget(previous)
            renderer.autoClear = autoClear
            drawsInPasses = renderer.info.render.drawCalls - drawsBefore
            // Kit's own render is the last pass: the scene itself, the composite, or the stack of layers.
            gfx.view.passLabel = showingStack ? 'layers' : label(sceneIsLast ? 'scene' : 'composite')
            if (showingStack) {
                drawStack(explodeT, plan)
            }

            // ----- HUD -----
            let explainedMs = 0
            let timedApart = 0
            for (const name of PASS_NAMES) {
                const passMs = timed.value ? passes.ledger.ms(name) : 0
                passHud[name].set(passMs)
                explainedMs += passMs
                timedApart += plan.some((pass) => pass.name === name) && passMs > 0 ? 1 : 0
            }
            if (!timed.value) {
                explainedMs = passes.ledger.ms('frame')
                timedApart = explainedMs > 0 ? 1 : 0
            }
            headline.set(Math.round(explainedMs * 1000))
            plannedHud.set(plan.length)
            timedHud.set(timedApart)
            drawsHud.set(drawsInPasses)
        },

        dispose() {
            gfx.scene.remove(frame.compositeOnScreen, ...frame.cards)
            frame.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('where-the-milliseconds-go'),
    shots: {
        hook: { query: 'lens=off', frames: 14 },
        exploded: { query: 'explode=1&lens=off', frames: 14 },
        'no-shadows': { query: 'explode=1&shadows=0&lens=off', frames: 14 },
        'no-post': { query: 'explode=1&post=0&lens=off', frames: 14 },
        untimed: { query: 'explode=1&timing=0&lens=off', frames: 14 },
        lens: { query: 'lens=circle&lensr=150&lx=0.45&ly=0.5', frames: 14 },
    },
    clip: {
        query: 'lens=off',
        beats: [
            { atS: 2, query: 'explode=1', label: 'Explode the frame' },
            { atS: 5, query: 'post=0', label: 'Post-processing off' },
        ],
        seconds: 7,
    },
    mount,
})
