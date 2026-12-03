import { Color } from 'three'

import {
    BOUNCE_LIGHT,
    BOUNCE_RAYS,
    BOUNCE_SEED,
    BOUNCE_SPACINGS_M,
    BOUNCE_WALL,
    TOWN_KINDS,
    bounceGridShape,
    buildBounceTown,
    createGatherRays,
    createProbeGrid,
    gatherProbe,
    isProbeManifest,
    moveBounceWall,
    parseProbeGrid,
    sampleProbes,
} from '@cutaway/core'
import type { ProbeGrid, ProbeGridEntry, ProbeManifest } from '@cutaway/core'
import { OrbitRig, ProbeField } from '@cutaway/gfx'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { buildBounceScene } from './scene.ts'
import { RELIGHT_PER_FRAME, createStaleSet, markAllStale, markStale, relight } from './technique.ts'
import type { StaleSet } from './technique.ts'

/** The dusk beyond the town: what the fog fades to. */
const DUSK = new Color(0.085, 0.075, 0.11)
/** The wall's own tour of the square, until the viewer takes the slider: radians a second. */
const WALL_RAD_PER_S = 0.42
/** Where the two readings are taken: this far in front of the wall's sunlit face, and behind it. */
const READ_AT_M = 0.35

/** A grid on show, with what the exhibit knows about it. */
interface Loaded {
    readonly grid: ProbeGrid
    readonly stale: StaleSet
    /** Where the wall was when the probes that are not stale were gathered. */
    litForOffsetM: number
    /** The bake's own numbers, or null for a grid gathered in the browser. */
    readonly baked: ProbeGridEntry | null
}

async function fetchManifest(ctx: ExhibitContext): Promise<ProbeManifest | null> {
    try {
        const response = await fetch(`${ctx.assetsUrl}probes.json`, { signal: ctx.signal })
        const manifest: unknown = response.ok ? await response.json() : null
        return isProbeManifest(manifest) ? manifest : null
    } catch {
        // No bake: the probes are gathered here instead, and the HUD says so.
        return null
    }
}

const luminance = (rgb: ArrayLike<number>): number =>
    (rgb[0] ?? 0) * 0.2126 + (rgb[1] ?? 0) * 0.7152 + (rgb[2] ?? 0) * 0.0722

