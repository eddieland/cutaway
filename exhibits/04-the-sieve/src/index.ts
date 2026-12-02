import { PALETTE, extractPlanes } from '@cutaway/core'
import { OrbitRig, WalkRig } from '@cutaway/gfx'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { KINDS, buildSieveScene } from './scene.ts'
import {
    CostPlot,
    LANES,
    MAX_OBJECTS,
    MIN_OBJECTS,
    PATH_CPU,
    PATH_GPU,
    SPACING_M,
    cullOnCpu,
    fieldSide,
    scatterField,
} from './technique.ts'
import { drawCostPlot, drawFrozenFrustum } from './xray.ts'
import type { ScreenRect } from './xray.ts'

const COUNT_STEP = 10_000
/** The counts a sweep visits, first on the GPU path and then on the CPU path. */
const SWEEP_COUNTS = [10_000, 100_000, 200_000, 300_000, 400_000, 500_000, 600_000, 700_000, 800_000, 900_000, 1e6]
/** Read-backs compared with a CPU count in a capture. */
const CHECKS = 3
/** Frames a sweep stays at each count: the first is cold, the second is the one that counts. */
const SWEEP_FRAMES = 2

function isUint32(array: ArrayLike<number>): array is Uint32Array {
    return array instanceof Uint32Array
}

