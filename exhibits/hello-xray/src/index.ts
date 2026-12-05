import { CylinderGeometry, Matrix4, Mesh, PerspectiveCamera, Vector3 } from 'three'

import { PALETTE, computeTownBounds } from '@cutaway/core'
import { InstanceSet, OrbitRig, buildInstances } from '@cutaway/gfx'
import { catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { ISLAND_KINDS, ISLAND_RADIUS_M, LABELED_KINDS, layoutIsland } from './layout.ts'
import { createLesson } from './lesson.ts'
import { createIslandMaterial } from './scene.tsl.ts'
import { countInsideLens } from './technique.ts'

const projected = new Vector3()

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx

    // ----- World: one small island -----
    const placement = layoutIsland(ctx.rng.fork('island'))
    const models = ISLAND_KINDS.map((name) => gfx.artKit.model(name))
    const bounds = computeTownBounds(placement, models)
    const { data, runs } = buildInstances(
        placement,
        bounds,
        models,
        ISLAND_KINDS.map((name) => (name === 'bush' ? 0.14 : 0)),
    )
    const instances = new InstanceSet({
        kit: gfx.artKit,
        stage: gfx.stage,
        runs,
        data,
        wireOverlay: true,
        allowSeparate: true,
    })
    const islandGeometry = new CylinderGeometry(ISLAND_RADIUS_M, ISLAND_RADIUS_M * 0.72, 1.1, 48)
    islandGeometry.translate(0, -0.55, 0)
    const islandMaterial = createIslandMaterial(gfx.stage)
    const island = new Mesh(islandGeometry, islandMaterial)
    island.name = 'hello-xray-island'
    island.frustumCulled = false
    gfx.scene.add(island, instances.object)
    gfx.view.fogNearM = 60
    gfx.view.fogFarM = 120
    gfx.view.observerFogNearM = 80
    gfx.view.observerFogFarM = 160
    gfx.view.insetCaption = 'your camera'

    // ----- Controls -----
    const observing = panel.toggle({
        id: 'observer',
        label: 'Observer',
        value: false,
        primary: true,
    })
    const batching = panel.toggle({
        id: 'batch',
        label: 'Batching',
        value: true,
        primary: true,
        breakIt: true,
    })

    // ----- Cameras -----
    // A portrait phone sees a narrow slice, so step back and widen a little to keep the
    // whole island in frame.
    const narrow = Math.max(1, 1.25 / gfx.aspect)
    const orbit = new OrbitRig()
    orbit.target.set(0, 0.5, 0)
    orbit.distanceM = 12.5 * narrow ** 0.25
    orbit.pitchRad = 0.42
    orbit.minDistanceM = 4
    orbit.maxDistanceM = 30
    orbit.autoRotateRadPerS = 0.12
    const observer = new OrbitRig()
    observer.target.set(0, 1, 0)
    observer.distanceM = 24 * narrow ** 0.4
    observer.pitchRad = 0.62
    observer.minDistanceM = 10
    observer.maxDistanceM = 90
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => orbit.setPose(pose),
    )
    gfx.cameras.cull.fov = 42 * narrow ** 0.35
    gfx.cameras.cull.near = 0.3
    gfx.cameras.cull.far = 200
    gfx.cameras.cull.updateProjectionMatrix()
    // The gizmo shows your camera's frustum cut short, so it reads as an object, not a wall.
    const gizmoCamera = new PerspectiveCamera()
    gizmoCamera.name = 'hello-xray-gizmo-camera'
    const gizmoInverse = new Matrix4()

    // ----- HUD -----
    const drawCallsHud = hud.headline('draw calls')
    const objectsHud = hud.counter('objects', 'objects')
    const underLensHud = hud.counter('underLens', 'under the Lens')
    objectsHud.set(placement.count)
    const screenPoints = new Float32Array(placement.count * 2)

    ctx.lesson.setSteps(createLesson({ observing: () => observing.value, batching: () => batching.value }))

    let wasObserving = false
    let wasBatching = true

    return {
        update(dtS) {
            // The island keeps turning on the simulation clock, so pause really pauses it.
            orbit.yawRad += orbit.autoRotateRadPerS * dtS
        },

        frame(dtS) {
            const { intents } = ctx
            const { cameras, debugLens, debugObserver } = gfx
            const watching = observing.value
            if (watching && !wasObserving) {
                // Start where your camera will be in front of the island, not hidden behind it.
                observer.yawRad = orbit.yawRad + 0.9
                observer.glideFrom(cameras.cull)
                if (ctx.mode !== 'exhibit') {
                    observer.settle()
                }
            }
            wasObserving = watching
            cameras.frozen = watching

            // A drag turns whichever camera you are looking through.
            const spin = orbit.autoRotateRadPerS
            orbit.autoRotateRadPerS = 0
            if (watching) {
                observer.update(intents, dtS)
            } else {
                orbit.update(intents, dtS)
            }
            orbit.autoRotateRadPerS = spin
            orbit.apply(cameras.cull)
            if (watching) {
                observer.apply(cameras.observer)
            }
            cameras.update()

            // Break it: one draw call per object instead of one per model.
            if (batching.value !== wasBatching) {
                instances.setSeparate(!batching.value)
                wasBatching = batching.value
            }
            const lensOn = ctx.lens.mode.value !== 'off'
            instances.setWireOverlay(lensOn && batching.value)

            // ----- X-ray: boxes and labels under the Lens -----
            const view = cameras.view
            const width = gfx.renderer.domElement.clientWidth
            const height = gfx.renderer.domElement.clientHeight
            for (let i = 0; i < placement.count; i++) {
                const x = bounds.center[i * 3] ?? 0
                const y = bounds.center[i * 3 + 1] ?? 0
                const z = bounds.center[i * 3 + 2] ?? 0
                const hx = bounds.half[i * 3] ?? 0
                const hy = bounds.half[i * 3 + 1] ?? 0
                const hz = bounds.half[i * 3 + 2] ?? 0
                projected.set(x, y, z).project(view)
                const onScreen = projected.z < 1
                screenPoints[i * 2] = onScreen ? (projected.x * 0.5 + 0.5) * width : Number.NaN
                screenPoints[i * 2 + 1] = onScreen ? (0.5 - projected.y * 0.5) * height : Number.NaN
                if (!lensOn) {
                    continue
                }
                const kind = placement.kind[i] ?? 0
                const notable = kind < LABELED_KINDS
                debugLens.box(
                    x - hx,
                    y - hy,
                    z - hz,
                    x + hx,
                    y + hy,
                    z + hz,
                    notable ? PALETTE.nodeSplit.hex : PALETTE.drawn.hex,
                    !notable,
                )
                const model = models[kind]
                if (notable && model !== undefined) {
                    debugLens.label(
                        `${model.name.replace('_withoutBase', '')} · ${model.triangles} tris`,
                        x,
                        y + hy,
                        z,
                        PALETTE.nodeSplit.hex,
                    )
                }
            }
            underLensHud.set(
                countInsideLens(
                    {
                        mode: ctx.lens.mode.value,
                        x: ctx.lens.xCss,
                        y: ctx.lens.yCss,
                        radius: ctx.lens.radiusPx.value,
                    },
                    screenPoints,
                    placement.count,
                ),
            )

            // ----- X-ray: your own camera, seen from outside -----
            if (watching) {
                gizmoCamera.copy(cameras.cull, false)
                gizmoCamera.far = 2.4
                gizmoCamera.near = 0.4
                gizmoCamera.updateProjectionMatrix()
                gizmoCamera.updateMatrixWorld()
                gizmoInverse.multiplyMatrices(gizmoCamera.projectionMatrix, gizmoCamera.matrixWorldInverse).invert()
                debugObserver.frustum(gizmoInverse, gfx.clipZeroToOne, PALETTE.frustum.hex)
                const p = cameras.cull.position
                debugObserver.sphere(p.x, p.y, p.z, 0.25, PALETTE.frustum.hex)
                debugObserver.label('your camera', p.x, p.y + 0.5, p.z, PALETTE.frustum.hex)
            }

            // The headline is last frame's count: this frame's is not known until it is drawn.
            drawCallsHud.set(gfx.renderer.info.render.drawCalls)
        },

        dispose() {
            gfx.scene.remove(island, instances.object)
            instances.dispose()
            islandGeometry.dispose()
            islandMaterial.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('hello-xray'),
    lensDefault: 'circle',
    shots: {
        hook: { query: 'lensr=150&lx=0.5&ly=0.48', frames: 12 },
        observer: { query: 'observer=1&lens=off', frames: 12 },
        broken: { query: 'batch=0&lens=off', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [
            { atS: 2.5, query: 'lens=circle&lensr=150&lx=0.5&ly=0.48', label: 'Lens on' },
            { atS: 5, query: 'observer=1&lens=off', label: 'Observer' },
        ],
        seconds: 7,
    },
    mount,
})
