import { Vector3 } from 'three'
import type { Lighting } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { OrbitRig } from '@cutaway/gfx'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLighting, lightsNodeOf, readGrid, readLists } from './addon.ts'
import type { AddonGrid, AddonLighting } from './addon.ts'
import { heatOutput } from './heat.tsl.ts'
import { createLesson } from './lesson.ts'
import { LIGHT_REACH_M, MAX_LIGHTS, buildNightTown } from './scene.ts'
import { assignLights, countLists, sliceStartM } from './technique.ts'
import type { CellCounts, ClusterGrid } from './technique.ts'

/** The addon's cap on lights in one cell, as it ships. */
const CELL_CAP = 64
/** Frames between read-backs of the cell lists. */
const READ_EVERY = 6
/** Self-checks against technique.ts in a capture: a few, then the exhibit runs as it would. */
const CHECKS = 3

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx
    const { renderer } = gfx
    const still = ctx.mode === 'shot'

    // ----- Controls -----
    const freeze = panel.toggle({ id: 'freeze', label: 'Freeze', value: false, primary: true })
    const clustering = panel.toggle({ id: 'cluster', label: 'Clustering', value: true, primary: true, breakIt: true })
    panel.section('Cells')
    const tile = panel.choice({
        id: 'tile',
        label: 'Tile size, pixels',
        value: '32',
        options: ['16', '32', '64'].map((value) => ({ value, label: value })),
    })
    const slices = panel.slider({ id: 'slices', label: 'Depth slices', min: 4, max: 32, step: 4, value: 24 })
    panel.section('Lights')
    const lightCount = panel.slider({ id: 'lights', label: 'Lights', min: 32, max: MAX_LIGHTS, step: 32, value: 256 })
    ctx.params.register({ kind: 'bool', id: 'check', value: false })
    const checking = still || ctx.params.bool('check')

    // ----- The town and its lights -----
    const town = buildNightTown(ctx.rng)
    gfx.scene.add(town.group)
    town.move(0, lightCount.value)
    // The renderer's lighting is shared by every exhibit: keep the one we found, and put it back on the way out.
    const original: Lighting = renderer.lighting
    let lighting: Lighting = original
    let addon: AddonLighting | null = null
    let configured = ''
    let heatReady = false
    const configure = (): void => {
        const key = clustering.value ? `${tile.value}/${slices.value}` : 'one'
        if (key === configured) {
            return
        }
        configured = key
        addon?.dispose()
        // Break it: one tile as big as any screen and one slice. Every light in view is in the one cell.
        addon = clustering.value
            ? createLighting(MAX_LIGHTS, Number(tile.value), slices.value, CELL_CAP)
            : createLighting(MAX_LIGHTS, 8192, 1, MAX_LIGHTS)
        lighting = addon.lighting
        renderer.lighting = lighting
        heatReady = false
        for (const material of town.materials) {
            material.outputNode = null
            material.needsUpdate = true
        }
    }
    configure()

    // ----- Camera -----
    const orbit = new OrbitRig()
    orbit.target.set(0, 0, 0)
    orbit.distanceM = 62 / Math.min(1, gfx.aspect) ** 0.6
    orbit.pitchRad = 0.62
    orbit.minDistanceM = 12
    orbit.maxDistanceM = 160
    orbit.panEnabled = false
    orbit.autoRotateRadPerS = still ? 0 : 0.05
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => orbit.setPose(pose),
    )
    const observer = new OrbitRig()
    observer.panEnabled = false
    observer.maxDistanceM = 400
    const cull = gfx.cameras.cull
    cull.fov = 50
    cull.near = 1
    cull.far = 140
    cull.updateProjectionMatrix()
    gfx.view.insetCaption = 'what the frozen camera draws'
    gfx.view.fogNearM = 1e4
    gfx.view.fogFarM = 2e4

    // ----- HUD -----
    const meanHud = hud.headline('lights in a lit cell, on average')
    const mostHud = hud.counter('most', 'lights in the fullest cell')
    const cellsHud = hud.counter('cells', 'cells in the grid')
    const occupiedHud = hud.counter('occupied', 'cells with a light')
    const capHud = hud.counter('atCap', `cells at the cap of ${CELL_CAP}`)
    const lightsHud = hud.counter('lightsOn', 'lights in the scene')
    const agreeHud = checking ? hud.counter('disagree', 'addon and technique.ts disagree by') : null

    ctx.lesson.setSteps(
        createLesson({
            lensOn: () => ctx.lens.mode.value !== 'off',
            frozen: () => freeze.value,
            clustering: () => clustering.value,
        }),
    )

    // ----- Instruments: read the addon's lists back, and count them the technique's way too -----
    const gpu: CellCounts = { cells: 0, occupied: 0, entries: 0, most: 0, overCap: 0 }
    const cpu: CellCounts = { cells: 0, occupied: 0, entries: 0, most: 0, overCap: 0 }
    let perCell = new Uint16Array(1)
    const box = new Float32Array(6)
    const lightView = new Float32Array(MAX_LIGHTS * 4)
    const scratch = new Vector3()
    let reading = false
    let reads = 0
    let disagree = -1
    let checks = 0
    const read = async (grid: AddonGrid, expected: number): Promise<void> => {
        reading = true
        const lists = await readLists(renderer, grid)
        reading = false
        if (ctx.signal.aborted) {
            return
        }
        countLists(lists, grid.nx * grid.ny * grid.nz, grid.chunksPerCell, gpu)
        reads += 1
        disagree = expected < 0 ? disagree : Math.abs(gpu.entries - expected)
    }
    /** The technique's count for the culling camera and this grid. Only for the self-check: it is slow. */
    const countOnCpu = (grid: AddonGrid, cap: number): number => {
        cull.updateMatrixWorld()
        let n = 0
        for (let i = 0; i < lightCount.value; i++) {
            const light = town.lights[i]
            if (light === undefined) {
                continue
            }
            scratch.copy(light.position).applyMatrix4(cull.matrixWorldInverse)
            lightView.set([scratch.x, scratch.y, scratch.z, light.distance], n * 4)
            n += 1
        }
        const p = cull.projectionMatrix.elements
        const cells: ClusterGrid = {
            nx: grid.nx,
            ny: grid.ny,
            nz: grid.nz,
            nearM: cull.near,
            farM: cull.far,
            invFocalX: 1 / p[0],
            invFocalY: 1 / p[5],
        }
        if (perCell.length < grid.nx * grid.ny * grid.nz) {
            perCell = new Uint16Array(grid.nx * grid.ny * grid.nz)
        }
        return assignLights(lightView, n, cells, cap, perCell, box, cpu).entries
    }

    let wasFrozen = false
    let frames = 0
    return {
        update(dtS) {
            orbit.yawRad += orbit.autoRotateRadPerS * dtS
        },

        frame(dtS) {
            frames += 1
            configure()
            const frozen = freeze.value
            if (frozen && !wasFrozen) {
                observer.target.set(0, 0, 0)
                observer.yawRad = orbit.yawRad + 1.2
                observer.pitchRad = 0.75
                observer.distanceM = orbit.distanceM * 1.9
                observer.glideFrom(cull)
                if (still) {
                    observer.settle()
                }
            }
            wasFrozen = frozen
            gfx.cameras.frozen = frozen
            if (frozen) {
                observer.update(ctx.intents, dtS)
                observer.apply(gfx.cameras.observer)
            } else {
                const spin = orbit.autoRotateRadPerS
                orbit.autoRotateRadPerS = 0
                orbit.update(ctx.intents, dtS)
                orbit.autoRotateRadPerS = spin
            }
            orbit.apply(cull)
            gfx.cameras.update()

            // ----- The Lens: once the addon has built its grid, each lit material's output can read it -----
            const node = lightsNodeOf(lighting, gfx.scene)
            const grid = node === null ? null : readGrid(node)
            if (node !== null && grid !== null && !heatReady) {
                for (const material of town.materials) {
                    material.outputNode = heatOutput(gfx.stage, node)
                    material.needsUpdate = true
                }
                heatReady = true
            }
            if (grid !== null && !reading && frames % READ_EVERY === 0) {
                // The lists read back are from the frame's last render: the culling camera's, unless frozen. Only the
                // first few: the device pass mounts in a shot's state too, and must measure the addon, not this check.
                const check = checking && !frozen && checks < CHECKS
                checks += check ? 1 : 0
                const expected = check ? countOnCpu(grid, node?.maxLightsPerCluster ?? CELL_CAP) : -1
                void read(grid, expected)
            }

            // The lights move only now, after the check: the lists read back are from the last render, which saw the
            // lights where they were.
            town.move(ctx.clock.timeS, lightCount.value)

            // ----- X-ray: the frozen camera's frustum, its depth slices, and each light's reach -----
            if (frozen) {
                gfx.debugObserver.frustum(gfx.cameras.cullViewProjectionInverse, gfx.clipZeroToOne, PALETTE.frustum.hex)
                const nz = clustering.value ? slices.value : 1
                const sliceGrid: ClusterGrid = {
                    nx: 1,
                    ny: 1,
                    nz,
                    nearM: cull.near,
                    farM: cull.far,
                    invFocalX: 0,
                    invFocalY: 0,
                }
                const halfY = Math.tan((cull.fov * Math.PI) / 360)
                const halfX = halfY * cull.aspect
                for (let z = 1; z < nz; z++) {
                    const d = sliceStartM(z, sliceGrid)
                    drawRect(gfx.debugObserver, cull, d, halfX * d, halfY * d)
                }
                for (let i = 0; i < lightCount.value; i += 2) {
                    const light = town.lights[i]
                    if (light !== undefined) {
                        drawRing(gfx.debugObserver, light.position, LIGHT_REACH_M, light.color.getHex())
                    }
                }
            }

            // ----- HUD -----
            const mean = gpu.occupied === 0 ? 0 : gpu.entries / gpu.occupied
            meanHud.set(Math.round(mean), lightCount.value)
            mostHud.set(gpu.most)
            cellsHud.set(gpu.cells)
            occupiedHud.set(gpu.occupied)
            capHud.set(gpu.overCap)
            lightsHud.set(lightCount.value)
            agreeHud?.set(disagree)
        },

        // The lists have been read back since the Lens and the grid were set up.
        shotReady: () => heatReady && reads >= 1 && frames >= 12,

        dispose() {
            renderer.lighting = original
            addon?.dispose()
            town.dispose()
        },
    }
}

