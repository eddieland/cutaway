import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
    CORRIDOR_FLOOR,
    ROOM_FLOOR,
    SOLID,
    WALL_HEIGHT_M,
    createRng,
    extractPlanes,
    generateDungeon,
    lookAt,
    mat4,
    multiply,
    perspective,
    tileToWorldX,
    tileToWorldZ,
} from '@cutaway/core'
import type { Corridor, Dungeon, Room } from '@cutaway/core'

import { buildPortalWorld, cellAtTile } from './portals.ts'
import type { PortalWorld } from './portals.ts'
import { cellsInFrustum, createTraversal, portalWindow, traverse, windowPlanes } from './technique.ts'

const FOV_RAD = (60 * Math.PI) / 180
const ASPECT = 16 / 9
const NEAR_M = 0.1
const FAR_M = 60
const EYE_M = 0.42

/** The view-projection matrix of a camera at (x, EYE_M, z), turned `yaw` about the vertical and tipped `pitch`. */
function cameraMatrix(x: number, z: number, yaw: number, pitch: number, zeroToOne: boolean): Float32Array {
    const dx = -Math.sin(yaw) * Math.cos(pitch)
    const dy = Math.sin(pitch)
    const dz = -Math.cos(yaw) * Math.cos(pitch)
    const view = lookAt(mat4(), x, EYE_M, z, x + dx, EYE_M + dy, z + dz)
    return multiply(mat4(), perspective(mat4(), FOV_RAD, ASPECT, NEAR_M, FAR_M, zeroToOne), view)
}

function roomAt(x0: number, node: number): Room {
    return { node, x0, z0: 1, x1: x0 + 4, z1: 5, needX0: Infinity, needX1: -Infinity, needZ0: 2, needZ1: 2 }
}

function corridorFrom(a: number, x0: number): Corridor {
    return { a, b: a + 1, tree: true, alongX: true, x0, x1: x0 + 2, z0: 2, z1: 3 }
}

/** Three rooms in a row along x, joined by two straight corridors, on an 18 x 6 floor. */
function threeRooms(): Dungeon {
    const rooms = [roomAt(1, 0), roomAt(7, 1), roomAt(13, 2)]
    const corridors = [corridorFrom(0, 5), corridorFrom(1, 11)]
    const tiles = new Uint8Array(18 * 6)
    for (const r of rooms) {
        for (let z = r.z0; z < r.z1; z++) {
            tiles.fill(ROOM_FLOOR, z * 18 + r.x0, z * 18 + r.x1)
        }
    }
    for (const c of corridors) {
        tiles.fill(CORRIDOR_FLOOR, c.z0 * 18 + c.x0, c.z0 * 18 + c.x1)
    }
    return { width: 18, height: 6, nodes: [], rooms, corridors, tiles }
}

/** Yaw that looks along +x, down the row of rooms; and along -x, at the back wall. */
const ALONG_X = -Math.PI / 2
const AGAINST_X = Math.PI / 2

function visibleCells(world: PortalWorld, dungeon: Dungeon, tileX: number, tileZ: number, yaw: number): number[] {
    const x = tileToWorldX(dungeon, tileX)
    const z = tileToWorldZ(dungeon, tileZ)
    const walk = createTraversal(world)
    traverse(world, cameraMatrix(x, z, yaw, 0, true), true, x, z, walk)
    return [...walk.visible]
}

for (const zeroToOne of [true, false]) {
    test(`${zeroToOne ? 'WebGPU' : 'WebGL'} depth: the whole screen as a window gives E2.2's six planes`, () => {
        const m = cameraMatrix(3, -2, 0.7, 0.1, zeroToOne)
        const whole = windowPlanes(m, -1, -1, 1, 1, zeroToOne, new Float32Array(24))
        const frustum = extractPlanes(m, zeroToOne, new Float32Array(24))
        for (let i = 0; i < 24; i++) {
            assert.ok(Math.abs(whole[i]! - frustum[i]!) < 1e-5, `plane number ${i}`)
        }
    })
}

/** True when the point is in front of all six planes. */
function inFront(planes: Float32Array, x: number, y: number, z: number): boolean {
    for (let p = 0; p < 24; p += 4) {
        if (planes[p]! * x + planes[p + 1]! * y + planes[p + 2]! * z + planes[p + 3]! < 0) {
            return false
        }
    }
    return true
}

test('a smaller window is a narrower frustum: it keeps the middle and drops the sides', () => {
    const m = cameraMatrix(0, 0, 0, 0, true)
    const narrow = windowPlanes(m, -0.2, -0.2, 0.2, 0.2, true, new Float32Array(24))
    const whole = extractPlanes(m, true, new Float32Array(24))
    // Ten meters ahead, at eye height: dead center, then four meters to the side.
    assert.ok(inFront(narrow, 0, EYE_M, -10) && inFront(whole, 0, EYE_M, -10))
    assert.ok(!inFront(narrow, 4, EYE_M, -10) && inFront(whole, 4, EYE_M, -10))
})