async function mount(ctx: ExhibitContext): Promise<ExhibitInstance> {
    const { gfx, panel, hud } = ctx
    const { renderer, stage, passes } = gfx
    const still = ctx.mode === 'shot'

    // ----- Controls -----
    const bounce = panel.toggle({ id: 'bounce', label: 'Bounce', value: true, primary: true, breakIt: true })
    const visibility = panel.toggle({ id: 'seen', label: 'Visibility', value: true, primary: true })
    const relighting = panel.toggle({ id: 'relight', label: 'Relight', value: true, primary: true })
    const wallAt = panel.slider({
        id: 'wall',
        label: 'Wall',
        min: -BOUNCE_WALL.travelM,
        max: BOUNCE_WALL.travelM,
        step: 0.1,
        value: 0,
        unit: 'm',
    })
    const density = panel.choice({
        id: 'density',
        label: 'Probe spacing',
        value: '2',
        options: BOUNCE_SPACINGS_M.map((spacingM) => ({ value: String(spacingM), label: `${spacingM} m` })),
    })
    // The wall tours the square by itself until the viewer says where it should be.
    let touring = !still && wallAt.value === 0
    wallAt.onChange(() => {
        touring = false
    })

    // ----- The town, as the bake saw it -----
    const manifest = await fetchManifest(ctx)
    const baked = manifest !== null && manifest.seed === ctx.seed && ctx.seed === BOUNCE_SEED ? manifest : null
    const boxes = TOWN_KINDS.map((name) => gfx.artKit.model(name))
    const albedo = new Float32Array(TOWN_KINDS.length * 3).fill(0.5)
    albedo.set(manifest?.albedo.slice(0, albedo.length) ?? [])
    const town = buildBounceTown(ctx.seed, boxes, albedo)
    const rays = createGatherRays(BOUNCE_RAYS)

    // ----- The probes -----
    const densest = bounceGridShape(town.layout, Math.min(...BOUNCE_SPACINGS_M))
    const field = new ProbeField(densest.nx * densest.ny * densest.nz)
    const scene = buildBounceScene(stage, gfx.artKit, town, field, gfx.clipZeroToOne)
    gfx.scene.add(scene.group)
    const background = gfx.scene.background
    const stageColor = stage.stageColor.value.clone()
    gfx.scene.background = DUSK
    stage.stageColor.value.copy(DUSK)
    stage.islandRadiusM.value = scene.radiusM * 1.7
    gfx.view.fogNearM = 40
    gfx.view.fogFarM = 95

    const grids = new Map<string, Loaded>()
    let shown: Loaded | null = null
    let wanted = ''
    let ballsDirty = true

    /** The grid for a spacing: the baked file, or an empty grid with every probe waiting to be gathered. */
    const load = async (key: string): Promise<Loaded> => {
        const entry = baked?.grids.find((grid) => String(grid.spacingM) === key) ?? null
        if (baked !== null && entry !== null) {
            const response = await fetch(`${ctx.assetsUrl}${baked.dir}${entry.file}`, { signal: ctx.signal })
            const grid = parseProbeGrid(await response.arrayBuffer())
            return { grid, stale: createStaleSet(grid.count), litForOffsetM: 0, baked: entry }
        }
        const grid = createProbeGrid(bounceGridShape(town.layout, Number(key)))
        const stale = createStaleSet(grid.count)
        markAllStale(stale)
        return { grid, stale, litForOffsetM: wallOffsetM, baked: null }
    }
    const show = async (key: string): Promise<void> => {
        wanted = key
        let loaded = grids.get(key)
        if (loaded === undefined) {
            loaded = await load(key)
            grids.set(key, loaded)
        }
        if (wanted !== key || ctx.signal.aborted) {
            return
        }
        shown = loaded
        field.setGrid(loaded.grid)
        field.commit()
        scene.balls.count = loaded.grid.count
        ballsDirty = true
    }

    // ----- Camera -----
    const orbit = new OrbitRig()
    orbit.target.set(town.squareX, 0.9, town.squareZ)
    orbit.yawRad = 0.72
    orbit.pitchRad = 0.5
    orbit.distanceM = 15.5 / Math.min(1, gfx.aspect) ** 0.7
    orbit.minDistanceM = 4
    orbit.maxDistanceM = 70
    orbit.autoRotateRadPerS = still ? 0 : 0.03
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => orbit.setPose(pose),
    )
    const camera = gfx.cameras.cull
    camera.fov = 50
    camera.near = 0.3
    camera.far = 300
    camera.updateProjectionMatrix()

    // ----- HUD -----
    const headline = hud.headline('probes up to date')
    const staleHud = hud.counter('stale', 'probes holding old light')
    const solidHud = hud.counter('solid', 'probes inside a building')
    const shadeHud = hud.counter('shadowLight', "light in the wall's shadow, % of sunlit")
    const leakHud = hud.counter('leak', 'red behind the wall, % of in front')
    const bakeRaysHud = hud.counter('bakeRays', 'rays the bake cast')
    const bakeMsHud = hud.counter('bakeMs', 'the bake took', 'ms')
    const raysHud = hud.counter('rays', 'rays cast this frame')
    const relightHud = hud.counter('relightMs', 'relighting', 'ms')

    ctx.lesson.setSteps(
        createLesson({
            lensOn: () => ctx.lens.mode.value !== 'off',
            bounce: () => bounce.value,
            visibility: () => visibility.value,
            relight: () => relighting.value,
        }),
    )

    // ----- State -----
    let wallOffsetM = 0
    let shadowForOffsetM = Number.NaN
    let relightMsSmoothed = 0
    const inFront = new Float32Array(3)
    const behind = new Float32Array(3)
    const sunOnPaving = luminance(BOUNCE_LIGHT.sunColor) * BOUNCE_LIGHT.sun[1]
    const gatherAgain = (index: number): number => {
        if (shown === null) {
            return 0
        }
        const cast = gatherProbe(town.world, BOUNCE_LIGHT, rays, shown.grid, index, shown.grid)
        field.writeProbe(shown.grid, index)
        return cast
    }
    /** The wall's footprint at an offset, handed to `markStale`. */
    const markWall = (loaded: Loaded, offsetM: number): void => {
        const x = town.squareX + offsetM
        const halfL = BOUNCE_WALL.lengthM / 2
        const halfT = BOUNCE_WALL.thickM / 2
        markStale(loaded.grid, loaded.stale, x - halfL, town.squareZ - halfT, x + halfL, town.squareZ + halfT)
    }

    await show(density.value)

    return {
        update(dtS) {
            orbit.yawRad += orbit.autoRotateRadPerS * dtS
            if (touring) {
                // Across, hold, back, hold: the holds are when the probes catch up.
                const wave = Math.sin(ctx.clock.timeS * WALL_RAD_PER_S + 0.6) * 1.7
                wallOffsetM = BOUNCE_WALL.travelM * Math.min(1, Math.max(-1, wave))
            }
        },

        frame(dtS) {
            // ----- Camera -----
            const spin = orbit.autoRotateRadPerS
            orbit.autoRotateRadPerS = 0
            orbit.update(ctx.intents, dtS)
            orbit.autoRotateRadPerS = spin
            orbit.apply(camera)
            gfx.cameras.update()

            // ----- Controls -----
            if (!touring) {
                wallOffsetM = wallAt.value
            }
            if (density.value !== wanted) {
                void show(density.value)
            }
            field.uniforms.strength.value = bounce.value ? 1 : 0
            field.uniforms.visibility.value = visibility.value ? 1 : 0
            scene.balls.visible = ctx.lens.mode.value !== 'off'

            // ----- The wall moves: the world the rays see, the mesh, and which probes that spoils -----
            moveBounceWall(town, wallOffsetM)
            scene.moveWall(wallOffsetM)
            const wallX = town.squareX + wallOffsetM
            let raysCast = 0
            if (shown !== null) {
                const { grid, stale } = shown
                if (shown.litForOffsetM !== wallOffsetM) {
                    markWall(shown, shown.litForOffsetM)
                    markWall(shown, wallOffsetM)
                    shown.litForOffsetM = wallOffsetM
                    ballsDirty = true
                }
                // ----- Relight: a few stale probes a frame, nearest the wall first -----
                if (relighting.value && stale.count > 0) {
                    // performance.now() here only feeds the HUD. Nothing is scheduled from it.
                    const startMs = performance.now()
                    // A grid with no bake at all is filled faster: there is nothing to look at until it is.
                    const budget = shown.baked === null && stale.count > grid.count / 2 ? 24 : RELIGHT_PER_FRAME
                    raysCast = relight(grid, stale, budget, wallX, 0, town.squareZ, gatherAgain)
                    relightMsSmoothed = relightMsSmoothed * 0.9 + (performance.now() - startMs) * 0.1
                    field.commit()
                    ballsDirty = true
                }
                if (ballsDirty) {
                    ballsDirty = false
                    const state = scene.ballState.array
                    for (let index = 0; index < grid.count; index++) {
                        state[index] = grid.solid[index] === 1 ? 2 : (stale.flags[index] ?? 0)
                    }
                    scene.ballState.needsUpdate = true
                }

                // ----- Readings: the paving in front of the wall's sunlit face, and in its shadow behind -----
                const z = town.squareZ
                sampleProbes(grid, wallX, 0, z + READ_AT_M, 0, 1, 0, visibility.value, inFront)
                sampleProbes(grid, wallX, 0, z - READ_AT_M, 0, 1, 0, visibility.value, behind)
                const strength = bounce.value ? 1 : 0
                const sunlitPaving = sunOnPaving + luminance(inFront) * strength
                shadeHud.set(Math.round((100 * luminance(behind) * strength) / sunlitPaving))
                const redInFront = Math.max(1e-3, (inFront[0] ?? 0) - (inFront[1] ?? 0))
                leakHud.set(Math.round((100 * Math.max(0, (behind[0] ?? 0) - (behind[1] ?? 0))) / redInFront))

                let solid = 0
                for (let index = 0; index < grid.count; index++) {
                    solid += grid.solid[index] ?? 0
                }
                headline.set(grid.count - stale.count, grid.count)
                staleHud.set(stale.count)
                solidHud.set(solid)
                bakeRaysHud.set(shown.baked?.raysCast ?? 0)
                bakeMsHud.set(shown.baked?.bakeMs ?? 0)
            }
            raysHud.set(raysCast)
            relightHud.set(raysCast > 0 ? relightMsSmoothed : 0)

            // ----- The shadow pass: only when the wall has moved, because nothing else does -----
            if (shadowForOffsetM !== wallOffsetM) {
                shadowForOffsetM = wallOffsetM
                const { sun, sunUniforms } = scene
                sun.coordinateSystem = renderer.coordinateSystem
                sun.updateProjectionMatrix()
                sunUniforms.viewProjection.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse)
                const previous = renderer.getRenderTarget()
                passes.begin('shadow')
                renderer.setRenderTarget(scene.shadowTarget)
                renderer.render(scene.casters, sun)
                passes.end()
                renderer.setRenderTarget(previous)
            }
        },

        shotReady: () => shown !== null && wanted === density.value && (!relighting.value || shown.stale.count === 0),

        dispose() {
            gfx.scene.background = background
            stage.stageColor.value.copy(stageColor)
            scene.dispose()
            field.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('33-bounce'),
    shots: {
        hook: { query: 'lens=off', frames: 12 },
        lens: { query: 'lens=circle&lensr=210&lx=0.5&ly=0.55', frames: 12 },
        broken: { query: 'bounce=0&lens=off', frames: 12 },
        // From behind the wall, looking at its shadow: where the leak lands.
        leak: { query: 'seen=0&lens=off&cam=0_0.9_-3.75_3.86_0.5_13', frames: 12 },
        'no-leak': { query: 'lens=off&cam=0_0.9_-3.75_3.86_0.5_13', frames: 12 },
        stale: { query: 'wall=3&relight=0&lens=wipe&lx=0.62', frames: 12 },
        relit: { query: 'wall=3&lens=wipe&lx=0.62', frames: 12 },
        // The lens shot again, for the capture to run on WebGPU: the same picture from the other backend.
        webgpu: { query: 'lens=circle&lensr=210&lx=0.5&ly=0.55', frames: 12 },
        sparse: { query: 'density=3&lens=circle&lensr=210&lx=0.5&ly=0.55', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [
            { atS: 2.5, query: 'lens=circle', label: 'The probes' },
            { atS: 5, query: 'lens=off&bounce=0', label: 'Bounce off' },
        ],
        seconds: 7,
    },
    mount,
})
