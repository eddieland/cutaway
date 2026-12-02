import { PALETTE, TILE_M, extractPlanes, generateDungeon } from '@cutaway/core'
import { OrbitRig, WalkRig } from '@cutaway/gfx'
import { catalogueEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'

import { createLesson } from './lesson.ts'
import { buildPortalWorld } from './portals.ts'
import { buildDoorwaysScene } from './scene.ts'
import { cellsInFrustum, createTraversal, traverse } from './technique.ts'
import { TourWalker, planTour } from './tour.ts'
import { drawChain, drawCulledRooms, pickPortal } from './xray.ts'

const SIDE_TILES = 80
/** How close the walker's middle may come to a wall. */
const BODY_M = 0.2
/** Closed doors a link can carry. */
const DOORS_IN_URL = 8

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx
    const hero = ctx.mode === 'hero'

    // ----- World: E54's generator, at its deepest -----
    const dungeon = generateDungeon({
        seed: ctx.seed,
        width: SIDE_TILES,
        height: SIDE_TILES,
        depth: 6,
        roomSize: 0.7,
        loopChance: 0.6,
        connect: true,
    })
    const world = buildPortalWorld(dungeon)
    const scene = buildDoorwaysScene(gfx, dungeon, world, ctx.seed)
    const walkThrough = createTraversal(world)
    const drawn = walkThrough.visible
    const inWedge = new Uint8Array(world.cells)
    const planes = new Float32Array(24)

    // ----- Controls: the reveal and the break-it switch. Doors are worked by tapping them -----
    const freeze = panel.toggle({ id: 'freeze', label: 'Freeze', value: hero, primary: true })
    const portals = panel.toggle({ id: 'portals', label: 'Portals', value: true, primary: true, breakIt: true })

    // ----- Cameras -----
    const walk = new WalkRig()
    walk.speedMPerS = 2.2
    const observer = new OrbitRig()
    observer.panEnabled = false
    observer.minDistanceM = 6
    observer.maxDistanceM = 220
    observer.minPitchRad = 0.25
    const tour = new TourWalker(planTour(dungeon, ctx.rng.fork('tour'), 400))
    // Objects, because the pose callbacks below change them and the checker cannot see that happen.
    const pilot = { on: true }
    const placed = { observer: false }
    ctx.bindPose(
        'cam',
        4,
        () => walk.getPose(),
        (pose) => {
            walk.setPose(pose)
            pilot.on = false
        },
    )
    ctx.bindPose(
        'obs',
        6,
        () => observer.getPose(),
        (pose) => {
            observer.setPose(pose)
            placed.observer = true
        },
    )
    // Closed doors travel in the link as a short list of door numbers, counted from 1.
    ctx.bindPose(
        'doors',
        DOORS_IN_URL,
        () => {
            const list: number[] = []
            for (let p = 0; p < world.portals && list.length < DOORS_IN_URL; p++) {
                if (world.open[p] === 0) {
                    list.push(p + 1)
                }
            }
            while (list.length < DOORS_IN_URL) {
                list.push(0)
            }
            return list
        },
        (list) => {
            for (const door of list) {
                if (door >= 1 && door <= world.portals) {
                    world.open[Math.round(door) - 1] = 0
                }
            }
        },
    )
    ctx.useStick()
    gfx.view.insetCaption = 'what the frozen camera draws'
    const cull = gfx.cameras.cull
    cull.fov = 62
    cull.near = 0.1
    cull.far = 60
    cull.updateProjectionMatrix()
    gfx.view.fogNearM = 26
    gfx.view.fogFarM = 58
    gfx.stage.islandRadiusM.value = 1e6

    /** Put the observer above the frozen camera, looking down the way it looks. */
    const placeObserver = (): void => {
        observer.target.set(walk.x - Math.sin(walk.yawRad) * 7, 0, walk.z - Math.cos(walk.yawRad) * 7)
        observer.yawRad = walk.yawRad + 0.45
        observer.pitchRad = 0.95
        observer.distanceM = 30 / Math.min(1, gfx.aspect) ** 0.6
    }

    /** True where the walker's body cannot be: in rock, or through a door that is shut. */
    const blocked = (x: number, z: number, fromCell: number): boolean => {
        for (let corner = 0; corner < 4; corner++) {
            const px = x + (corner % 2 === 0 ? -BODY_M : BODY_M)
            const pz = z + (corner < 2 ? -BODY_M : BODY_M)
            const tileX = Math.floor(px / TILE_M + dungeon.width / 2)
            const tileZ = Math.floor(pz / TILE_M + dungeon.height / 2)
            const inside = tileX >= 0 && tileZ >= 0 && tileX < dungeon.width && tileZ < dungeon.height
            const cell = inside ? (scene.tileCell[tileZ * dungeon.width + tileX] ?? -1) : -1
            if (cell === -1) {
                return true
            }
            if (cell !== fromCell && fromCell !== -1) {
                // Rooms only ever meet corridors, so one of the two is a corridor, and the doorway is its end.
                const corridor = Math.max(cell, fromCell) - world.rooms
                const end = dungeon.corridors[corridor]?.a === Math.min(cell, fromCell) ? 0 : 1
                if (world.open[corridor * 2 + end] === 0) {
                    return true
                }
            }
        }
        return false
    }
    const cellOf = (x: number, z: number): number => {
        const tileX = Math.floor(x / TILE_M + dungeon.width / 2)
        const tileZ = Math.floor(z / TILE_M + dungeon.height / 2)
        return scene.tileCell[tileZ * dungeon.width + tileX] ?? -1
    }

    // ----- HUD -----
    const roomsHud = hud.headline('rooms drawn')
    const wedgeHud = hud.counter('wedge', 'rooms in the frustum')
    const doorwaysHud = hud.counter('doorways', 'doorways tested')
    const chainHud = hud.counter('chain', 'longest chain of doors')
    const closedHud = hud.counter('closed', 'doors closed')
    const dungeonHud = hud.counter('dungeonTriangles', 'dungeon triangles')

    const doorsClosed = (): number => {
        let count = 0
        for (let p = 0; p < world.portals; p++) {
            count += world.open[p] === 0 ? 1 : 0
        }
        return count
    }
    ctx.lesson.setSteps(createLesson({ frozen: () => freeze.value, doorsClosed, portals: () => portals.value }))

    let wasFrozen = false

    return {
        update(dtS) {
            if (!pilot.on && !hero) {
                return
            }
            tour.step(dtS)
            walk.x = tour.x
            walk.z = tour.z
            // A slow glance from side to side keeps doorways sliding in and out of view.
            walk.yawRad = tour.yawRad + Math.sin(ctx.clock.timeS * 0.5) * 0.25
        },

        frame(dtS) {
            const { intents } = ctx
            const frozen = freeze.value
            const steering =
                intents.moveX !== 0 || intents.moveY !== 0 || intents.lookDxPx !== 0 || intents.panDxPx !== 0
            if (steering && !hero) {
                pilot.on = false
            }

            // Freeze detaches the cameras, exactly as in E02.
            if (frozen && !wasFrozen) {
                if (!placed.observer) {
                    placeObserver()
                }
                placed.observer = false
                observer.glideFrom(cull)
                if (ctx.mode !== 'exhibit') {
                    observer.settle()
                }
            }
            wasFrozen = frozen
            gfx.cameras.frozen = frozen
            const beforeX = walk.x
            const beforeZ = walk.z
            if (frozen) {
                walk.update(intents.moveX + intents.panDxPx * -0.04, intents.moveY, 0, 0, dtS)
                observer.autoRotateRadPerS = hero ? 0.05 : 0
                observer.update(intents, dtS)
            } else if (!pilot.on) {
                walk.update(intents.moveX, intents.moveY, intents.lookDxPx, intents.lookDyPx, dtS)
            }
            if (!pilot.on && (walk.x !== beforeX || walk.z !== beforeZ)) {
                // Walls stop the walker; it slides along them one axis at a time.
                const from = cellOf(beforeX, beforeZ)
                if (blocked(walk.x, walk.z, from)) {
                    const freeAlongX = !blocked(walk.x, beforeZ, from)
                    const freeAlongZ = !freeAlongX && !blocked(beforeX, walk.z, from)
                    walk.x = freeAlongX ? walk.x : beforeX
                    walk.z = freeAlongZ ? walk.z : beforeZ
                }
            }
            gfx.view.observerFogNearM = observer.distanceM * 2.2
            gfx.view.observerFogFarM = observer.distanceM * 6
            walk.apply(cull)
            if (frozen) {
                observer.apply(gfx.cameras.observer)
            }
            gfx.cameras.update()

            // ----- Play: tap a doorway to close or open it -----
            if (intents.tapCount > 0 && ctx.mode === 'exhibit') {
                const canvas = gfx.renderer.domElement
                const ndcX = (intents.tapX / canvas.clientWidth) * 2 - 1
                const ndcY = 1 - (intents.tapY / canvas.clientHeight) * 2
                const door = pickPortal(gfx.cameras.view, ndcX, ndcY, world, drawn)
                if (door !== -1) {
                    world.open[door] = world.open[door] === 0 ? 1 : 0
                    pilot.on = false
                }
            }

            // ----- The technique -----
            const m = gfx.cameras.cullViewProjection.elements
            extractPlanes(m, gfx.clipZeroToOne, planes)
            // The frustum test runs either way: it is the break-it path, and the X-ray's "in the wedge".
            cellsInFrustum(world, planes, inWedge)
            if (portals.value) {
                traverse(world, m, gfx.clipZeroToOne, walk.x, walk.z, walkThrough)
            }
            if (!portals.value || walkThrough.overflowed) {
                drawn.set(inWedge)
                walkThrough.steps = 0
                walkThrough.doorwaysTested = 0
                walkThrough.deepest = 0
            }
            scene.apply(drawn)

            let roomsDrawn = 0
            let roomsInWedge = 0
            for (let c = 0; c < world.rooms; c++) {
                roomsDrawn += drawn[c] ?? 0
                roomsInWedge += inWedge[c] ?? 0
            }
            roomsHud.set(roomsDrawn, world.rooms)
            wedgeHud.set(roomsInWedge)
            doorwaysHud.set(walkThrough.doorwaysTested)
            chainHud.set(walkThrough.deepest)
            closedHud.set(doorsClosed())
            dungeonHud.set(scene.triangles)

            // ----- X-ray -----
            if (frozen) {
                const { debugObserver } = gfx
                if (portals.value) {
                    drawChain(debugObserver, cull, gfx.cameras.cullViewProjectionInverse, world, walkThrough)
                } else {
                    debugObserver.frustum(gfx.cameras.cullViewProjectionInverse, gfx.clipZeroToOne, PALETTE.frustum.hex)
                    debugObserver.label(
                        'portals off: every room in the wedge is drawn',
                        cull.position.x,
                        3,
                        cull.position.z,
                        PALETTE.rejectedOcclusion.hex,
                    )
                }
                drawCulledRooms(debugObserver, world, drawn, inWedge, true)
            } else if (ctx.lens.mode.value !== 'off') {
                // Under the Lens, from inside: the rooms the walls are hiding, seen through them.
                drawCulledRooms(gfx.debugLens, world, drawn, inWedge, false)
            }
        },

        dispose() {
            scene.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogueEntry('55-doorways'),
    shots: {
        // A spot found by search in the default dungeon: five rooms in view down a chain of eight doorways.
        hook: { query: 'cam=10.5_-37.5_1.82_0', frames: 12 },
        // The reveal: that chain of pyramids, from outside.
        frozen: { query: 'cam=10.5_-37.5_1.82_0&freeze=1', frames: 12 },
        // Break it: frustum culling only.
        broken: { query: 'cam=10.5_-37.5_1.82_0&portals=0', frames: 12 },
        brokenFrozen: { query: 'cam=10.5_-37.5_1.82_0&portals=0&freeze=1', frames: 12 },
        // Play: the third doorway of the chain closed. Everything past it goes.
        door: { query: 'cam=10.5_-37.5_1.82_0&freeze=1&doors=144_0_0_0_0_0_0_0', frames: 12 },
        // Under the Lens, from inside: the rooms the walls are hiding.
        lens: { query: 'cam=10.5_-37.5_1.82_0&lens=full', frames: 12 },
        // Where the hook's own walk begins.
        walk: { query: '', frames: 12 },
    },
    clip: {
        query: 'freeze=0&lens=off',
        beats: [{ atS: 3, query: 'freeze=1', label: 'Freeze, fly out' }],
        seconds: 7,
    },
    mount,
})
