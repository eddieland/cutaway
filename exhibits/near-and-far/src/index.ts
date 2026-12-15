import { ReadbackBuffer } from 'three/webgpu'

import { CUT_NEAR_M, PALETTE, extractPlanes, pixelsPerRadian } from '@cutaway/core'
import { CLUSTER_DRAW_ARGS, CLUSTER_LISTS, OrbitRig } from '@cutaway/gfx'
import { catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import {
    COUNT_ONE_LEVEL,
    COUNT_OUT_OF_STEP,
    COUNT_SWAPS,
    COUNT_TRIANGLES,
    countLevelTriangles,
    counterWords,
    createSwapWindow,
    disagreement,
    levelsDrawn,
} from './counters.ts'
import { groundHeightM, nearestGroundM } from './ground.ts'
import { createLesson } from './lesson.ts'
import { openEdges } from './open-edges.ts'
import {
    DISTANCE_STEPS,
    FOV_DEG,
    HILL_PITCH_RAD,
    MIN_PITCH_RAD,
    NEAR_DISTANCE_M,
    OBSERVER_PITCH_RAD,
    distanceAtStep,
    farDistanceM,
    farPlaneM,
    hillDistanceM,
    observerStand,
    stepAtDistance,
} from './pose.ts'
import type { ObserverStand } from './pose.ts'
import { loadIsland } from './scene.ts'
import { HYSTERESIS, countClusters, pickOneLevel } from './technique.ts'
import type { CutCounts, CutView } from './technique.ts'

/** The "Allowed error" control's positions, in CSS pixels. The URL holds the position, as E2.6's does. */
const ALLOWED_PX_STEPS = [0.25, 0.5, 1, 2, 4, 8, 16]
const DEFAULT_ALLOWED_PX = 1
/** Self-checks against technique.ts in a capture: a few, then the exhibit runs as it would. */
const CHECKS = 4
/** "Swapped in the last second" is over this many fixed steps of the clock. */
const SWAP_STEPS = 60
/** How far the observer may pull back, at the least. */
const OBSERVER_REACH_M = 900
const FOV_RAD = (FOV_DEG * Math.PI) / 180

async function mount(ctx: ExhibitContext): Promise<ExhibitInstance> {
    const { gfx, panel, hud } = ctx
    const { renderer } = gfx
    const still = ctx.mode === 'shot'

    // ----- Controls: the reveal, the break-it switch, its second half, and two to play with -----
    const freeze = panel.toggle({ id: 'freeze', label: 'Freeze', value: false, primary: true })
    const perPart = panel.toggle({ id: 'part', label: 'Level per part', value: true, primary: true, breakIt: true })
    panel.section('Break it')
    const together = panel.toggle({ id: 'groups', label: 'Groups switch together', value: true, breakIt: true })
    panel.section('Detail')
    const allowed = panel.slider({
        id: 'err',
        label: 'Allowed error',
        min: 0,
        max: ALLOWED_PX_STEPS.length - 1,
        step: 1,
        value: ALLOWED_PX_STEPS.indexOf(DEFAULT_ALLOWED_PX),
        format: (at) => `${ALLOWED_PX_STEPS[at] ?? DEFAULT_ALLOWED_PX} px`,
    })

    // ----- The island: one file, then the buffers, the compute pass and the draw -----
    const island = await loadIsland(gfx, ctx.assetsUrl, ctx.signal)
    const { manifest, tables, side, draw, cut } = island
    const levels = manifest.levels.length
    const levelErrorsM = Float32Array.from(manifest.levels, (level) => level.errorM)
    const chainErrorsM = Float32Array.from(manifest.chain, (level) => level.errorM)

    // The far end of the distance depends on the canvas's shape and on its height, so a window that is resized
    // gets a new one (`frame` sees to it). The hill is where the camera starts.
    let canvasAspect = gfx.aspect
    let canvasHeightPx = gfx.heightPx
    let farM = farDistanceM(manifest.sizeM, canvasAspect, canvasHeightPx)
    const hillM = hillDistanceM(canvasAspect)
    const hillStep = stepAtDistance(hillM, farM)
    const distance = panel.slider({
        id: 'd',
        label: 'Distance',
        min: 0,
        max: DISTANCE_STEPS,
        step: 1,
        value: hillStep,
        format: (at) => `${Math.round(distanceAtStep(at, farM))} m`,
    })
    // Ask the GPU for its counts and its lists and compare them with the CPU's for the same camera. Always on in
    // a capture.
    ctx.params.register({ kind: 'bool', id: 'check', value: false })
    const checking = still || ctx.params.bool('check')

    // ----- The camera that chooses: an orbit round the island's center, from a low hill, turning slowly -----
    const orbit = new OrbitRig()
    orbit.target.set(0, groundHeightM(tables.positions, side, 0, 0), 0)
    orbit.yawRad = 0.6
    orbit.pitchRad = HILL_PITCH_RAD
    // No lower: from here down the eye could go under a hill. No panning: the limits are measured round the center.
    orbit.minPitchRad = MIN_PITCH_RAD
    orbit.maxPitchRad = 1.3
    orbit.minDistanceM = NEAR_DISTANCE_M
    orbit.maxDistanceM = farM
    orbit.panEnabled = false
    // The control's steps are coarser than the hill needs: untouched, it means the hill exactly.
    orbit.distanceM = distance.value === hillStep ? hillM : distanceAtStep(distance.value, farM)
    orbit.autoRotateRadPerS = still ? 0 : 0.12
    ctx.bindPose(
        'cam',
        6,
        () => orbit.getPose(),
        (pose) => orbit.setPose(pose),
    )
    // One thumb: the stick's forward axis is the distance, its sideways axis turns.
    ctx.useStick()
    let lastStep = stepAtDistance(orbit.distanceM, farM)

    const observer = new OrbitRig()
    observer.panEnabled = false
    observer.minPitchRad = 0.1
    const stand: ObserverStand = { distanceM: 0, aheadM: 0, asideM: 0 }
    const cull = gfx.cameras.cull
    cull.fov = FOV_DEG
    // The rule's floor (`CUT_NEAR_M`) is this near plane: nothing is seen from nearer.
    cull.near = CUT_NEAR_M
    /**
     * The far plane, kept past the island as the far end moves with the window and the camera with the visitor.
     * Asked every frame, and it changes on few: a frozen camera stays where it stood when the far end comes in.
     */
    const reachIsland = (): void => {
        const farPlane = farPlaneM(manifest.sizeM, farM, orbit.distanceM)
        if (cull.far !== farPlane) {
            cull.far = farPlane
            cull.updateProjectionMatrix()
        }
    }
    reachIsland()
    /**
     * The observer rises behind the frozen camera and looks down along its heading, so the wedge it draws runs up
     * the screen: near ground at the bottom, far shore at the top, as the camera itself sees them. Where that is
     * depends on the screen, so the stand is taken on Freeze and again when a frozen screen is resized or turned.
     * In hero mode kit puts nothing over the canvas, which is how this exhibit's film is made: there the wedge has
     * the frame.
     */
    const standObserver = (): void => {
        const widthPx = gfx.aspect * gfx.heightPx
        const behindM = orbit.distanceM * Math.cos(orbit.pitchRad)
        observerStand(widthPx, gfx.heightPx, behindM, orbit.yawRad, manifest.sizeM, stand, ctx.mode === 'hero')
        // The camera stands at (sin, cos) of its yaw from the center and looks back at it: its heading is
        // (-sin, -cos), and to the right of that is (cos, -sin).
        const sin = Math.sin(orbit.yawRad)
        const cos = Math.cos(orbit.yawRad)
        // At the shore's height, not the hilltop's: the rows are worked out for points on the ground.
        observer.target.set(-sin * stand.aheadM + cos * stand.asideM, 0, -cos * stand.aheadM - sin * stand.asideM)
        observer.yawRad = orbit.yawRad
        observer.pitchRad = OBSERVER_PITCH_RAD
        // Room to pull back from wherever the stand is: a narrow band of free screen puts it far off.
        observer.maxDistanceM = Math.max(OBSERVER_REACH_M, stand.distanceM * 1.5)
        observer.distanceM = stand.distanceM
    }
    gfx.view.insetCaption = 'what the frozen camera draws'

    // ----- HUD -----
    const trianglesHud = hud.headline('triangles drawn')
    // Two things to hold the headline against, named for what differs. The first is this mesh with the switch
    // in the bar off: one of its levels, culled as the headline is. The second is the usual way to draw a far
    // object: one model of all of it, as simple as the same rule allows, from a chain made in one piece and not
    // culled. Neither label is longer than the longest row already here, so the HUD is no wider for them.
    const oneLevelHud = hud.counter('oneLevel', 'with Level per part off')
    const chainHud = hud.counter('chain', 'whole island, one model')
    const levelsHud = hud.counter('levels', 'levels in this frame')
    const outOfStepHud = hud.counter('outOfStep', 'clusters out of step')
    const swapsHud = hud.counter('swaps', 'swapped in the last second')
    const disagreeHud = checking ? hud.counter('disagree', 'GPU and CPU disagree by') : null
    const openEdgesHud = checking ? hud.counter('openEdges', "open edges in the GPU's cut") : null

    // ----- What a frame asks the rule with, and what comes back. All of it made once, here. -----
    const view: CutView = {
        planes: new Float32Array(24),
        eye: new Float32Array(3),
        scale: 1,
        levelPerPart: true,
        together: true,
        level: 0,
    }
    const passes = [draw.reset, cut.reset, cut.kernel]
    const words = counterWords(levels)
    // The GPU's counters as last read, a frame or two late.
    const gpu = new Uint32Array(words)
    const readback = new ReadbackBuffer(words * 4)
    readback.name = 'near-and-far-counters'
    const swaps = createSwapWindow(SWAP_STEPS)
    // The CPU's counts for the camera of the read-back in flight: only filled while checking.
    const cpu: CutCounts = {
        drawn: 0,
        outside: 0,
        facingAway: 0,
        triangles: 0,
        levels: 0,
        oneLevelTriangles: 0,
        outOfStep: 0,
    }
    const cpuLevels = new Uint32Array(levels)
    const chosen = new Uint32Array(draw.count)
    let reading = false
    let disposed = false
    let answers = 0
    let checks = 0
    let checked = 0
    // -1: not compared yet.
    let disagree = -1
    let open = -1
    // What the lesson's last gate reads, and the HUD shows: the headline, and one model's count of the same frame.
    let drawnTriangles = 0
    let chainTriangles = manifest.triangleCount

    /**
     * The self-check, on the frame just read back: the GPU's counters against technique.ts's counts, the lists'
     * own counts against the counters, and the open edges of what is in the lists.
     */
    const compare = (lists: ArrayBuffer, args: ArrayBuffer): void => {
        const counts = new Uint32Array(args)
        const entries = new Uint32Array(lists)
        let total = disagreement(gpu, cpu, cpuLevels)
        let length = 0
        for (let list = 0; list < CLUSTER_LISTS; list++) {
            const inList = counts[list * CLUSTER_DRAW_ARGS + 1] ?? 0
            total += Math.abs(inList - (gpu[list] ?? 0))
            for (let place = 0; place < inList && length < chosen.length; place++) {
                chosen[length++] = entries[list * draw.count + place] ?? 0
            }
        }
        disagree = total
        // With one level for the island too: a whole level is one surface, so a cluster the kernel dropped shows.
        open = openEdges(tables, side, chosen.subarray(0, length))
        checked += 1
    }

    /**
     * One read-back at a time: the counters, into the one buffer kept for them. Each call copies its buffer as it
     * is now, before anything is awaited, so the three are of one frame. The lists and their counts are asked for
     * only by the self-check, and those two reads allocate.
     *
     * `oneModel` is what one model of the island would draw in the frame that asks. It needs no GPU, and it waits
     * for the GPU's counts of that frame all the same: the two are shown side by side, and the lesson's last gate
     * holds one against the other. A count of this frame against a count of an earlier one would let a jump of
     * the distance read, for the frames in between, as the model having caught up.
     */
    const readBack = async (check: boolean, oneModel: number): Promise<void> => {
        reading = true
        const counted = renderer.getArrayBufferAsync(cut.counters, readback)
        const listsRead = check ? renderer.getArrayBufferAsync(draw.lists) : null
        const argsRead = check ? renderer.getArrayBufferAsync(draw.args) : null
        await counted
        const lists = listsRead === null ? null : await listsRead
        const args = argsRead === null ? null : await argsRead
        if (readback.buffer !== null) {
            gpu.set(new Uint32Array(readback.buffer))
            drawnTriangles = gpu[COUNT_TRIANGLES] ?? 0
            chainTriangles = oneModel
        }
        // The buffer cannot be read into again until its mapping is given back.
        readback.release()
        reading = false
        if (disposed) {
            readback.dispose()
            return
        }
        answers += 1
        swaps.read(gpu[COUNT_SWAPS] ?? 0)
        if (lists !== null && args !== null) {
            compare(lists, args)
        }
    }

    // ----- The lesson: what its gates read, and what a step sets as it arrives -----
    let wasFrozen = false
    ctx.lesson.setSteps(
        createLesson({
            frozen: () => freeze.value,
            levelPerPart: () => perPart.value,
            together: () => together.value,
            chainTriangles: () => chainTriangles,
            drawnTriangles: () => drawnTriangles,
            setFrozen(on) {
                freeze.value = on
            },
            setLevelPerPart(on) {
                perPart.value = on
            },
            setTogether(on) {
                together.value = on
            },
            setAllowedPx(px) {
                allowed.value = Math.max(0, ALLOWED_PX_STEPS.indexOf(px))
            },
            setLens(mode) {
                ctx.lens.mode.value = mode
            },
            toHill() {
                orbit.distanceM = hillDistanceM(canvasAspect)
                // The control follows, or the next frame would take its old place for a move of the visitor's.
                lastStep = stepAtDistance(orbit.distanceM, farM)
                distance.value = lastStep
                // A frozen camera that the lesson moves is looked at from a new stand.
                wasFrozen = false
            },
        }),
    )

    let frames = 0
    return {
        update(dtS) {
            // The clock turns the camera, and Freeze stops it: the frozen camera does not move at all.
            if (!freeze.value) {
                orbit.yawRad += orbit.autoRotateRadPerS * dtS
            }
            swaps.step()
        },

        frame(dtS) {
            frames += 1
            const { intents } = ctx
            const frozen = freeze.value
            if (gfx.aspect !== canvasAspect || gfx.heightPx !== canvasHeightPx) {
                // The window was resized or the phone turned: the far end of the distance is the new canvas's.
                // The camera stays where it is; thawed, it is brought inside the new far end below.
                canvasAspect = gfx.aspect
                canvasHeightPx = gfx.heightPx
                farM = farDistanceM(manifest.sizeM, canvasAspect, canvasHeightPx)
                orbit.maxDistanceM = farM
                lastStep = stepAtDistance(orbit.distanceM, farM)
                // The control's steps mean new distances: it is put where the camera is, not obeyed.
                distance.value = lastStep
                if (frozen && wasFrozen) {
                    // The free part of the screen is somewhere else now: the observer goes to where the wedge
                    // lands in it, from where it is.
                    standObserver()
                    observer.glideFrom(gfx.cameras.observer)
                }
            }
            if (frozen && !wasFrozen) {
                standObserver()
                observer.glideFrom(cull)
                if (still) {
                    observer.settle()
                }
            }
            wasFrozen = frozen
            gfx.cameras.frozen = frozen
            island.setLens(!frozen)
            island.setUnderlay(perPart.value && !together.value)
            if (frozen) {
                // The distance control cannot move the frozen camera: below, it is put back where the camera is.
                observer.update(intents, dtS)
                observer.apply(gfx.cameras.observer)
            } else {
                if (distance.value !== lastStep) {
                    // The control was moved: it owns the distance.
                    orbit.distanceM = distanceAtStep(distance.value, farM)
                }
                orbit.distanceM = Math.min(
                    farM,
                    Math.max(NEAR_DISTANCE_M, orbit.distanceM * Math.exp(-intents.moveY * 1.4 * dtS)),
                )
                orbit.yawRad -= intents.moveX * 0.9 * dtS
                // The clock turns the orbit (update); a drag adds to it.
                const spin = orbit.autoRotateRadPerS
                orbit.autoRotateRadPerS = 0
                orbit.update(intents, dtS)
                orbit.autoRotateRadPerS = spin
                lastStep = stepAtDistance(orbit.distanceM, farM)
            }
            // The control shows where the camera is, whoever moved it: the stick, a pinch, or nobody.
            if (distance.value !== lastStep) {
                distance.value = lastStep
            }
            reachIsland()
            orbit.apply(cull)
            gfx.cameras.update()
            // No fog on the island itself: the far shore is the point. It starts past the furthest corner.
            gfx.view.fogNearM = orbit.distanceM + manifest.sizeM
            gfx.view.fogFarM = orbit.distanceM + manifest.sizeM * 4
            gfx.view.observerFogNearM = observer.distanceM + manifest.sizeM
            gfx.view.observerFogFarM = observer.distanceM + manifest.sizeM * 4

            // ----- The technique: one thread per cluster, on the GPU -----
            const { planes, eye } = view
            extractPlanes(gfx.cameras.cullViewProjection.elements, gfx.clipZeroToOne, planes)
            eye[0] = cull.position.x
            eye[1] = cull.position.y
            eye[2] = cull.position.z
            const allowedPx = ALLOWED_PX_STEPS[allowed.value] ?? DEFAULT_ALLOWED_PX
            const pxPerRadian = pixelsPerRadian(gfx.heightPx, FOV_RAD)
            view.scale = pxPerRadian / allowedPx
            view.levelPerPart = perPart.value
            view.together = together.value
            // One level for the whole island is judged from its nearest ground, as E2.6 judges one object.
            const nearestM = nearestGroundM(tables.positions, side, eye)
            view.level = pickOneLevel(levelErrorsM, pxPerRadian, nearestM, allowedPx, HYSTERESIS, view.level)
            const chainLevel = pickOneLevel(chainErrorsM, pxPerRadian, nearestM, allowedPx, 0, 0)

            const { uniforms } = cut
            for (let p = 0; p < 6; p++) {
                uniforms.planes[p]?.value.set(
                    planes[p * 4] ?? 0,
                    planes[p * 4 + 1] ?? 0,
                    planes[p * 4 + 2] ?? 0,
                    planes[p * 4 + 3] ?? 0,
                )
            }
            // The eye as the script's rule has it: already rounded to 32 bits.
            uniforms.eye.value.set(eye[0], eye[1], eye[2])
            uniforms.scale.value = view.scale
            uniforms.level.value = view.level
            uniforms.switches.value.set(view.levelPerPart ? 1 : 0, view.together ? 1 : 0)
            gfx.passes.begin('cut')
            void renderer.compute(passes)
            gfx.passes.end()
            if (!reading) {
                // In a capture, the CPU's answer for the same camera, to compare with what comes back. Only the
                // first few: the device pass mounts in a shot's state too, and must measure the GPU path.
                const check = checking && checks < CHECKS
                if (check) {
                    checks += 1
                    countClusters(tables.bounds, tables.clusters, draw.count, view, cpu)
                    countLevelTriangles(tables.bounds, tables.clusters, draw.count, view, cpuLevels)
                }
                void readBack(check, manifest.chain[chainLevel]?.triangles ?? 0)
            }

            // ----- X-ray: the frozen camera's frustum, seen from outside -----
            if (frozen) {
                gfx.debugObserver.frustum(gfx.cameras.cullViewProjectionInverse, gfx.clipZeroToOne, PALETTE.frustum.hex)
            }

            // ----- HUD: the GPU's own counts, and the one model's count of the frame they are of -----
            trianglesHud.set(drawnTriangles, manifest.triangleCount)
            oneLevelHud.set(gpu[COUNT_ONE_LEVEL] ?? 0)
            chainHud.set(chainTriangles)
            levelsHud.set(levelsDrawn(gpu, levels))
            outOfStepHud.set(gpu[COUNT_OUT_OF_STEP] ?? 0)
            swapsHud.set(swaps.sum)
            disagreeHud?.set(disagree)
            openEdgesHud?.set(open)
        },

        // The island has arrived, the GPU has answered and, in a capture, been checked once; a capture's camera
        // holds still, so once will do.
        shotReady: () => answers >= 1 && frames >= 12 && (!checking || checked >= 1),

        dispose() {
            disposed = true
            island.dispose()
            // A read-back in flight still holds the buffer: it is freed when that lands.
            if (!reading) {
                readback.dispose()
            }
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('near-and-far'),
    shots: {
        // The hook: from the hill, near ground and far shore in one frame, a level for each part.
        hook: { query: '', frames: 12 },
        // The reveal: the observer above the frozen camera, its wedge tinted by level, the rest as ghosts.
        frozen: { query: 'freeze=1', frames: 12 },
        // Break it: one level for the whole island, the level its nearest ground needs, all the way to the shore.
        broken: { query: 'freeze=1&part=0', frames: 12 },
        // The island as a visitor sees it, and the same again with one level: the two pictures should not differ.
        plain: { query: 'lens=off', frames: 12 },
        same: { query: 'lens=off&part=0', frames: 12 },
        // Play: eight pixels of error allowed (position 5 of the control), a coarser cut that is still whole.
        coarse: { query: 'lens=off&err=5', frames: 12 },
        // The second break: each cluster judged alone. Neighbors disagree and the surface tears.
        torn: { query: 'lens=off&err=5&groups=0', frames: 12 },
        // The far end of the distance, 0.7 m for each pixel of the canvas's height: one model of the island draws
        // less than the clusters do, whichever way the camera faces.
        far: { query: `d=${DISTANCE_STEPS}`, frames: 12 },
        // The rule's other half: 16 px allowed from as near and as low as the camera goes, where some clusters
        // are in the cut because their error is under the near plane's floor and not because of their distance.
        // No other shot stands where that clause decides anything, so only here does the self-check prove it.
        near: { query: 'lens=off&err=6&cam=0_8.24_0_0_0.26_25', frames: 12 },
    },
    // The card's film: the hook as the page opens, the reveal, then break it. A film is made in hero mode, where
    // the Lens is a circle unless a wipe is asked for, and where the camera turns as it does on the page. The
    // first beat changes nothing: the Lens is on from the first frame, and its colors want a name. Frozen, the
    // Lens has nothing to tint, so its line goes too. Freeze comes at 2 s: the glide takes the next second, and
    // the picture it ends on, the wedge in its levels, is the one to read before the last beat turns it white.
    clip: {
        query: 'lens=wipe',
        beats: [
            { atS: 0, query: '', label: 'Lens: redder is coarser' },
            { atS: 2, query: 'freeze=1&lens=off', label: 'Freeze, fly out' },
            { atS: 5, query: 'part=0', label: 'Level per part off' },
        ],
        seconds: 7,
    },
    lensDefault: 'wipe',
    mount,
})
