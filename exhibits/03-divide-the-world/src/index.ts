import { TOWN_KINDS, createCullStats, createCullTrail, cullBvh, cullGrid, extractPlanes } from '@cutaway/core'
import type { KindBox } from '@cutaway/core'
import { OrbitRig } from '@cutaway/gfx'
import { Traveller, catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createBuilder } from './builder.ts'
import { createLesson } from './lesson.ts'
import type { BuildResult, StructuresResult, TownResult } from './protocol.ts'
import { DRAW_CAPACITY, KIND_COUNT, buildDividedScene } from './scene.ts'
import { cullEvery, groupByKind } from './technique.ts'
import { drawCullingCamera, drawTrail } from './xray.ts'

/** How high the traveller flies over the roofs, and how fast. */
const FLIGHT_HEIGHT_M = 6
const CRUISE_M_PER_S = 5

function isTown(result: BuildResult): result is TownResult {
    return result.job === 'town'
}

function isStructures(result: BuildResult): result is StructuresResult {
    return result.job === 'structures'
}

async function mount(ctx: ExhibitContext): Promise<ExhibitInstance> {
    const { gfx, panel, hud } = ctx
    ctx.params.register({ kind: 'number', id: 'n', value: 500_000, min: 10_000, max: 500_000, step: 10_000 })
    const total = ctx.params.number('n')

    // ----- Controls: one reveal, one break-it switch, a choice and two sliders to play with -----
    const observing = panel.toggle({ id: 'obs', label: 'Observer', value: false, primary: true })
    const divided = panel.toggle({ id: 'tree', label: 'Hierarchy', value: true, primary: true, breakIt: true })
    panel.section('Divide the world')
    const structure = panel.choice({
        id: 'with',
        label: 'With a',
        value: 'tree',
        options: [
            { value: 'tree', label: 'tree of boxes' },
            { value: 'grid', label: 'uniform grid' },
        ],
    })
    const leaf = panel.slider({
        id: 'leaf',
        label: 'Leaf size',
        min: 3,
        max: 9,
        step: 1,
        value: 5,
        format: (step) => `${2 ** step} objects`,
    })
    panel.section('Frustum')
    const far = panel.slider({ id: 'far', label: 'Far plane', min: 20, max: 200, step: 5, value: 70, unit: ' m' })

    // ----- The world, scattered and divided in a worker before the first frame -----
    const builder = createBuilder()
    // Plain numbers only: a kit model also holds its geometry, which cannot be posted to a worker.
    const boxes: KindBox[] = TOWN_KINDS.map((name) => {
        const { min, max } = gfx.artKit.model(name)
        return { min, max }
    })
    const town = await builder.run({ job: 'town', seed: ctx.seed, count: total, boxes }, ctx.signal)
    const first = await builder.run({ job: 'structures', leafSize: 2 ** leaf.value }, ctx.signal)
    if (!isTown(town) || !isStructures(first)) {
        throw new Error('the build worker answered the wrong question')
    }
    let structures = first
    const scene = buildDividedScene(gfx, town)
    const { instances } = scene
    const { center, half } = town.bounds
    /** A new leaf size: the worker builds both structures again, and the old ones serve until it has. */
    const rebuild = async (): Promise<void> => {
        try {
            const next = await builder.run({ job: 'structures', leafSize: 2 ** leaf.value }, ctx.signal)
            // Only the answer to the newest question is kept.
            if (isStructures(next) && next.leafSize === 2 ** leaf.value) {
                structures = next
            }
        } catch {
            // The exhibit was closed while the worker was busy.
        }
    }
    leaf.onChange(() => void rebuild())

    // ----- Cameras: a low flight over the town, and the observer above it -----
    const traveller = new Traveller(ctx, 0, 0, 0.9)
    const walk = traveller.walk
    walk.eyeHeightM = FLIGHT_HEIGHT_M
    walk.limitX = scene.halfW
    walk.limitZ = scene.halfD
    if (ctx.params.vector('cam').every((value) => value === 0)) {
        walk.pitchRad = -0.3
    }
    const observer = new OrbitRig()
    observer.panEnabled = false
    observer.minDistanceM = 30
    observer.maxDistanceM = 900
    observer.minPitchRad = 0.3
    observer.pitchRad = 0.95
    observer.yawRad = 0.4
    observer.distanceM = 150 / Math.min(1, gfx.aspect) ** 0.5
    ctx.bindPose(
        'over',
        6,
        () => observer.getPose(),
        (pose) => observer.setPose(pose),
    )
    gfx.view.insetCaption = 'your view'

    // ----- HUD -----
    const testsHud = hud.headline('tests this frame')
    const drawnHud = hud.counter('drawn', 'objects drawn')
    const untestedHud = hud.counter('untested', 'of them, never tested')
    const inHud = hud.counter('groupsIn', 'groups taken whole')
    const outHud = hud.counter('groupsOut', 'groups skipped whole')
    const splitHud = hud.counter('groupsSplit', 'groups looked inside')
    const cullMsHud = hud.counter('cullMs', 'cull', 'ms')
    const buildMsHud = hud.counter('buildMs', 'built in a worker, ms')
    const boxesHud = hud.counter('boxes', 'boxes under the Lens')
    let cullMsSmoothed = 0

    ctx.lesson.setSteps(
        createLesson({
            lensOn: () => ctx.lens.mode.value !== 'off',
            observing: () => observing.value,
            divided: () => divided.value,
        }),
    )

    // Everything the frame loop writes into, made once.
    const planes = new Float32Array(24)
    const visible = new Uint32Array(DRAW_CAPACITY)
    const runFirst = new Uint32Array(KIND_COUNT)
    const runCount = new Uint32Array(KIND_COUNT)
    const cursor = new Uint32Array(KIND_COUNT)
    const stats = createCullStats()
    const trail = createCullTrail(8192)
    let wasObserving = false
    let frames = 0

    return {
        update(dtS) {
            traveller.step(dtS, CRUISE_M_PER_S)
        },

        frame(dtS) {
            frames += 1
            const watching = observing.value

            // ----- Cameras -----
            if (watching && !wasObserving) {
                observer.glideFrom(gfx.cameras.cull)
                if (ctx.mode !== 'exhibit') {
                    observer.settle()
                }
            }
            wasObserving = watching
            gfx.cameras.frozen = watching
            if (watching) {
                observer.update(ctx.intents, dtS)
            }
            const cull = gfx.cameras.cull
            if (cull.far !== far.value) {
                cull.far = far.value
                cull.updateProjectionMatrix()
            }
            // Fog ends just inside the far plane, so objects fade out instead of popping.
            gfx.view.fogNearM = far.value * 0.5
            gfx.view.fogFarM = far.value * 0.97
            gfx.view.observerFogNearM = observer.distanceM * 1.8
            gfx.view.observerFogFarM = observer.distanceM * 5
            traveller.frame(!watching)
            // The observer looks at the middle of what the traveller sees.
            const reach = far.value * 0.45
            observer.target.set(walk.x + traveller.faceX * reach, 0, walk.z + traveller.faceZ * reach)
            if (watching) {
                observer.apply(gfx.cameras.observer)
            }
            gfx.cameras.update()

            // ----- The technique -----
            // performance.now() here only feeds the HUD. Nothing is scheduled from it.
            const startMs = performance.now()
            extractPlanes(gfx.cameras.cullViewProjection.elements, gfx.clipZeroToOne, planes)
            const useGrid = structure.value === 'grid'
            let seen: number
            if (!divided.value) {
                // Break it: one test per object that exists.
                trail.length = 0
                seen = cullEvery(planes, center, half, total, visible, stats)
            } else if (useGrid) {
                seen = cullGrid(structures.grid, planes, center, half, visible, stats, trail)
            } else {
                seen = cullBvh(structures.bvh, planes, center, half, visible, stats, trail)
            }
            // From "which objects" to "which draws": one stretch of the slot list per kind.
            groupByKind(visible, seen, town.kind, instances.slots, runFirst, runCount, cursor)
            for (let k = 0; k < KIND_COUNT; k++) {
                instances.setDrawn(k, runFirst[k] ?? 0, runCount[k] ?? 0)
            }
            instances.commit()
            cullMsSmoothed = cullMsSmoothed * 0.9 + (performance.now() - startMs) * 0.1

            // ----- X-ray -----
            let boxesDrawn = 0
            if (ctx.lens.mode.value !== 'off' && divided.value) {
                boxesDrawn = useGrid
                    ? drawTrail(gfx.debugLens, trail, structures.grid.bounds, null)
                    : drawTrail(gfx.debugLens, trail, structures.bvh.bounds, structures.bvh.left)
            }
            scene.volume.object.visible = watching
            if (watching) {
                drawCullingCamera(gfx, scene)
            }

            // ----- HUD -----
            testsHud.set(stats.tests, total)
            drawnHud.set(seen)
            untestedHud.set(stats.untested)
            inHud.set(stats.wholeIn)
            outHud.set(stats.wholeOut)
            splitHud.set(stats.split)
            cullMsHud.set(cullMsSmoothed)
            buildMsHud.set(Math.round(town.buildMs + (useGrid ? structures.gridMs : structures.bvhMs)))
            boxesHud.set(boxesDrawn)
        },

        // The HUD's text is refreshed every tenth frame; a capture waits for it.
        shotReady: () => frames >= 12,

        dispose() {
            builder.dispose()
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('03-divide-the-world'),
    shots: {
        hook: { query: '', frames: 12 },
        // The reveal: from above, with the Lens over everything.
        boxes: { query: 'obs=1&lens=full', frames: 12 },
        // The same with a grid in place of the tree.
        grid: { query: 'with=grid&obs=1&lens=full', frames: 12 },
        // Break it: every object tested, every frame.
        broken: { query: 'tree=0', frames: 12 },
        // Play: big leaves. Fewer boxes, more objects tested one by one.
        coarse: { query: 'leaf=9&obs=1&lens=full', frames: 12 },
        // The Lens from where you fly: only boxes in view can be seen from here.
        lens: { query: 'lens=full', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [
            { atS: 2.5, query: 'obs=1&lens=full', label: 'From above, Lens on' },
            { atS: 5, query: 'tree=0', label: 'Hierarchy off' },
        ],
        seconds: 7,
    },
    mount,
})