test('a doorway straight ahead makes a window; one behind the camera makes none', () => {
    const dungeon = threeRooms()
    const world = buildPortalWorld(dungeon)
    assert.equal(world.cells, 5)
    assert.equal(world.portals, 4)
    const x = tileToWorldX(dungeon, 3)
    const z = tileToWorldZ(dungeon, 2.5)
    const out = new Float32Array(4)
    for (const [yaw, seen] of [
        [ALONG_X, true],
        [AGAINST_X, false],
    ] as const) {
        const m = cameraMatrix(x, z, yaw, 0, true)
        const planes = extractPlanes(m, true, new Float32Array(24))
        assert.equal(portalWindow(m, planes, world.portalCorners, 0, out, 0), seen)
    }
    // Seen from the middle of the first room the door is small and central on screen.
    assert.ok(out[0]! > -0.5 && out[2]! < 0.5 && out[2]! - out[0]! > 0.05, `window ${out.join(', ')}`)
})

test('looking down a row of rooms, the walk steps through every door and the window shrinks each time', () => {
    const dungeon = threeRooms()
    const world = buildPortalWorld(dungeon)
    const x = tileToWorldX(dungeon, 3)
    const z = tileToWorldZ(dungeon, 2.5)
    const walk = createTraversal(world)
    traverse(world, cameraMatrix(x, z, ALONG_X, 0, true), true, x, z, walk)
    assert.deepEqual([...walk.visible], [1, 1, 1, 1, 1])
    assert.equal(walk.steps, 5)
    assert.equal(walk.deepest, 4)
    assert.deepEqual([...walk.stepCell.subarray(0, 5)], [0, 3, 1, 4, 2], 'room, corridor, room, corridor, room')
    for (let s = 1; s < walk.steps; s++) {
        const parent = walk.stepParent[s]!
        const width = walk.stepWindow[s * 4 + 2]! - walk.stepWindow[s * 4]!
        const parentWidth = walk.stepWindow[parent * 4 + 2]! - walk.stepWindow[parent * 4]!
        assert.ok(width <= parentWidth, `step ${s} is ${width} wide inside ${parentWidth}`)
    }
    const last = walk.stepWindow[4 * 4 + 2]! - walk.stepWindow[4 * 4]!
    assert.ok(last < 0.25, `the last window is ${last} of a screen 2 wide`)
})

test('looking the other way, only the room you are in is drawn', () => {
    const dungeon = threeRooms()
    assert.deepEqual(visibleCells(buildPortalWorld(dungeon), dungeon, 3, 2.5, AGAINST_X), [1, 0, 0, 0, 0])
})

test('a closed door ends the chain where it stands', () => {
    const dungeon = threeRooms()
    const world = buildPortalWorld(dungeon)
    // Portal 1 is the first corridor's far end, into the middle room.
    world.open[1] = 0
    assert.deepEqual(visibleCells(world, dungeon, 3, 2.5, ALONG_X), [1, 0, 0, 1, 0])
    world.open[0] = 0
    assert.deepEqual(visibleCells(world, dungeon, 3, 2.5, ALONG_X), [1, 0, 0, 0, 0])
})

test('standing in a doorway counts as being in both rooms', () => {
    const dungeon = threeRooms()
    const world = buildPortalWorld(dungeon)
    // Tile x = 5 is where the first room ends and the corridor begins. Look back into the room from there.
    const seen = visibleCells(world, dungeon, 5.05, 2.5, AGAINST_X)
    assert.equal(seen[0], 1)
    assert.equal(seen[3], 1)
})

test('the frustum test alone keeps every room in the wedge, walls or no walls', () => {
    const dungeon = threeRooms()
    const world = buildPortalWorld(dungeon)
    const x = tileToWorldX(dungeon, 3)
    const z = tileToWorldZ(dungeon, 2.5)
    const planes = extractPlanes(cameraMatrix(x, z, ALONG_X, 0, true), true, new Float32Array(24))
    const visible = new Uint8Array(world.cells)
    // Closing every door changes nothing for it: it never asks about doors.
    world.open.fill(0)
    assert.equal(cellsInFrustum(world, planes, visible), 5)
})

/**
 * March one ray from (x, z) at eye height in direction `d` (unit length), marking every cell
 * it passes through, until it hits the floor, a wall, a closed door, the open sky or the far
 * plane.
 */