/** A rectangle across the culling camera's view, `depthM` in front of it: one depth slice's boundary. */
function drawRect(
    debug: ExhibitContext['gfx']['debug'],
    camera: ExhibitContext['gfx']['cameras']['cull'],
    depthM: number,
    halfXM: number,
    halfYM: number,
): void {
    const corners = [
        [-halfXM, -halfYM],
        [halfXM, -halfYM],
        [halfXM, halfYM],
        [-halfXM, halfYM],
    ].map(([x = 0, y = 0]) => new Vector3(x, y, -depthM).applyMatrix4(camera.matrixWorld))
    for (let i = 0; i < 4; i++) {
        const a = corners[i]
        const b = corners[(i + 1) % 4]
        if (a !== undefined && b !== undefined) {
            debug.line(a.x, a.y, a.z, b.x, b.y, b.z, PALETTE.frustum.hex, true)
        }
    }
}

/** A light's reach, as a ring at its height: a sphere drawn in one circle, to keep the lines few. */
function drawRing(debug: ExhibitContext['gfx']['debug'], at: Vector3, radiusM: number, hex: number): void {
    const segments = 16
    for (let s = 0; s < segments; s++) {
        const a = (s / segments) * Math.PI * 2
        const b = ((s + 1) / segments) * Math.PI * 2
        debug.line(
            at.x + Math.cos(a) * radiusM,
            at.y,
            at.z + Math.sin(a) * radiusM,
            at.x + Math.cos(b) * radiusM,
            at.y,
            at.z + Math.sin(b) * radiusM,
            hex,
        )
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('31-many-lights'),
    shots: {
        // The hook: the town at night, two hundred and fifty-six lights, a few in each cell.
        hook: { query: '', frames: 14 },
        // The reveal: the heat map of lights per cell over the whole view.
        lens: { query: 'lens=full', frames: 14 },
        // Freeze: the frustum cut into its slices, each light's reach a ring.
        frozen: { query: 'freeze=1', frames: 14 },
        // Break it: one cell. Every light in view is in it.
        broken: { query: 'cluster=0&lens=full', frames: 14 },
        // Play: big tiles and few slices. Cells fill up.
        coarse: { query: 'tile=64&slices=4&lights=512&lens=full', frames: 14 },
    },
    clip: {
        query: 'lens=off',
        beats: [
            { atS: 2.5, query: 'lens=wipe&lx=0.5', label: 'Lens: lights per cell' },
            { atS: 5, query: 'cluster=0', label: 'One cell for everything' },
        ],
        seconds: 7,
    },
    mount,
})
