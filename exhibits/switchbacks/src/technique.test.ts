import assert from 'node:assert/strict'
import { test } from 'node:test'

import { ISLAND_CELLS, ISLAND_SIDE, createDrainage, createRng, drain, fillIslandHeights } from '@cutaway/core'

import { RoadNetwork, markKinds, startingVillages } from './network.ts'
import { CLIFF_GRADE, LAND, RoadSearch, SEA, WET, gradeGround, gradeOf, stepPrice } from './technique.ts'
import type { RoadPrices } from './technique.ts'

const PRICES: RoadPrices = { slope: 4, tollM: 30, roadShare: 0.2 }
const SMALL = 12

interface Small {
    ground: Float32Array
    kinds: Uint8Array
    roads: Uint8Array
}

/** A small rough grid with some sea, some water and a few cells of road. */
function smallWorld(seed: number, relief: number): Small {
    const rng = createRng(seed)
    const ground = new Float32Array(SMALL * SMALL)
    const kinds = new Uint8Array(SMALL * SMALL)
    const roads = new Uint8Array(SMALL * SMALL)
    for (let cell = 0; cell < ground.length; cell++) {
        ground[cell] = rng.next() * relief
        const roll = rng.next()
        kinds[cell] = roll < 0.12 ? SEA : roll < 0.22 ? WET : LAND
        roads[cell] = rng.next() < 0.2 ? 1 : 0
    }
    kinds[0] = LAND
    kinds[kinds.length - 1] = LAND
    return { ground, kinds, roads }
}

const runBetween = (a: number, b: number): number =>
    Math.hypot((a % SMALL) - (b % SMALL), Math.floor(a / SMALL) - Math.floor(b / SMALL))

/**
 * The answer by brute force: offer every step to every cell, over and over, until nothing gets cheaper. `allowed`
 * can forbid steps, to ask what is reachable without them.
 */
function bruteForce(world: Small, prices: RoadPrices, allowed: (from: number, to: number) => boolean): Float64Array {
    const cost = new Float64Array(SMALL * SMALL).fill(Infinity)
    cost[0] = 0
    for (let changed = true; changed;) {
        changed = false
        for (let from = 0; from < cost.length; from++) {
            for (let to = 0; to < cost.length; to++) {
                const run = runBetween(from, to)
                if (run === 0 || run > 1.5 || world.kinds[to] === SEA || !allowed(from, to)) {
                    continue
                }
                const offer =
                    (cost[from] ?? 0) + stepPrice(world.ground, world.kinds, world.roads, prices, from, to, run)
                if (offer < (cost[to] ?? 0) - 1e-9) {
                    cost[to] = offer
                    changed = true
                }
            }
        }
    }
    return cost
}

test("the path's cost equals a brute-force search's, on forty small grids", () => {
    const search = new RoadSearch(SMALL)
    const path = new Int32Array(SMALL * SMALL)
    let reached = 0
    for (let seed = 1; seed <= 40; seed++) {
        const world = smallWorld(seed, 0.6)
        const goal = SMALL * SMALL - 1
        const brute = bruteForce(world, PRICES, () => true)[goal] ?? Infinity
        search.begin(0, goal)
        search.step(world.ground, world.kinds, world.roads, PRICES, Infinity)
        assert.equal(search.found, brute < Infinity, `seed ${seed}`)
        if (!search.found) {
            continue
        }
        reached += 1
        assert.ok(Math.abs((search.cost[goal] ?? 0) - brute) < 1e-3, `seed ${seed}`)
        // And the path adds up to that cost, one step at a time, never through the sea.
        const length = search.path(path)
        assert.deepEqual([path[0], path[length - 1]], [0, goal])
        let sum = 0
        for (let n = 0; n + 1 < length; n++) {
            const [a = 0, b = 0] = [path[n], path[n + 1]]
            assert.ok(runBetween(a, b) < 1.5 && world.kinds[b] !== SEA)
            sum += stepPrice(world.ground, world.kinds, world.roads, PRICES, a, b, runBetween(a, b))
        }
        assert.ok(Math.abs(sum - brute) < 1e-3)
    }
    assert.ok(reached >= 30, `${reached} of 40 grids had a way through`)
})

test('with slope priced, no step is a cliff wherever a way without one exists', () => {
    const search = new RoadSearch(SMALL)
    const path = new Int32Array(SMALL * SMALL)
    let avoided = 0
    let forced = 0
    for (let seed = 1; seed <= 60; seed++) {
        // Relief of a meter and a half: about a third of all steps are cliffs.
        const world = smallWorld(seed, 1.5)
        const goal = SMALL * SMALL - 1
        const gentle = (from: number, to: number): boolean =>
            gradeOf(world.ground, from, to, runBetween(from, to)) <= CLIFF_GRADE
        const wayWithout = (bruteForce(world, PRICES, gentle)[goal] ?? Infinity) < Infinity
        search.begin(0, goal)
        search.step(world.ground, world.kinds, world.roads, PRICES, Infinity)
        const length = search.path(path)
        let cliffs = 0
        for (let n = 0; n + 1 < length; n++) {
            cliffs += gentle(path[n] ?? 0, path[n + 1] ?? 0) ? 0 : 1
        }
        if (wayWithout) {
            assert.equal(cliffs, 0, `seed ${seed}`)
            avoided += 1
        } else if (search.found) {
            forced += 1
        }
    }
    assert.ok(avoided >= 10 && forced >= 5, `${avoided} avoided every cliff, ${forced} had to climb one`)
})

