import { Vector3 } from 'three'

import { PALETTE } from '@cutaway/core'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { GROUND_RADIUS_M, buildSwarmScene } from './scene.ts'
import { BUFFER_IMAGE_WIDTH } from './swarm.tsl.ts'
import { LANES, seedSwarm, stepSwarm } from './technique.ts'
import type { Target } from './technique.ts'

/** The most particles the slider offers, and the size of the buffers. */
const CAPACITY = 1_000_000
/** Steps run before the first frame, so the hook opens on a swarm and not on the ball it starts as. */
const OPENING_STEPS = 60
/** The height of the plane the finger steers in. */
const TARGET_Y_M = 4

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx
    const { renderer } = gfx
    const hero = ctx.mode === 'hero'

    // ----- Controls: the break-it switch, and two sliders to play with -----
    const onGpu = panel.toggle({ id: 'gpu', label: 'Update on GPU', value: true, primary: true, breakIt: true })
    panel.section('Swarm')
    const count = panel.slider({
        id: 'n',
        label: 'Particles',
        min: 50_000,
        max: CAPACITY,
        step: 50_000,
        value: hero ? 250_000 : 500_000,
    })
    const pull = panel.slider({ id: 'pull', label: 'Pull', min: 8, max: 48, step: 2, value: 24, unit: ' m/s²' })

    // ----- World: the CPU fills the buffers once; from then on the GPU owns them -----
    const state = seedSwarm(ctx.rng.fork('swarm'), CAPACITY)
    const scene = buildSwarmScene(gfx, state)
    const { gpu, particles } = scene

    // ----- Where the swarm is pulled: the finger, or a figure of eight until the viewer touches -----
    const target: Target = { x: 0, y: TARGET_Y_M, z: 0 }
    let steered = false
    const autopilot = (timeS: number): void => {
        target.x = 11 * Math.sin(timeS * 0.45)
        target.z = 7 * Math.sin(timeS * 0.9)
        target.y = TARGET_Y_M
    }
    const ray = new Vector3()
    const steerTo = (xCss: number, yCss: number): void => {
        const camera = gfx.cameras.view
        const widthCss = gfx.heightPx * gfx.aspect
        ray.set((xCss / widthCss) * 2 - 1, 1 - (yCss / gfx.heightPx) * 2, 0.5).unproject(camera)
        ray.sub(camera.position)
        if (ray.y >= -1e-6) {
            return
        }
        const t = (TARGET_Y_M - camera.position.y) / ray.y
        const x = camera.position.x + ray.x * t
        const z = camera.position.z + ray.z * t
        // Keep the target over the ground, so the swarm never leaves the stage.
        const r = Math.hypot(x, z)
        const k = r > GROUND_RADIUS_M * 0.8 ? (GROUND_RADIUS_M * 0.8) / r : 1
        target.x = x * k
        target.z = z * k
        target.y = TARGET_Y_M
    }

    // ----- The two ways to step: a compute pass, or the same rule in script and an upload -----
    /** Set while the GPU's buffers are being read back, so the script path starts from where the GPU left off. */
    let syncing = false
    let lastStepGpu = true
    let scriptMsSmoothed = 0
    let stepsThisFrame = 0
    const stepGpu = (dtS: number): void => {
        gpu.step.count = count.value
        gpu.uniforms.target.value.set(target.x, target.y, target.z)
        gpu.uniforms.pull.value = pull.value
        gpu.uniforms.dt.value = dtS
        ctx.gfx.passes.begin('step')
        void renderer.compute(gpu.step)
        ctx.gfx.passes.end()
    }
    let scriptDirty = false
    const stepScript = (dtS: number): void => {
        stepSwarm(state, 0, count.value, target, pull.value, dtS)
        scriptDirty = true
    }
    const readBack = async (): Promise<void> => {
        syncing = true
        const [position, velocity] = await Promise.all([
            renderer.getArrayBufferAsync(gpu.positionBuffer),
            renderer.getArrayBufferAsync(gpu.velocityBuffer),
        ])
        if (ctx.signal.aborted) {
            return
        }
        state.position.set(new Float32Array(position))
        state.velocity.set(new Float32Array(velocity))
        syncing = false
    }

    // The opening: run by whichever path the URL asks for, so a capture of each can be compared.
    for (let i = 0; i < OPENING_STEPS; i++) {
        autopilot(i * ctx.clock.stepS)
        if (onGpu.value) {
            stepGpu(ctx.clock.stepS)
        } else {
            stepScript(ctx.clock.stepS)
        }
    }
    lastStepGpu = onGpu.value

    // ----- Camera: fixed, framed for the screen's shape. The finger steers the swarm, not the view -----
    const camera = gfx.cameras.cull
    const portrait = gfx.aspect < 1
    camera.fov = portrait ? 62 : 48
    camera.near = 0.5
    camera.far = 400
    camera.updateProjectionMatrix()
    const distanceM = portrait ? 78 : 62
    camera.position.set(0, distanceM * 0.62, distanceM * 0.78)
    // The panel covers the right of a wide screen: look right of the middle, so the swarm sits left of it.
    camera.lookAt(portrait ? 0 : 9, 2, 0)
    gfx.view.fogNearM = 70
    gfx.view.fogFarM = 140

    // ----- HUD -----
    const headline = hud.headline('particles')
    const gpuHud = hud.counter('gpuUpdated', 'updated on the GPU / frame')
    const scriptHud = hud.counter('scriptUpdated', 'updated in script / frame')
    const scriptMsHud = hud.counter('scriptMs', 'script per frame', 'ms')
    const uploadHud = hud.counter('uploadKb', 'uploaded per frame', 'kB')

    ctx.lesson.setSteps(
        createLesson({
            steered: () => steered,
            lensOn: () => ctx.lens.mode.value !== 'off',
            onGpu: () => onGpu.value,
        }),
    )

    return {
        update(dtS) {
            const useGpu = onGpu.value
            if (useGpu !== lastStepGpu) {
                lastStepGpu = useGpu
                if (!useGpu) {
                    void readBack()
                }
            }
            if (!steered) {
                autopilot((OPENING_STEPS + ctx.clock.tick) * ctx.clock.stepS)
            }
            // A script step can cost more than a frame. One step a frame then: the swarm slows down instead of
            // the page stopping.
            ctx.clock.maxStepsPerFrame = useGpu ? 4 : 1
            if (syncing) {
                return
            }
            stepsThisFrame += 1
            if (useGpu) {
                stepGpu(dtS)
                return
            }
            // performance.now() only feeds the HUD. Nothing is scheduled from it.
            const startMs = performance.now()
            stepScript(dtS)
            scriptMsSmoothed = scriptMsSmoothed * 0.8 + (performance.now() - startMs) * 0.2
        },

        frame() {
            const { intents } = ctx
            if (intents.pointerActive && intents.touched && ctx.mode === 'exhibit') {
                steered = true
                steerTo(intents.pointerX, intents.pointerY)
            }
            const n = count.value
            particles.count = n
            gpu.uniforms.live.value = n
            const uploadBytes = scriptDirty ? n * LANES * 4 * 2 : 0
            if (scriptDirty) {
                // The whole of both buffers goes up again: what the GPU path never has to do.
                gpu.positionBuffer.needsUpdate = true
                gpu.velocityBuffer.needsUpdate = true
                scriptDirty = false
            }
            if (onGpu.value) {
                scriptMsSmoothed *= 0.8
            }

            // The buffer panel, in the gap below the HUD: at the left on a wide screen, at the right on a narrow one.
            const widthCss = gfx.heightPx * gfx.aspect
            const heightCss = gfx.heightPx
            const wide = widthCss >= 900 && heightCss > 480
            const panelW = wide ? 128 : 112
            const panelH = Math.round((panelW * gpu.rows) / BUFFER_IMAGE_WIDTH)
            const left = wide ? 20 : widthCss - panelW - 10
            const top = wide ? 272 : 236
            gpu.uniforms.panelRect.value.set(
                (left / widthCss) * 2 - 1,
                1 - ((top + panelH) / heightCss) * 2,
                ((left + panelW) / widthCss) * 2 - 1,
                1 - (top / heightCss) * 2,
            )

            // Where the swarm is pulled: a ring on the ground and a line up to the point.
            gfx.debug.circle(target.x, 0.05, target.z, 1.2, 1, 0, 0, 0, 0, 1, PALETTE.frustum.hex)
            gfx.debug.line(target.x, 0.05, target.z, target.x, target.y, target.z, PALETTE.frustum.hex, true)

            headline.set(n)
            gpuHud.set(onGpu.value && !syncing ? n * stepsThisFrame : 0)
            scriptHud.set(onGpu.value || syncing ? 0 : n * stepsThisFrame)
            scriptMsHud.set(scriptMsSmoothed)
            uploadHud.set(Math.round(uploadBytes / 1024))
            stepsThisFrame = 0
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('20-swarm'),
    shots: {
        // The hook: half a million particles round the figure of eight's point, stepped on the GPU.
        hook: { query: '', frames: 12 },
        // The reveal: speed as colour across the whole screen.
        lens: { query: 'lens=full', frames: 12 },
        // Break it: the same rule in script, the same picture, and the buffers uploaded every frame.
        script: { query: 'gpu=0', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [{ atS: 2.5, query: 'lens=full', label: 'Lens: speed' }],
        seconds: 6,
    },
    mount,
})
