import { Group } from 'three'

import { PALETTE, extractPlanes } from '@cutaway/core'
import {
    CLUSTER_DRAW_ARGS,
    CLUSTER_LIST_DRAWN,
    CLUSTER_LIST_FACING_AWAY,
    CLUSTER_LIST_OUTSIDE,
    OrbitRig,
} from '@cutaway/gfx'
import { catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { loadMoon, loadMoonView } from './scene.ts'
import type { MoonView } from './scene.ts'
import { cullClusters } from './technique.ts'
import type { CullCounts } from './technique.ts'

const SIZES = ['32', '64', '124'] as const
/** Self-checks against technique.ts in a capture: a few, then the exhibit runs as it would. */
const CHECKS = 4

async function mount(ctx: ExhibitContext): Promise<ExhibitInstance> {
    const { gfx, panel, hud } = ctx
    const { renderer } = gfx
    const still = ctx.mode === 'shot'

    // ----- Controls: the reveal, the break-it switch and its half, and two to play with -----
    const freeze = panel.toggle({ id: 'freeze', label: 'Freeze', value: false, primary: true })
    const culling = panel.toggle({ id: 'cull', label: 'Cluster culling', value: true, primary: true, breakIt: true })
    panel.section('Clusters')
    const coneTest = panel.toggle({ id: 'cone', label: 'Cone test (facing away)', value: true, breakIt: true })
    const size = panel.choice({
        id: 'size',
        label: 'Cluster size, triangles',
        value: '64',
        options: SIZES.map((value) => ({ value, label: value })),
    })
    const distance = panel.slider({ id: 'dist', label: 'Distance', min: 30, max: 160, step: 2, value: 84, unit: ' m' })
    // Ask the GPU for its count and compare it with the CPU's for the same camera. Always on in a capture.
    ctx.params.register({ kind: 'bool', id: 'check', value: false })
    const checking = still || ctx.params.bool('check')

    // ----- The moon: shared vertices, then the clusters of the chosen size -----
    const group = new Group()
    group.name = 'meshlets-moon'
    gfx.scene.add(group)
    const files = await loadMoon(ctx.assetsUrl, ctx.signal)
    const views = new Map<string, MoonView>()
    let view: MoonView | null = null
    let loading = ''
    const show = async (wanted: string): Promise<void> => {
        const entry = files.manifest.sizes.find((item) => String(item.maxTriangles) === wanted)
        if (entry === undefined || loading === wanted) {
            return
        }
        loading = wanted
        const next = views.get(wanted) ?? (await loadMoonView(gfx, group, files, entry, ctx.assetsUrl, ctx.signal))
        views.set(wanted, next)
        if (ctx.signal.aborted || size.value !== wanted) {
            return
        }
        for (const [key, other] of views) {
            if (key !== wanted) {
                other.dispose()
                views.delete(key)
            }
        }
        view = next
        loading = ''
    }
    await show(size.value)
    size.onChange((value) => void show(value))

    // ----- Cameras: an orbit round the moon, turning by itself; the observer for the reveal -----
    const orbit = new OrbitRig()
    orbit.target.set(0, 0, 0)
    orbit.distanceM = distance.value / Math.min(1, gfx.aspect) ** 0.5
    orbit.pitchRad = 0.25
    orbit.minPitchRad = -1.3
    orbit.maxPitchRad = 1.3
    orbit.minDistanceM = 28
    orbit.maxDistanceM = 400
    orbit.panEnabled = false
    orbit.autoRotateRadPerS = still ? 0 : 0.12
    distance.onChange((meters) => {
        orbit.distanceM = meters / Math.min(1, gfx.aspect) ** 0.5
    })
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => orbit.setPose(pose),
    )
    const observer = new OrbitRig()
    observer.panEnabled = false
    observer.minPitchRad = -1.3
    observer.maxDistanceM = 600
    const cull = gfx.cameras.cull
    cull.fov = 50
    cull.near = 0.5
    cull.far = 600
    cull.updateProjectionMatrix()
    gfx.view.insetCaption = 'what the frozen camera draws'

    // ----- HUD -----
    const trianglesHud = hud.headline('triangles drawn')
    const drawnHud = hud.counter('clustersDrawn', 'clusters drawn')
    const awayHud = hud.counter('facingAway', 'clusters facing away')
    const outsideHud = hud.counter('outside', 'clusters outside the view')
    const testedHud = hud.counter('clusters', 'clusters tested, on the GPU')
    const paddingHud = hud.counter('padding', 'padding triangles drawn')
    const agreeHud = checking ? hud.counter('disagree', 'GPU and CPU disagree by') : null

    ctx.lesson.setSteps(
        createLesson({
            frozen: () => freeze.value,
            culling: () => culling.value,
            clusterSize: () => Number(size.value),
        }),
    )

    // ----- Read back what the GPU decided, a frame or two late -----
    const planes = new Float32Array(24)
    const eye = new Float32Array(3)
    const switches = { frustum: true, cone: true }
    const cpu: CullCounts = { drawn: 0, outside: 0, facingAway: 0, triangles: 0 }
    const lastGpu = { drawn: 0, outside: 0, facingAway: 0, triangles: 0, frames: 0 }
    let reading = false
    let disagree = -1
    let checks = 0
    const readBack = async (target: MoonView, expected: number): Promise<void> => {
        reading = true
        const [args, stats] = await Promise.all([
            renderer.getArrayBufferAsync(target.draw.args),
            renderer.getArrayBufferAsync(target.draw.stats),
        ])
        reading = false
        if (ctx.signal.aborted || target !== view) {
            return
        }
        const counts = new Uint32Array(args)
        lastGpu.drawn = counts[CLUSTER_LIST_DRAWN * CLUSTER_DRAW_ARGS + 1] ?? 0
        lastGpu.outside = counts[CLUSTER_LIST_OUTSIDE * CLUSTER_DRAW_ARGS + 1] ?? 0
        lastGpu.facingAway = counts[CLUSTER_LIST_FACING_AWAY * CLUSTER_DRAW_ARGS + 1] ?? 0
        lastGpu.triangles = new Uint32Array(stats)[0] ?? 0
        lastGpu.frames += 1
        if (expected >= 0) {
            disagree = Math.abs(lastGpu.drawn - expected)
        }
    }

    let wasFrozen = false
    let frames = 0
    return {
        update(dtS) {
            orbit.yawRad += orbit.autoRotateRadPerS * dtS
        },

        frame(dtS) {
            frames += 1
            const { intents } = ctx
            const frozen = freeze.value
            if (frozen && !wasFrozen) {
                // The observer swings round behind the moon, where the culled half was.
                observer.target.set(0, 0, 0)
                observer.yawRad = orbit.yawRad + Math.PI * 0.75
                observer.pitchRad = 0.3
                observer.distanceM = orbit.distanceM * 1.5
                observer.glideFrom(cull)
                if (still) {
                    observer.settle()
                }
            }
            wasFrozen = frozen
            gfx.cameras.frozen = frozen
            if (frozen) {
                observer.update(intents, dtS)
                observer.apply(gfx.cameras.observer)
            } else {
                // The clock turns the orbit (update); a drag adds to it.
                const spin = orbit.autoRotateRadPerS
                orbit.autoRotateRadPerS = 0
                orbit.update(intents, dtS)
                orbit.autoRotateRadPerS = spin
            }
            orbit.apply(cull)
            gfx.cameras.update()
            gfx.view.fogNearM = orbit.distanceM + 10
            gfx.view.fogFarM = orbit.distanceM + 80
            gfx.view.observerFogNearM = observer.distanceM + 20
            gfx.view.observerFogFarM = observer.distanceM + 120

            const current = view
            if (current === null) {
                return
            }
            // ----- The technique: one thread per cluster, on the GPU -----
            extractPlanes(gfx.cameras.cullViewProjection.elements, gfx.clipZeroToOne, planes)
            eye[0] = cull.position.x
            eye[1] = cull.position.y
            eye[2] = cull.position.z
            switches.frustum = culling.value
            switches.cone = culling.value && coneTest.value
            const { uniforms } = current.cull
            uniforms.planes.forEach((plane, p) => {
                plane.value.set(
                    planes[p * 4] ?? 0,
                    planes[p * 4 + 1] ?? 0,
                    planes[p * 4 + 2] ?? 0,
                    planes[p * 4 + 3] ?? 0,
                )
            })
            uniforms.eye.value.set(eye[0], eye[1], eye[2])
            uniforms.tests.value.set(switches.frustum ? 1 : 0, switches.cone ? 1 : 0)
            gfx.passes.begin('cull')
            void renderer.compute([current.draw.reset, current.cull.kernel])
            gfx.passes.end()
            if (!reading) {
                // In a capture, the CPU's answer for the same camera, to compare with what comes back.
                // Only the first few: the device pass mounts in a shot's state too, and must measure the GPU path.
                const check = checking && checks < CHECKS
                checks += check ? 1 : 0
                const { bounds, clusters, draw } = current
                const expected = check
                    ? cullClusters(bounds, clusters, draw.count, planes, eye, switches, cpu).drawn
                    : -1
                void readBack(current, expected)
            }

            // ----- X-ray: the frozen camera's frustum, seen from outside -----
            if (frozen) {
                gfx.debugObserver.frustum(gfx.cameras.cullViewProjectionInverse, gfx.clipZeroToOne, PALETTE.frustum.hex)
            }

            // ----- HUD -----
            trianglesHud.set(lastGpu.triangles, files.manifest.triangleCount)
            drawnHud.set(lastGpu.drawn)
            awayHud.set(lastGpu.facingAway)
            outsideHud.set(lastGpu.outside)
            testedHud.set(current.draw.count)
            paddingHud.set(lastGpu.drawn * current.entry.maxTriangles - lastGpu.triangles)
            agreeHud?.set(disagree)
        },

        // The size's file has arrived and the GPU has answered once; a capture's camera holds still, so once will do.
        shotReady: () => view !== null && loading === '' && lastGpu.frames >= 1 && frames >= 12,

        dispose() {
            for (const other of views.values()) {
                other.dispose()
            }
            gfx.scene.remove(group)
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('meshlets'),
    shots: {
        // The hook: the moon from outside, every cluster in view, the far half never drawn.
        hook: { query: '', frames: 12 },
        // The reveal: frozen, and the observer behind the moon, where the culled half was.
        frozen: { query: 'freeze=1', frames: 12 },
        // The Lens over the moon: the culled clusters, hatched, through the surface.
        lens: { query: 'lens=full', frames: 12 },
        // Break it: every cluster drawn.
        broken: { query: 'cull=0', frames: 12 },
        // Half of it: the frustum only. Close in, where the frustum culls too.
        close: { query: 'dist=34&cone=0', frames: 12 },
        // Play: the smallest clusters, which fit the silhouette better and pad more.
        small: { query: 'size=32', frames: 12 },
        // The largest: 3,363 clusters, not a multiple of the 64 threads a workgroup holds, so the pass starts 29
        // threads that are no cluster. three's shader returns for those; the counts agree only while it does.
        padded: { query: 'size=124', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [
            { atS: 2.5, query: 'freeze=1', label: 'Freeze, look behind' },
            { atS: 5, query: 'cull=0', label: 'Cluster culling off' },
        ],
        seconds: 7,
    },
    mount,
})
