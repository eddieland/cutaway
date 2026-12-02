import { Vector3 } from 'three'

import { hashCell, hashToFloat, nextHash } from '@cutaway/core'
import { OrbitRig } from '@cutaway/gfx'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createFlowGpu } from './flow-gpu.tsl.ts'
import { createLesson } from './lesson.ts'
import { HALF_H_M, HALF_W_M, buildFlowScene } from './scene.ts'
import {
    CELL_M,
    MAP_HEIGHT,
    MAP_WIDTH,
    SPAWN_COLUMNS,
    agentsForGpu,
    agentsFromGpu,
    buildOpeningWalls,
    createFlowWorld,
    packField,
    sealedCells,
    setAgentCount,
    setWallBlock,
    tick,
} from './technique.ts'
import { drawEnds, drawSealed, drawWork } from './xray.ts'

/** The most agents the script steps. The catalogue's hook; the default is lower (D42). */
const CAPACITY = 50_000
/** The most the GPU steps, on a device that has compute: the count raised, as D42 promised. */
const GPU_CAPACITY = 200_000
/** Ticks between the walls the hook builds for itself, and how many it keeps standing. */
const AUTOPILOT_TICKS = 150
const AUTOPILOT_BLOCKS = 5
const OPENING_TICKS = 240
/** How hard an agent leans away from a fuller cell, per agent of difference. */
const SPREAD_M_PER_S = 0.35

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx
    const hero = ctx.mode === 'hero'

    // ----- Controls: the break-it switch, and three sliders to play with -----
    const useField = panel.toggle({ id: 'field', label: 'Flow field', value: true, primary: true, breakIt: true })
    // The compute version of the step, where there is compute. The script is the comparison.
    const gpuCapable = gfx.tier === 'full'
    const stepBy = gpuCapable
        ? panel.choice({
              id: 'stepper',
              label: 'Agents stepped by',
              value: 'script',
              primary: true,
              options: [
                  { value: 'script', label: 'script' },
                  { value: 'gpu', label: 'GPU' },
              ],
          })
        : null
    panel.section('Crowd')
    const agentCount = panel.slider({
        id: 'n',
        label: 'Agents',
        min: 1000,
        max: gpuCapable ? GPU_CAPACITY : CAPACITY,
        step: 1000,
        value: hero ? 12_000 : 20_000,
    })
    const searchers = panel.slider({
        id: 'search',
        label: 'Agents that may search, with the field off',
        min: 50,
        max: 1000,
        step: 50,
        value: 200,
    })
    panel.section('Map')
    const slice = panel.slider({
        id: 'slice',
        label: 'Re-solve budget',
        min: 20,
        max: 6000,
        step: 20,
        value: 120,
        unit: ' cells / tick',
    })
    const brush = panel.slider({ id: 'brush', label: 'Wall size', min: 1, max: 7, step: 2, value: 3, unit: ' m' })
    // A capture can ask for one wall to be built on the second tick, to catch the ripple mid-way.
    ctx.params.register({ kind: 'number', id: 'drop', value: 0, min: 0, max: 1, step: 1 })
    const dropAtStart = ctx.params.number('drop') === 1

    // ----- World -----
    const world = createFlowWorld(ctx.seed, gpuCapable ? GPU_CAPACITY : CAPACITY)
    buildOpeningWalls(world)
    setAgentCount(world, Math.min(agentCount.value, CAPACITY))
    // Four seconds of walking before the first frame, so the hook opens on a crowd already parted round the
    // blocks and drawn towards the gate, not on the even scatter it starts from.
    for (let t = 0; t < OPENING_TICKS; t++) {
        tick(world, ctx.clock.stepS, {
            useField: true,
            searchers: 0,
            sliceCells: Infinity,
            spreadMPerS: SPREAD_M_PER_S,
        })
    }
    const gpu = gpuCapable ? createFlowGpu(GPU_CAPACITY, MAP_WIDTH, MAP_HEIGHT, CELL_M, SPAWN_COLUMNS) : null
    const scene = buildFlowScene(gfx, CAPACITY, gpu)
    const packed = new Uint32Array(MAP_WIDTH * MAP_HEIGHT)
    const uploadField = (): void => {
        if (gpu === null) {
            return
        }
        packField(world, packed)
        const array = gpu.field.array
        if (array instanceof Uint32Array) {
            array.set(packed)
        }
        gpu.field.needsUpdate = true
    }
    /** True while the GPU's agents are being read back for the script to carry on from. */
    let syncing = false
    let onGpu = false
    const gpuArrays = (): { a: Float32Array; b: Float32Array } | null => {
        const a = gpu?.agentsA.array
        const b = gpu?.agentsB.array
        return a instanceof Float32Array && b instanceof Float32Array ? { a, b } : null
    }
    const toGpu = (): void => {
        const arrays = gpuArrays()
        if (gpu === null || arrays === null) {
            return
        }
        // Every place the GPU has is filled now: the slider then only changes how many are stepped and drawn.
        agentsForGpu(world, arrays.a, arrays.b, GPU_CAPACITY)
        gpu.agentsA.needsUpdate = true
        gpu.agentsB.needsUpdate = true
        uploadField()
    }
    const fromGpu = async (): Promise<void> => {
        if (gpu === null) {
            return
        }
        syncing = true
        const [a, b] = await Promise.all([
            gfx.renderer.getArrayBufferAsync(gpu.agentsA),
            gfx.renderer.getArrayBufferAsync(gpu.agentsB),
        ])
        if (ctx.signal.aborted) {
            return
        }
        agentsFromGpu(world, new Float32Array(a), new Float32Array(b), Math.min(agentCount.value, CAPACITY))
        scene.showGpuAgents(0)
        syncing = false
    }
    scene.syncWalls(world)
    scene.syncField(world)
    let wallsDirty = false
    let fieldDirty = false
    let taps = 0
    panel.button('Clear walls', () => {
        for (let cy = 0; cy < MAP_HEIGHT; cy++) {
            for (let cx = 0; cx < MAP_WIDTH; cx++) {
                setWallBlock(world, cx, cy, 1, false)
            }
        }
        wallsDirty = true
    })

    // ----- Camera: the map fills the screen; on a portrait screen it is seen end on, flowing away -----
    const portrait = gfx.aspect < 1
    const orbit = new OrbitRig()
    orbit.yawRad = portrait ? -Math.PI / 2 : 0
    orbit.pitchRad = portrait ? 0.95 : 1.02
    orbit.distanceM = portrait ? 160 / gfx.aspect ** 0.5 : Math.max(110, 270 / gfx.aspect)
    // The HUD covers the top of a portrait screen and the panel the right of a wide one, so look past the
    // map's middle: the map sits lower on the one, further left on the other, and the gate stays in view.
    orbit.target.set(portrait ? 12 : 24, 0, portrait ? 0 : 4)
    orbit.minDistanceM = 12
    orbit.maxDistanceM = 320
    orbit.minPitchRad = 0.25
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => orbit.setPose(pose),
    )
    const cull = gfx.cameras.cull
    cull.fov = 40
    cull.near = 0.5
    cull.far = 900
    cull.updateProjectionMatrix()
    gfx.view.fogNearM = 500
    gfx.view.fogFarM = 880
    gfx.stage.islandRadiusM.value = 1e6

    // ----- HUD -----
    const routedHud = hud.headline('agents finding their way')
    const pathCellsHud = hud.counter('pathCells', 'path cells / tick')
    const solveCellsHud = hud.counter('solveCells', 'cells in the last re-solve')
    const simMsHud = hud.counter('simMs', 'simulation, main thread', 'ms')
    const gpuAgentsHud = gpuCapable ? hud.counter('gpuAgents', 'stepped on the GPU / tick') : null
    const blockedHud = hud.counter('blocked', 'walked into a wall')
    const sealedHud = hud.counter('sealed', 'cells sealed off')
    const wallsHud = hud.counter('walls', 'wall cells')
    let simMsSmoothed = 0
    let blockedRecently = 0
    let sealed = 0
    let solvesSeen = world.solver.solves

    ctx.lesson.setSteps(
        createLesson({
            taps: () => taps,
            lensOn: () => ctx.lens.mode.value !== 'off',
            usingField: () => useField.value,
        }),
    )

    // ----- The hook's own walls, until the viewer builds one -----
    const autoBlocks: number[] = []
    let autopilot = ctx.mode !== 'shot'
    let autoHash = hashCell(ctx.seed, 2121, 0)
    const autoBuild = (): void => {
        if (autoBlocks.length >= AUTOPILOT_BLOCKS * 2) {
            const cy = autoBlocks.pop() ?? 0
            const cx = autoBlocks.pop() ?? 0
            setWallBlock(world, cx, cy, 5, false)
        }
        autoHash = nextHash(autoHash)
        const cx = 20 + Math.floor(hashToFloat(autoHash) * (MAP_WIDTH - 40))
        autoHash = nextHash(autoHash)
        const cy = 8 + Math.floor(hashToFloat(autoHash) * (MAP_HEIGHT - 16))
        setWallBlock(world, cx, cy, 5, true)
        autoBlocks.unshift(cx, cy)
        wallsDirty = true
    }

    const ray = new Vector3()
    /** The cell under a point of the canvas, or null when the ray misses the map. */
    const cellAt = (xCss: number, yCss: number): { cx: number; cy: number } | null => {
        const canvas = gfx.renderer.domElement
        const camera = gfx.cameras.view
        ray.set((xCss / canvas.clientWidth) * 2 - 1, 1 - (yCss / canvas.clientHeight) * 2, 0.5).unproject(camera)
        ray.sub(camera.position)
        if (ray.y >= -1e-6) {
            return null
        }
        const t = -camera.position.y / ray.y
        const cx = Math.floor((camera.position.x + ray.x * t + HALF_W_M) / CELL_M)
        const cy = Math.floor((camera.position.z + ray.z * t + HALF_H_M) / CELL_M)
        return cx >= 0 && cy >= 0 && cx < MAP_WIDTH && cy < MAP_HEIGHT ? { cx, cy } : null
    }

    return {
        update(dtS) {
            const wantGpu = stepBy?.value === 'gpu' && useField.value
            if (wantGpu !== onGpu) {
                onGpu = wantGpu
                if (onGpu) {
                    toGpu()
                } else {
                    void fromGpu()
                }
            }
            if (syncing) {
                return
            }
            if (onGpu && gpu !== null) {
                // The field is still solved here, a slice a tick; the agents are stepped there.
                const startMs = performance.now()
                world.pathCells = world.solver.step(slice.value)
                const n = agentCount.value
                gpu.count.count = n
                gpu.step.count = n
                gpu.uniforms.dt.value = dtS
                gpu.uniforms.spread.value = SPREAD_M_PER_S
                gpu.uniforms.seed.value = ctx.seed
                gfx.passes.begin('step')
                void gfx.renderer.compute([gpu.clear, gpu.count, gpu.step])
                gfx.passes.end()
                simMsSmoothed = simMsSmoothed * 0.9 + (performance.now() - startMs) * 0.1
                if (world.solver.solving || world.solver.solves !== solvesSeen) {
                    fieldDirty = true
                }
                if (world.solver.solves !== solvesSeen) {
                    solvesSeen = world.solver.solves
                    sealed = sealedCells(world)
                }
                return
            }
            const scriptCount = Math.min(agentCount.value, CAPACITY)
            if (world.count !== scriptCount) {
                setAgentCount(world, scriptCount)
            }
            if (autopilot && ctx.clock.tick % AUTOPILOT_TICKS === AUTOPILOT_TICKS - 30) {
                autoBuild()
            }
            if (dropAtStart && ctx.clock.tick === 1) {
                setWallBlock(world, 70, 31, 5, true)
                wallsDirty = true
            }
            // With the field off a tick can cost more than a frame. One step a frame then: the simulation
            // slows down instead of the page stopping.
            ctx.clock.maxStepsPerFrame = useField.value ? 4 : 1

            // performance.now() only feeds the HUD. Nothing is scheduled from it.
            const startMs = performance.now()
            tick(world, dtS, {
                useField: useField.value,
                searchers: searchers.value,
                sliceCells: slice.value,
                spreadMPerS: SPREAD_M_PER_S,
            })
            simMsSmoothed = simMsSmoothed * 0.9 + (performance.now() - startMs) * 0.1
            blockedRecently = Math.max(world.blocked, blockedRecently * 0.97)
            if (world.solver.solving || world.solver.solves !== solvesSeen) {
                fieldDirty = true
            }
            if (world.solver.solves !== solvesSeen) {
                solvesSeen = world.solver.solves
                sealed = sealedCells(world)
            }
        },

        frame(dtS) {
            const { intents } = ctx
            // A tap builds a block of wall, or clears one if it lands on a wall.
            if (intents.tapCount > 0 && ctx.mode === 'exhibit') {
                const cell = cellAt(intents.tapX, intents.tapY)
                if (cell !== null) {
                    const clearing = world.grid.walls[cell.cy * MAP_WIDTH + cell.cx] === 1
                    if (setWallBlock(world, cell.cx, cell.cy, brush.value, !clearing) > 0) {
                        taps += 1
                        autopilot = false
                        wallsDirty = true
                    }
                }
            }
            if (wallsDirty) {
                wallsDirty = false
                fieldDirty = true
                scene.syncWalls(world)
            }
            if (fieldDirty) {
                fieldDirty = false
                scene.syncField(world)
                if (onGpu) {
                    uploadField()
                }
            }
            let walking = useField.value ? world.count : Math.min(world.count, searchers.value)
            if (onGpu && !syncing) {
                walking = agentCount.value
                scene.showGpuAgents(walking)
            } else if (!syncing) {
                scene.syncAgents(world, walking)
            }
            gpuAgentsHud?.set(onGpu ? walking : 0)

            orbit.autoRotateRadPerS = hero ? 0.03 : 0
            orbit.update(intents, dtS)
            orbit.apply(cull)
            gfx.cameras.update()

            routedHud.set(walking, agentCount.value)
            pathCellsHud.set(world.pathCells)
            solveCellsHud.set(world.solver.cellsLastSolve)
            simMsHud.set(simMsSmoothed)
            blockedHud.set(Math.round(blockedRecently))
            sealedHud.set(sealed)
            wallsHud.set(world.wallCells)

            drawEnds(gfx)
            drawWork(gfx, world, useField.value, walking)
            if (sealed > 0) {
                drawSealed(gfx, world)
            }
        },

        dispose() {
            scene.dispose()
            gpu?.clear.dispose()
            gpu?.count.dispose()
            gpu?.step.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('21-flow'),
    shots: {
        // The hook: the crowd pouring round the opening blocks, and no path-finding going on at all.
        hook: { query: '', frames: 12 },
        // The reveal: the whole map under the Lens, a colour and an arrow per cell.
        lens: { query: 'lens=full&cam=30_0_2_0_1.1_46', frames: 12 },
        // A wall has just landed: the re-solve caught part-way, new answers behind the wavefront.
        ripple: { query: 'lens=full&drop=1&slice=60&cam=22_0_2_0_1.15_70', frames: 14 },
        // Break it: a path search per agent. Two hundred walk; the rest wait.
        broken: { query: 'field=0', frames: 12 },
        // The compute version: the same field, the step on the GPU, ten times the crowd. Needs the full tier.
        gpu: { query: 'stepper=gpu&n=200000', frames: 14 },
    },
    clip: {
        query: 'lens=off',
        beats: [{ atS: 3, query: 'lens=full', label: 'Lens: the flow field' }],
        seconds: 7,
    },
    mount,
})