function isFloat32(array: ArrayLike<number>): array is Float32Array {
    return array instanceof Float32Array
}

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx
    const { renderer } = gfx
    const hero = ctx.mode === 'hero'

    // ----- Controls: the break-it switch, the reveal, and two sliders -----
    const onGpu = panel.toggle({ id: 'gpu', label: 'Cull on GPU', value: true, primary: true, breakIt: true })
    const freeze = panel.toggle({ id: 'freeze', label: 'Freeze', value: false, primary: true })
    panel.section('Field')
    const count = panel.slider({
        id: 'n',
        label: 'Objects',
        min: MIN_OBJECTS,
        max: MAX_OBJECTS,
        step: COUNT_STEP,
        value: hero ? 300_000 : MAX_OBJECTS,
    })
    const far = panel.slider({ id: 'far', label: 'Far plane', min: 20, max: 120, step: 5, value: 60, unit: ' m' })
    ctx.params.register({ kind: 'bool', id: 'sweep', value: false })
    // Ask the GPU for its count and compare it with the CPU's for the same planes. Always on in a capture.
    ctx.params.register({ kind: 'bool', id: 'check', value: false })
    const checking = ctx.mode === 'shot' || ctx.params.bool('check')
    let sweepAt = ctx.params.bool('sweep') ? 0 : -1
    const plot = new CostPlot(COUNT_STEP, MAX_OBJECTS)
    panel.button('Sweep the count on both paths', () => {
        sweepAt = 0
    })
    panel.button('Clear the plot', () => plot.clear())

    // ----- World -----
    const scene = buildSieveScene(gfx)
    const { culler, shapes } = scene
    const { spheres, transforms, survived, perKind } = culler.buffers
    const sphereData = spheres.array
    const transformData = transforms.array
    const survivedData = survived.array
    if (!isFloat32(sphereData) || !isFloat32(transformData) || !isUint32(survivedData)) {
        throw new Error('E04: unexpected buffer types')
    }
    const lists = KINDS.map(() => new Uint32Array(perKind))
    const counts = new Uint32Array(KINDS.length)
    const planes = new Float32Array(24)
    let fieldCount = 0
    let halfM = 1

    const walk = new WalkRig()
    walk.eyeHeightM = 0.9
    walk.pitchRad = -0.12
    walk.speedMPerS = 3

    /** Lay out a field of `n` objects and upload only what is in play. */
    const rebuild = (n: number): void => {
        scatterField(ctx.seed, n, shapes, sphereData, transformData)
        spheres.clearUpdateRanges()
        transforms.clearUpdateRanges()
        spheres.addUpdateRange(0, n * LANES)
        transforms.addUpdateRange(0, n * LANES)
        culler.commitInstances()
        culler.count = n
        fieldCount = n
        halfM = (fieldSide(n) * SPACING_M) / 2
        walk.limitX = halfM
        walk.limitZ = halfM
        scene.fitGround(n)
    }

    // ----- Cameras: a walk at eye height, which flies a slow circle by itself until the viewer steers -----
    const observer = new OrbitRig()
    observer.panEnabled = false
    observer.minDistanceM = 10
    observer.maxDistanceM = 600
    observer.minPitchRad = 0.25
    let autopilot = true
    ctx.bindPose(
        'cam',
        4,
        () => walk.getPose(),
        (pose) => {
            walk.setPose(pose)
            autopilot = false
        },
    )
    ctx.useStick()
    gfx.view.insetCaption = 'what the frozen camera draws'
    const fly = (timeS: number): void => {
        const radiusM = Math.min(halfM * 0.5, 40)
        const angle = timeS * (walk.speedMPerS / radiusM)
        walk.x = Math.cos(angle) * radiusM
        walk.z = -Math.sin(angle) * radiusM
        // Facing along the circle, with a slow glance to the side.
        walk.yawRad = angle + Math.sin(timeS * 0.3) * 0.25
    }

    // ----- HUD -----
    const drawnHud = hud.headline('drawn')
    const testedHud = hud.counter('tested', 'tested / frame')
    const cullMsHud = hud.counter('cullMs', 'cull, main thread', 'ms')
    const uploadHud = hud.counter('uploadKb', 'list uploaded', 'kB')
    const trianglesHud = hud.counter('drawnTriangles', `triangles in ${KINDS.length} indirect draws`)
    const pointsHud = hud.counter('points', 'points on the plot')
    const agreeHud = checking ? hud.counter('disagree', 'GPU and CPU disagree by') : null
    let cullMsSmoothed = 0

    ctx.lesson.setSteps(
        createLesson({
            frozen: () => freeze.value,
            onGpu: () => onGpu.value,
            cpuPoints: () => plot.points(PATH_CPU),
        }),
    )

    // ----- Reading the GPU's answer back: a frame or two late, and only ever one request at a time -----
    let drawnGpu = -1
    const drawnByKind = new Uint32Array(KINDS.length)
    let reading = false
    let checks = 0
    let disagree = 0
    const readBack = async (cpuKept: number): Promise<void> => {
        reading = true
        const byKind = await culler.readCounts(renderer)
        if (ctx.signal.aborted) {
            return
        }
        let total = 0
        byKind.forEach((n, kind) => {
            drawnByKind[kind] = n
            total += n
        })
        drawnGpu = total
        if (cpuKept >= 0) {
            disagree = Math.abs(total - cpuKept)
            checks += 1
        }
        reading = false
    }

    let wasFrozen = false
    let observerPlaced = false
    const plotRect: ScreenRect = { left: 0, top: 0, width: 0, height: 0 }

    return {
        update() {
            // Nothing is simulated: the camera's flight is a function of the clock, read in frame().
        },

        frame(dtS) {
            const { intents } = ctx
            const steering =
                intents.moveX !== 0 || intents.moveY !== 0 || intents.lookDxPx !== 0 || intents.panDxPx !== 0
            if (steering && ctx.mode === 'exhibit') {
                autopilot = false
            }

            // ----- The sweep: every count on the GPU path, then every count on the CPU path -----
            if (sweepAt >= 0) {
                const step = Math.floor(sweepAt / SWEEP_FRAMES)
                const onCpuLeg = step >= SWEEP_COUNTS.length
                if (step >= SWEEP_COUNTS.length * 2) {
                    sweepAt = -1
                    onGpu.value = false
                } else {
                    onGpu.value = !onCpuLeg
                    count.value = SWEEP_COUNTS[step % SWEEP_COUNTS.length] ?? MAX_OBJECTS
                    sweepAt += 1
                }
            }
            if (count.value !== fieldCount) {
                rebuild(count.value)
            }

            // ----- Cameras -----
            const frozen = freeze.value
            if (frozen && !wasFrozen) {
                if (!observerPlaced) {
                    observer.target.set(walk.x - Math.sin(walk.yawRad) * 25, 0, walk.z - Math.cos(walk.yawRad) * 25)
                    observer.yawRad = walk.yawRad + 0.6
                    observer.pitchRad = 0.8
                    observer.distanceM = 55 / Math.min(1, gfx.aspect) ** 0.6
                    observerPlaced = true
                }
                observer.glideFrom(gfx.cameras.cull)
                if (ctx.mode !== 'exhibit') {
                    observer.settle()
                }
            }
            wasFrozen = frozen
            gfx.cameras.frozen = frozen
            if (autopilot) {
                fly(ctx.clock.timeS)
            } else if (frozen) {
                walk.update(intents.moveX + intents.panDxPx * -0.04, intents.moveY, 0, 0, dtS)
            } else {
                walk.update(intents.moveX, intents.moveY, intents.lookDxPx, intents.lookDyPx, dtS)
            }
            if (frozen) {
                observer.update(intents, dtS)
            }
            const cull = gfx.cameras.cull
            if (cull.far !== far.value || cull.near !== 0.2) {
                cull.near = 0.2
                cull.far = far.value
                cull.updateProjectionMatrix()
            }
            gfx.view.fogNearM = far.value * 0.45
            gfx.view.fogFarM = far.value * 0.97
            gfx.view.observerFogNearM = observer.distanceM * 1.6
            gfx.view.observerFogFarM = observer.distanceM * 4
            walk.apply(cull)
            if (frozen) {
                observer.apply(gfx.cameras.observer)
            }
            gfx.cameras.update()

            // ----- The technique: who writes the list -----
            const n = fieldCount
            extractPlanes(gfx.cameras.cullViewProjection.elements, gfx.clipZeroToOne, planes)
            const useGpu = onGpu.value
            let uploadBytes = 0
            // performance.now() here only feeds the HUD and the plot. Nothing is scheduled from it.
            const startMs = performance.now()
            let cpuKept = -1
            if (useGpu) {
                culler.setPlanes(planes)
                gfx.passes.begin('cull')
                culler.cull(renderer)
                gfx.passes.end()
            } else {
                cpuKept = cullOnCpu(planes, sphereData, n, lists, counts, survivedData)
                culler.writeFromCpu(lists, counts)
                uploadBytes = cpuKept * 4
            }
            const cullMs = performance.now() - startMs
            if (useGpu) {
                if (!reading) {
                    // In a capture, the CPU's answer for the same planes, to compare with what comes back. Only the
                    // first few times: the device pass also mounts in a shot's state, and must measure the GPU path,
                    // not this check, once its warm-up is over.
                    const check = checking && checks < CHECKS
                    const expected = check ? cullOnCpu(planes, sphereData, n, lists, counts, survivedData) : -1
                    void readBack(expected)
                }
            } else {
                drawnGpu = cpuKept
                counts.forEach((kept, kind) => {
                    drawnByKind[kind] = kept
                })
                // The strip reads the survival flags; on this path the CPU wrote them, so they go up too. Whole: an
                // upload of only the first n lost the software adapter's device (see NOTES.md, Device quirks).
                survived.clearUpdateRanges()
                survived.needsUpdate = true
            }
            cullMsSmoothed = cullMsSmoothed * 0.85 + cullMs * 0.15
            if (!hero) {
                plot.add(useGpu ? PATH_GPU : PATH_CPU, n, cullMs)
            }

            // ----- HUD -----
            let triangles = 0
            drawnByKind.forEach((drawn, kind) => {
                triangles += drawn * (scene.triangles[kind] ?? 0)
            })
            drawnHud.set(Math.max(0, drawnGpu), n)
            testedHud.set(n)
            cullMsHud.set(cullMsSmoothed)
            uploadHud.set(Math.round(uploadBytes / 1024))
            trianglesHud.set(triangles)
            pointsHud.set(plot.points(PATH_GPU) + plot.points(PATH_CPU))
            agreeHud?.set(disagree)

            // ----- The strip: in the gap below the HUD, at the left of a wide screen and the right of a narrow one
            const widthCss = gfx.heightPx * gfx.aspect
            const heightCss = gfx.heightPx
            const wide = widthCss >= 900 && heightCss > 480
            const stripPx = wide ? 100 : 112
            const left = wide ? 20 : widthCss - stripPx - 10
            const top = wide ? 300 : 236
            const { uniforms } = scene.strip
            uniforms.rect.value.set(
                (left / widthCss) * 2 - 1,
                1 - ((top + stripPx) / heightCss) * 2,
                ((left + stripPx) / widthCss) * 2 - 1,
                1 - (top / heightCss) * 2,
            )
            const side = fieldSide(n)
            uniforms.count.value = n
            uniforms.side.value = side
            uniforms.cellsPerPx.value = side / stripPx
            uniforms.camera.value.set((cull.position.x + halfM) / (2 * halfM), (cull.position.z + halfM) / (2 * halfM))

            // ----- X-ray -----
            scene.volume.object.visible = frozen
            if (frozen) {
                drawFrozenFrustum(gfx, scene)
            }
            if (!hero && !frozen) {
                plotRect.left = wide ? 340 : 28
                plotRect.top = wide ? 176 : heightCss * 0.55
                plotRect.width = wide ? 250 : widthCss - 80
                plotRect.height = wide ? 170 : 130
                drawCostPlot(gfx, plot, plotRect, n)
            }
            if (!useGpu && frozen) {
                const p = cull.position
                gfx.debugObserver.label('culled in script', p.x, 6, p.z, PALETTE.frustum.hex)
            }
        },

        shotReady() {
            return !checking || !onGpu.value || checks > 0
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('04-the-sieve'),
    shots: {
        // The hook: a million objects, culled on the GPU, the strip lit where they survive.
        hook: { query: '', frames: 12 },
        // The reveal: frozen, and the observer outside.
        frozen: { query: 'freeze=1', frames: 12 },
        // Break it: E02's loop over all of them in script, and the survivors' list uploaded.
        broken: { query: 'gpu=0', frames: 12 },
        // The plot: the count swept on both paths.
        plot: { query: `sweep=1`, frames: SWEEP_COUNTS.length * SWEEP_FRAMES * 2 + 4 },
    },
    clip: {
        query: 'lens=off',
        beats: [
            { atS: 2.5, query: 'freeze=1', label: 'Freeze, fly out' },
            { atS: 5, query: 'gpu=0', label: 'Cull in script' },
        ],
        seconds: 7,
    },
    mount,
})
