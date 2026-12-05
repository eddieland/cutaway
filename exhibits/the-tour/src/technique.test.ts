import assert from 'node:assert/strict'
import { test } from 'node:test'

import { UNREACHED, FlowSolver } from '@cutaway/sim'

import { buildStreetMap, walkable } from './streets.ts'
import {
    VERDICT_DRAWN,
    VERDICT_OCCLUDED,
    VERDICT_OUTSIDE,
    VERDICT_TOO_SMALL,
    levelDistanceM,
    routeObject,
} from './technique.ts'
import type { CullTests, Route, RouteInput } from './technique.ts'

const ALL: CullTests = { frustum: true, occlusion: true, detail: true }
const LEVELS = [0, 0.4]
const PX_PER_RADIAN = 700

function walker(overrides: Partial<RouteInput> = {}): RouteInput {
    return { x: 0, y: 1, z: 0, radiusM: 1, inView: true, distanceM: 20, hidden: () => false, ...overrides }
}

function route(object: RouteInput, tests: CullTests = ALL, allowedPx = 1): Route {
    return routeObject(object, tests, PX_PER_RADIAN, allowedPx, LEVELS, { verdict: -1, level: -1 })
}

test('a walker in view, near and unhidden is drawn at its finest level', () => {
    assert.deepEqual(route(walker()), { verdict: VERDICT_DRAWN, level: 0 })
})

test('each test rejects for its own reason, and switching it off lets the walker through', () => {
    assert.equal(route(walker({ inView: false })).verdict, VERDICT_OUTSIDE)
    assert.equal(route(walker({ inView: false }), { ...ALL, frustum: false }).verdict, VERDICT_DRAWN)
    assert.equal(route(walker({ hidden: () => true })).verdict, VERDICT_OCCLUDED)
    assert.equal(route(walker({ hidden: () => true }), { ...ALL, occlusion: false }).verdict, VERDICT_DRAWN)
    // Two meters across at 2 km is under a pixel at 700 pixels a radian.
    assert.equal(route(walker({ distanceM: 2000 })).verdict, VERDICT_TOO_SMALL)
    assert.equal(route(walker({ distanceM: 2000 }), { ...ALL, detail: false }).verdict, VERDICT_DRAWN)
})

test('the depth pyramid is only asked about walkers every cheaper test kept', () => {
    let asked = 0
    const hidden = (): boolean => {
        asked += 1
        return true
    }
    route(walker({ inView: false, hidden }))
    route(walker({ distanceM: 5000, hidden }))
    assert.equal(asked, 0)
    route(walker({ hidden }))
    assert.equal(asked, 1)
})

test('the coarser level takes over where its error shrinks to the allowed pixels, and not before', () => {
    const switchM = levelDistanceM(0.4, PX_PER_RADIAN, 1)
    assert.equal(switchM, 280)
    assert.equal(route(walker({ distanceM: switchM - 1 })).level, 0)
    assert.equal(route(walker({ distanceM: switchM + 1 })).level, 1)
    // Detail off: always the finest.
    assert.equal(route(walker({ distanceM: switchM + 1 }), { ...ALL, detail: false }).level, 0)
})

test('streets are walkable and the middle of a block is not', () => {
    assert.ok(walkable(0.5, 12))
    assert.ok(walkable(12, 23.5))
    // The alley across the chunk's middle.
    assert.ok(walkable(12, 12))
    assert.ok(!walkable(8, 6))
    assert.ok(!walkable(8, 18))
})

test('every street cell of the map can reach the goal, so nobody is ever stranded', () => {
    const map = buildStreetMap(4, 6, 4, 1, 4)
    assert.ok(map.goals.length > 0)
    assert.ok(map.spawns.length > 0)
    const solver = new FlowSolver(map.grid)
    solver.solve(map.goals)
    const { walls } = map.grid
    let open = 0
    for (let cell = 0; cell < walls.length; cell++) {
        if (walls[cell] === 0) {
            open += 1
            assert.notEqual(solver.field.dist[cell], UNREACHED, `cell ${cell}`)
        }
    }
    // Streets, sidewalks and alleys are a good share of a city, and far from all of it.
    const share = open / walls.length
    assert.ok(share > 0.25 && share < 0.6, `walkable share ${share}`)
})