function marchRay(
    dungeon: Dungeon,
    world: PortalWorld,
    x: number,
    z: number,
    d: readonly number[],
    seen: Uint8Array,
): void {
    let tileX = Math.floor(x + dungeon.width / 2)
    let tileZ = Math.floor(z + dungeon.height / 2)
    let cell = cellAtTile(dungeon, tileX, tileZ)
    for (let t = 0; t < FAR_M && cell !== -1; t += 0.02) {
        const height = EYE_M + d[1]! * t
        if (height < 0 || height > WALL_HEIGHT_M) {
            return
        }
        const nextX = Math.floor(x + d[0]! * t + dungeon.width / 2)
        const nextZ = Math.floor(z + d[2]! * t + dungeon.height / 2)
        // Squeezing between two tiles that only touch at a corner is not a line of sight.
        if (nextX !== tileX && nextZ !== tileZ) {
            return
        }
        const next = cellAtTile(dungeon, nextX, nextZ)
        if (next === -1) {
            return
        }
        if (next !== cell) {
            const corridor = Math.max(cell, next) - world.rooms
            const portal = corridor * 2 + (dungeon.corridors[corridor]!.a === Math.min(cell, next) ? 0 : 1)
            if (world.open[portal] === 0) {
                return
            }
        }
        tileX = nextX
        tileZ = nextZ
        cell = next
        seen[cell] = 1
    }
}

/**
 * The reference answer, by brute force: cast a grid of rays across the screen and march each
 * through the dungeon. Every cell a ray passes through has a point the camera can see.
 */
function cellsByRays(
    dungeon: Dungeon,
    world: PortalWorld,
    x: number,
    z: number,
    yaw: number,
    pitch: number,
): Uint8Array {
    const seen = new Uint8Array(world.cells)
    const tan = Math.tan(FOV_RAD / 2)
    const forward = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)]
    const right = [Math.cos(yaw), 0, -Math.sin(yaw)]
    const up = [Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch)]
    for (let row = 0; row < 15; row++) {
        for (let column = 0; column < 40; column++) {
            const sx = ((column + 0.5) / 40) * 2 - 1
            const sy = ((row + 0.5) / 15) * 2 - 1
            const d = [0, 1, 2].map((k) => forward[k]! + right[k]! * sx * tan * ASPECT + up[k]! * sy * tan)
            const length = Math.hypot(d[0]!, d[1]!, d[2]!)
            marchRay(dungeon, world, x, z, [d[0]! / length, d[1]! / length, d[2]! / length], seen)
        }
    }
    return seen
}

test('in generated dungeons, from hundreds of poses, no cell with a visible point is ever dropped', () => {
    const rng = createRng(55)
    let poses = 0
    let drawn = 0
    let inWedge = 0
    let reallySeen = 0
    let overflowed = 0
    for (let seed = 0; seed < 12; seed++) {
        const dungeon = generateDungeon({
            seed,
            width: 80,
            height: 80,
            depth: 6,
            roomSize: 0.7,
            loopChance: 0.6,
            connect: true,
        })
        const world = buildPortalWorld(dungeon)
        // A third of the dungeons have some doors shut.
        if (seed % 3 === 0) {
            for (let p = 0; p < world.portals; p++) {
                world.open[p] = rng.chance(0.3) ? 0 : 1
            }
        }
        const walk = createTraversal(world)
        const wedge = new Uint8Array(world.cells)
        const floor: number[] = []
        dungeon.tiles.forEach((tile, i) => {
            if (tile !== SOLID) {
                floor.push(i)
            }
        })
        for (let pose = 0; pose < 40; pose++) {
            const tile = floor[rng.int(floor.length)]!
            // Anywhere a walker can stand: at least 0.2 m from the tile's edges, so from any wall.
            const x = tileToWorldX(dungeon, (tile % 80) + rng.range(0.2, 0.8))
            const z = tileToWorldZ(dungeon, Math.floor(tile / 80) + rng.range(0.2, 0.8))
            const yaw = rng.range(0, Math.PI * 2)
            const pitch = rng.range(-0.5, 0.5)
            const zeroToOne = pose % 2 === 0
            const m = cameraMatrix(x, z, yaw, pitch, zeroToOne)
            traverse(world, m, zeroToOne, x, z, walk)
            cellsInFrustum(world, extractPlanes(m, zeroToOne, new Float32Array(24)), wedge)
            const truth = cellsByRays(dungeon, world, x, z, yaw, pitch)
            for (let c = 0; c < world.cells; c++) {
                if (truth[c] === 1) {
                    assert.equal(walk.visible[c], 1, `seed ${seed} pose ${pose}: cell ${c} is visible and was dropped`)
                }
                drawn += walk.visible[c]!
                inWedge += wedge[c]!
                reallySeen += truth[c]!
            }
            for (let s = 0; s < walk.steps; s++) {
                if (walk.stepPortal[s] !== -1) {
                    assert.equal(wedge[walk.stepCell[s]!], 1, 'a cell reached through a door is inside the wedge')
                }
            }
            overflowed += walk.overflowed ? 1 : 0
            poses += 1
        }
    }
    assert.equal(poses, 480)
    assert.equal(overflowed, 0)
    // Portals draw a fraction of what the frustum test would, and not much more than can really be seen.
    assert.ok(drawn < inWedge * 0.4, `portals drew ${drawn} cells where the frustum kept ${inWedge}`)
    assert.ok(drawn < reallySeen * 1.6, `portals drew ${drawn} cells; rays found ${reallySeen}`)
})
