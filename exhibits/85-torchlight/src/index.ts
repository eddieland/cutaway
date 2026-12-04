import { Vector3 } from 'three'
import type { PerspectiveCamera } from 'three'

import {
    AIR,
    BlockLight,
    HILL_X,
    HILL_Y,
    HILL_Z,
    countWrongLevels,
    fillHillBlocks,
    fillHillDensity,
    hillIndex,
    pickBlock,
} from '@cutaway/core'
import type { BlockHit, LightWave } from '@cutaway/core'
import { OrbitRig } from '@cutaway/gfx'
import { catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { buildTorchlight } from './scene.ts'
import {
    CELLS,
    LANTERN_LEVEL,
    MAX_TORCHES,
    TORCH_LEVELS,
    lanternPath,
    markRoofed,
    moveLight,
    packTexels,
    rideIndex,
    startingTorches,
} from './technique.ts'

/** The hill is E57's at its defaults. */
const HILL_SCALE = 12
const HILL_THRESHOLD = 0
const LANTERN_CELLS_PER_S = 4
const STARTING_TORCHES = 3
/** Ticks between the opening torches, so each flood is seen by itself. */
const TORCH_EVERY_TICKS = 40
/** How many cells either side of the Lens center get their level printed on the cut. */
const LABEL_REACH = 3

const eye = new Vector3()
const ray = new Vector3()

/** The line of sight through a point on screen: origin and direction into `out`. `ndc` runs -1..1. */
function screenRay(camera: PerspectiveCamera, ndcX: number, ndcY: number, out: Float32Array): void {
    eye.setFromMatrixPosition(camera.matrixWorld)
    ray.set(ndcX, ndcY, 0.5).unproject(camera).sub(eye).normalize()
    out.set([eye.x, eye.y, eye.z, ray.x, ray.y, ray.z])
}

function inHill(x: number, y: number, z: number): boolean {
    return x >= 0 && y >= 0 && z >= 0 && x < HILL_X && y < HILL_Y && z < HILL_Z
}

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud, intents } = ctx
    const instant = ctx.mode === 'shot'

    // ----- Controls -----
    const local = panel.toggle({ id: 'local', label: 'Local relight', value: true, primary: true, breakIt: true })
    panel.section('Light')
    const undo = panel.toggle({ id: 'undo', label: 'Flood the dark', value: true, breakIt: true })
    const brightness = panel.slider({
        id: 'level',
        label: 'Torch brightness',
        min: 0,
        max: TORCH_LEVELS.length - 1,
        step: 1,
        value: TORCH_LEVELS.length - 1,
        format: (at) => String(TORCH_LEVELS[at] ?? 15),
    })
    const lanternOn = panel.toggle({ id: 'lantern', label: 'Lantern', value: true })
    const slice = panel.slider({ id: 'slice', label: 'Lens cuts at', min: 2, max: HILL_Z - 3, step: 1, value: 34 })
    panel.button('New hill', () => ctx.params.set('seed', ctx.params.number('seed') + 1), { primary: true })

    // ----- World: the blocks, a level beside each, and the waves that carry a change -----
    const scene = buildTorchlight(gfx)
    const density = new Float32Array(CELLS)
    const blocks = new Uint8Array(CELLS)
    const roofed = new Uint8Array(CELLS)
    const light = new BlockLight(HILL_X, HILL_Y, HILL_Z, blocks)
    const scratch = new BlockLight(HILL_X, HILL_Y, HILL_Z, blocks)
    /** A tapped torch's flood, stepped a ring a tick so it can be watched. */
    const slow = light.createWave()
    /** The lantern's, settled at once: its pool must keep up with it. */
    const fast = light.createWave()
    const spare = scratch.createWave()
    const torches = new Int32Array(MAX_TORCHES)
    const opening = new Int32Array(STARTING_TORCHES)
    const path = new Int32Array(CELLS)
    const pathParent = new Int32Array(CELLS)
    const pathQueue = new Int32Array(CELLS)
    let torchCount = 0
    let openingCount = 0
    let openingPlaced = 0
    let pathLength = 0
    let rideS = 0
    let rideStep = -1
    /** The cell the lantern's light stands in, or -1 while it has none (off, or passing through a torch). */
    let lanternCell = -1
    let hillSeed = Number.NaN
    let levelWas = brightness.value
    let undoWas = undo.value
    let sliceWas = Number.NaN
    /** Levels changed since the texture was last sent. */
    let dirty = true
    let lit = 0
    let stale = 0
    let lanternRelit = 0
    let changeMs = 0
    let placedByTap = false
    let takenByTap = false

    const torchLevel = (): number => TORCH_LEVELS[brightness.value] ?? 15
    /** A torch's flood is watched a ring a tick, unless the whole hill is about to be redone anyway. */
    const wave = (): LightWave => (local.value ? slow : fast)

    /** Run one change to the torches and time it. `light.written` counts its cells from here on. */
    const change = (work: () => void): void => {
        // performance.now() only measures, for the HUD. Nothing is scheduled from it.
        const startMs = performance.now()
        light.written = 0
        work()
        if (!local.value) {
            // Break it: whatever changed, forget every level and flood the whole hill again.
            light.relightEverything(fast)
            light.written = CELLS
        } else if (instant) {
            light.settle(slow)
        }
        changeMs = performance.now() - startMs
        dirty = true
    }

    const placeTorch = (cell: number): void => {
        if (torchCount === MAX_TORCHES || blocks[cell] !== AIR || light.sources[cell] !== 0) {
            return
        }
        torches[torchCount++] = cell
        change(() => light.place(cell, torchLevel(), wave()))
        scene.setTorches(torches, torchCount)
    }

    const takeTorch = (cell: number): void => {
        const at = torches.subarray(0, torchCount).indexOf(cell)
        if (at === -1) {
            return
        }
        torches.copyWithin(at, at + 1, torchCount)
        torchCount -= 1
        change(() => {
            if (undo.value) {
                light.remove(cell, wave())
            } else {
                // Break it, the second way: the bug. Only the torch's own cell is cleared.
                light.removeByClearingItsCell(cell)
            }
        })
        scene.setTorches(torches, torchCount)
    }

    /** Carry the lantern's light to `next` (-1 puts it out). Its cells are counted apart from a torch's. */
    const moveLantern = (next: number): void => {
        // A torch already stands there: the lantern passes through with its own light out.
        const to = next >= 0 && light.sources[next] === 0 ? next : -1
        const torchWritten = light.written
        light.written = 0
        moveLight(light, fast, lanternCell, to, LANTERN_LEVEL, undo.value)
        if (!local.value) {
            light.relightEverything(fast)
            light.written = CELLS
        }
        lanternRelit = light.written
        light.written = torchWritten
        lanternCell = to
        dirty = true
    }

    const rebuildHill = (seed: number): void => {
        fillHillDensity({ seed, volumetric: true, scale: HILL_SCALE }, density)
        fillHillBlocks(density, HILL_THRESHOLD, blocks)
        markRoofed(blocks, roofed)
        scene.rebuild(blocks)
        light.sources.fill(0)
        light.relightEverything(fast)
        light.relightEverything(slow)
        light.written = 0
        torchCount = 0
        lanternCell = -1
        rideS = 0
        rideStep = -1
        pathLength = lanternPath(blocks, roofed, seed, pathParent, pathQueue, path)
        openingCount = startingTorches(blocks, roofed, seed, slice.value, STARTING_TORCHES, opening)
        openingPlaced = 0
        scene.setTorches(torches, 0)
        hillSeed = seed
        dirty = true
    }

    // ----- Camera: round the diorama, as E57's -----
    const orbit = new OrbitRig()
    orbit.target.set(HILL_X / 2, HILL_Y * 0.42, HILL_Z / 2)
    orbit.distanceM = 92 / Math.min(1, gfx.aspect) ** 0.45
    orbit.pitchRad = 0.5
    orbit.yawRad = 0.55
    orbit.minDistanceM = 20
    orbit.maxDistanceM = 260
    orbit.autoRotateRadPerS = instant ? 0 : 0.04
    gfx.view.fogNearM = 400
    gfx.view.fogFarM = 700

    // ----- HUD -----
    const relitHud = hud.headline(`cells relit, of ${CELLS.toLocaleString('en-US')}`)
    const litHud = hud.counter('lit', 'cells lit')
    const torchesHud = hud.counter('torches', 'torches')
    const lanternHud = hud.counter('lantern', 'cells relit by a lantern step')
    const staleHud = hud.counter('stale', 'cells lit by nothing')
    const changeHud = hud.counter('changeMs', 'last change', 'ms')

    ctx.lesson.setSteps(
        createLesson({
            placed: () => placedByTap,
            taken: () => takenByTap,
            lensOn: () => ctx.lens.mode.value !== 'off',
            local: () => local.value,
            undo: () => undo.value,
        }),
    )

    const sight = new Float32Array(6)
    const hit: BlockHit = { x: 0, y: 0, z: 0, beforeX: 0, beforeY: 0, beforeZ: 0 }
    /** What stops a tap's line of sight: rock, or a torch's cell. */
    const stops = (x: number, y: number, z: number): boolean => {
        if (!inHill(x, y, z)) {
            return false
        }
        const cell = hillIndex(x, y, z)
        return blocks[cell] !== AIR || (light.sources[cell] !== 0 && cell !== lanternCell)
    }

    /** A tap on a flame takes the torch; a tap on rock stands one in the air in front of it. */
    const tap = (ndcX: number, ndcY: number): void => {
        screenRay(gfx.cameras.view, ndcX, ndcY, sight)
        const [ox = 0, oy = 0, oz = 0, dx = 0, dy = 0, dz = 0] = sight
        if (!pickBlock(ox, oy, oz, dx, dy, dz, 600, stops, hit)) {
            return
        }
        const cell = hillIndex(hit.x, hit.y, hit.z)
        if (blocks[cell] === AIR) {
            takeTorch(cell)
            takenByTap = true
        } else if (inHill(hit.beforeX, hit.beforeY, hit.beforeZ)) {
            const before = hillIndex(hit.beforeX, hit.beforeY, hit.beforeZ)
            if (before !== lanternCell) {
                placeTorch(before)
                placedByTap = true
            }
        }
    }

    /** What the controls changed since last frame. */
    const refresh = (): void => {
        const seed = ctx.params.number('seed')
        if (seed !== hillSeed) {
            rebuildHill(seed)
        }
        if (brightness.value !== levelWas) {
            // Every torch takes the new brightness: each is taken and stood again, at once.
            levelWas = brightness.value
            change(() => {
                for (let t = 0; t < torchCount; t++) {
                    light.remove(torches[t] ?? 0, fast)
                    light.settle(fast)
                    light.place(torches[t] ?? 0, torchLevel(), fast)
                    light.settle(fast)
                }
            })
        }
        if (undo.value !== undoWas) {
            undoWas = undo.value
            if (undo.value) {
                // The bug is switched off: clean up the glow it left, without counting it as a change.
                const written = light.written
                light.relightEverything(fast)
                light.written = written
                dirty = true
            }
        }
        if (slice.value !== sliceWas) {
            sliceWas = slice.value
            scene.setSlice(slice.value)
        }
    }

    /** The level of each lit cell on the cut near the Lens center, as a number on it. */
    const labelLevels = (): void => {
        const canvas = gfx.renderer.domElement
        const ndcX = (ctx.lens.xCss / canvas.clientWidth) * 2 - 1
        const ndcY = 1 - (ctx.lens.yCss / canvas.clientHeight) * 2
        screenRay(gfx.cameras.view, ndcX, ndcY, sight)
        const [ox = 0, oy = 0, oz = 0, dx = 0, dy = 0, dz = 1] = sight
        const planeZ = slice.value + 0.5
        const along = (planeZ - oz) / (dz === 0 ? 1e-6 : dz)
        const centerX = Math.floor(ox + dx * along)
        const centerY = Math.floor(oy + dy * along)
        // A number needs about 22 pixels. Further out than that allows, every second or third cell is numbered.
        const view = gfx.cameras.view
        const pxPerCell = gfx.heightPx / (2 * Math.tan((view.fov * Math.PI) / 360) * Math.max(1, Math.abs(along)))
        const every = Math.max(1, Math.ceil(22 / pxPerCell))
        const reach = LABEL_REACH * every
        for (let y = centerY - reach; y <= centerY + reach; y += every) {
            for (let x = centerX - reach; x <= centerX + reach; x += every) {
                if (!inHill(x, y, slice.value)) {
                    continue
                }
                const level = light.levels[hillIndex(x, y, slice.value)] ?? 0
                if (level > 0) {
                    gfx.debugLens.label(String(level), x + 0.5, y + 0.5, planeZ, 0xffffff)
                }
            }
        }
    }

    refresh()
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => orbit.setPose(pose),
    )
    if (instant) {
        // A capture has no time to watch floods: the torches are all standing, and the lantern is well on its way.
        while (openingPlaced < openingCount) {
            placeTorch(opening[openingPlaced++] ?? 0)
        }
        if (lanternOn.value && pathLength > 1) {
            for (rideStep = 0; rideStep < 40; rideStep++) {
                moveLantern(path[rideIndex(rideStep, pathLength)] ?? -1)
            }
            rideS = (rideStep - 1) / LANTERN_CELLS_PER_S
        }
    }

    return {
        update(dtS) {
            // The opening torches arrive one at a time.
            if (openingPlaced < openingCount && ctx.clock.tick % TORCH_EVERY_TICKS === TORCH_EVERY_TICKS - 1) {
                placeTorch(opening[openingPlaced++] ?? 0)
            }
            // One ring of whatever flood a torch started.
            if (slow.busy) {
                const startMs = performance.now()
                light.step(slow)
                changeMs += performance.now() - startMs
                dirty = true
            }
            // The lantern rides a cell at a time, and its light goes with it.
            if (lanternOn.value && pathLength > 1) {
                rideS += dtS
                const step = Math.floor(rideS * LANTERN_CELLS_PER_S)
                if (step !== rideStep) {
                    rideStep = step
                    moveLantern(path[rideIndex(step, pathLength)] ?? -1)
                }
            } else if (lanternCell !== -1) {
                moveLantern(-1)
            }
        },

        frame(dtS) {
            refresh()
            orbit.update(intents, dtS)
            const cull = gfx.cameras.cull
            orbit.apply(cull)
            const far = orbit.distanceM * 3 + 200
            if (cull.far !== far) {
                cull.near = Math.max(0.5, orbit.distanceM * 0.02)
                cull.far = far
                cull.updateProjectionMatrix()
            }
            gfx.cameras.update()

            if (intents.tapCount > 0 && ctx.mode === 'exhibit') {
                const canvas = gfx.renderer.domElement
                tap((intents.tapX / canvas.clientWidth) * 2 - 1, 1 - (intents.tapY / canvas.clientHeight) * 2)
            }

            // The lantern's box glides between the cells its light steps through.
            const riding = lanternOn.value && pathLength > 1 && rideStep >= 0
            if (riding) {
                const from = path[rideIndex(rideStep, pathLength)] ?? 0
                const to = path[rideIndex(rideStep + 1, pathLength)] ?? 0
                const part = instant ? 0 : Math.min(1, Math.max(0, rideS * LANTERN_CELLS_PER_S - rideStep))
                const layer = HILL_X * HILL_Z
                const fx = from % HILL_X
                const fz = Math.floor(from / HILL_X) % HILL_Z
                const fy = Math.floor(from / layer)
                scene.setLantern(
                    fx + 0.5 + ((to % HILL_X) - fx) * part,
                    fy + 0.5 + (Math.floor(to / layer) - fy) * part,
                    fz + 0.5 + ((Math.floor(to / HILL_X) % HILL_Z) - fz) * part,
                    true,
                )
            } else {
                scene.setLantern(0, 0, 0, false)
            }

            // The picture's whole cost for a changed light: pack the levels and send one small texture.
            if (dirty) {
                dirty = false
                lit = packTexels(blocks, light.levels, scene.texels)
                scene.commitLevels()
                stale = undo.value || slow.busy ? 0 : countWrongLevels(light, scratch, spare)
            }
            if (ctx.lens.mode.value !== 'off') {
                labelLevels()
            }

            relitHud.set(light.written)
            litHud.set(lit)
            torchesHud.set(torchCount)
            lanternHud.set(lanternRelit)
            staleHud.set(stale)
            changeHud.set(changeMs)
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('85-torchlight'),
    shots: {
        // The hill by night: three torches and the lantern, each a pool that fades over fifteen blocks.
        hook: { query: '', frames: 12 },
        // The Lens cuts the hill open: the level of every lit cell on the cut, and on every face.
        lens: { query: 'lens=full', frames: 12 },
        // Break it: every change floods the whole hill again. The same picture, at 196,608 cells a change.
        relight: { query: 'local=0', frames: 12 },
        // Break it, the bug: a light is taken by clearing its own cell, and the lantern leaves its glow behind.
        bug: { query: 'undo=0', frames: 12 },
        // A dimmer torch: a smaller pool.
        dim: { query: 'level=0', frames: 12 },
    },
    clip: {
        query: 'lens=off',
        beats: [{ atS: 5, query: 'lens=full', label: 'Lens: the level of every cell' }],
        seconds: 8,
    },
    mount,
})