test('a search run a few cells at a time finds the same path as one run at once', () => {
    const world = smallWorld(7, 0.6)
    const whole = new RoadSearch(SMALL)
    const sliced = new RoadSearch(SMALL)
    whole.begin(0, SMALL * SMALL - 1)
    whole.step(world.ground, world.kinds, world.roads, PRICES, Infinity)
    sliced.begin(0, SMALL * SMALL - 1)
    let calls = 0
    while (sliced.step(world.ground, world.kinds, world.roads, PRICES, 5)) {
        calls += 1
    }
    assert.ok(calls > 5)
    assert.deepEqual(sliced.cameFrom, whole.cameFrom)
    assert.equal(sliced.searched, whole.searched)
})

interface Island {
    ground: Float32Array
    kinds: Uint8Array
    villages: Int32Array
    count: number
}

function island(seed: number): Island {
    const heights = new Float32Array(ISLAND_CELLS)
    fillIslandHeights(seed, heights)
    const drainage = drain(heights, -1, true, createDrainage())
    const ground = new Float32Array(ISLAND_CELLS)
    gradeGround(heights, ISLAND_SIDE, 1, ground)
    const kinds = new Uint8Array(ISLAND_CELLS)
    markKinds(heights, drainage, -1, 100, kinds)
    const villages = new Int32Array(8)
    const count = startingVillages(seed, ground, kinds, ISLAND_SIDE, 56, villages)
    return { ground, kinds, villages, count }
}

function build(world: Island, prices: RoadPrices, budget: number): RoadNetwork {
    const network = new RoadNetwork(ISLAND_SIDE)
    for (let n = 0; n < world.count; n++) {
        assert.ok(network.found(world.kinds, world.villages[n] ?? 0))
    }
    while (network.tick(world.ground, world.kinds, prices, budget)) {
        // One slice of one search.
    }
    return network
}

test('the same seed and villages give the same roads, however the search is sliced', () => {
    const world = island(1)
    assert.equal(world.count, 5)
    const once = build(world, PRICES, Infinity)
    const sliced = build(world, PRICES, 300)
    assert.deepEqual(sliced.roads, once.roads)
    assert.equal(sliced.lengthM, once.lengthM)
    assert.equal(once.cutOff, 0)
    // Five villages ask for ten roads, and every village is on one.
    for (let n = 0; n < 5; n++) {
        assert.equal(once.roads[world.villages[n] ?? 0], 1)
    }
})

test('pricing slope makes roads longer and far less steep', () => {
    for (let seed = 1; seed <= 3; seed++) {
        const world = island(seed)
        const priced = build(world, PRICES, Infinity)
        const free = build(world, { ...PRICES, slope: 0 }, Infinity)
        assert.ok(priced.lengthM > free.lengthM * 1.15, `seed ${seed}: ${priced.lengthM} m against ${free.lengthM} m`)
        assert.ok(priced.steepest < 0.2, `seed ${seed}: priced, the steepest stretch is ${priced.steepest}`)
        assert.ok(free.steepest > 0.3, `seed ${seed}: free, the steepest stretch is ${free.steepest}`)
    }
})

test('the discount on built road makes separate roads share: less road for the same villages', () => {
    for (let seed = 1; seed <= 3; seed++) {
        const world = island(seed)
        const shared = build(world, PRICES, Infinity)
        const apart = build(world, { ...PRICES, roadShare: 1 }, Infinity)
        assert.ok(apart.lengthM > shared.lengthM * 1.2, `seed ${seed}: ${apart.lengthM} m against ${shared.lengthM} m`)
        assert.ok(apart.searched > shared.searched)
    }
})

test('a road never enters the sea, and a village is not founded on water or on another village', () => {
    const world = island(2)
    const network = build(world, PRICES, Infinity)
    for (let cell = 0; cell < ISLAND_CELLS; cell++) {
        assert.ok(network.roads[cell] === 0 || world.kinds[cell] !== SEA)
    }
    assert.equal(network.found(world.kinds, world.kinds.indexOf(SEA)), false)
    assert.equal(network.found(world.kinds, world.kinds.indexOf(WET)), false)
    assert.equal(network.found(world.kinds, (world.villages[0] ?? 0) + 2), false)
    // Rebuilding with the villages kept gives the same network.
    const before = network.lengthM
    network.reset(true)
    network.settle(world.ground, world.kinds, PRICES)
    assert.equal(network.lengthM, before)
})
