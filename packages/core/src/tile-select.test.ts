import assert from 'node:assert/strict'
import { test } from 'node:test'

import { HLOD_LEVELS } from './hlod.ts'
import { pixelsPerRadian, projectedPx } from './lod.ts'
import {
    DEFAULT_ALLOWED_PX,
    HYSTERESIS,
    TileSelector,
    chunksWithinM,
    distanceToTileM,
    loadRadiusM,
    shareBudget,
} from './tile-select.ts'
import type { HorizonSettings, LiveTiles, TileTree } from './tile-select.ts'

/** The tree the bake makes for the 32 x 32 chunk world, with every tile's error at its level's target. */
function tree(): TileTree {
    const world = 32
    const levels = HLOD_LEVELS.length
    const tilesPerSide = new Uint16Array(levels)
    const tileSizeM = new Float32Array(levels)
    const maxErrorM = new Float32Array(levels)
    const errorM: Float32Array[] = []
    HLOD_LEVELS.forEach((spec, level) => {
        tilesPerSide[level] = world / spec.spanChunks
        tileSizeM[level] = 24 * spec.spanChunks
        maxErrorM[level] = spec.targetErrorM
        errorM.push(new Float32Array((world / spec.spanChunks) ** 2).fill(spec.targetErrorM))
    })
    return { levels, chunkSizeM: 24, tilesPerSide, tileSizeM, errorM, maxErrorM, heightM: 8 }
}

const TREE = tree()
const TOP = TREE.levels - 1
const K = pixelsPerRadian(540, Math.PI / 3)
const SETTINGS: HorizonSettings = { allowedPx: DEFAULT_ALLOWED_PX, hysteresis: HYSTERESIS, viewDistanceM: 3000 }
const EVERYTHING: LiveTiles = { slotOf: () => 1 }

/** Tiles are live when their centre is within their level's load radius: what the streamers would hold. */
function loadedAround(camX: number, camY: number, camZ: number, settings: HorizonSettings): LiveTiles {
    return {
        slotOf(level, tx, tz) {
            const size = TREE.tileSizeM[level] ?? 0
            const d = Math.hypot((tx + 0.5) * size - camX, (tz + 0.5) * size - camZ)
            return d <= loadRadiusM(TREE, level, camY, K, settings) ? 1 : -1
        },
    }
}

/** How many drawn tiles cover the ground point (x, z). */
function coverAt(selector: TileSelector, x: number, z: number): number {
    let cover = 0
    for (let i = 0; i < selector.count; i++) {
        const size = TREE.tileSizeM[selector.level[i] ?? 0] ?? 0
        const tx = selector.tx[i] ?? 0
        const tz = selector.tz[i] ?? 0
        if (x >= tx * size && x < (tx + 1) * size && z >= tz * size && z < (tz + 1) * size) {
            cover += 1
        }
    }
    return cover
}

test('distance to a tile is to its nearest point, and zero inside it', () => {
    assert.equal(distanceToTileM(TREE, 0, 0, 0, 12, 4, 12), 0)
    assert.equal(distanceToTileM(TREE, 0, 0, 0, 12, 108, 12), 100, 'straight above: the height over its roofs')
    assert.equal(distanceToTileM(TREE, 0, 0, 0, 54, 4, 12), 30)
    assert.equal(distanceToTileM(TREE, TOP, 0, 0, -300, 4, -400), 500)
})

test('the drawn tiles cover the ground exactly once: no gaps and no overlaps', () => {
    const selector = new TileSelector()
    for (const [camX, camY, camZ] of [
        [400, 90, 300],
        [10, 3, 760],
        [-2000, 40, 5000],
    ] as const) {
        selector.select(TREE, EVERYTHING, camX, camY, camZ, K, SETTINGS)
        assert.equal(selector.holes, 0)
        for (let i = 0; i < 4000; i++) {
            // Points spread over the view disc by a fixed spiral.
            const r = Math.sqrt(i / 4000) * (SETTINGS.viewDistanceM - 1)
            const a = i * 2.399_963
            assert.equal(coverAt(selector, camX + Math.cos(a) * r, camZ + Math.sin(a) * r), 1)
        }
    }
})

test('every stand-in drawn is within the allowed error, and what is underfoot is a real chunk', () => {
    const selector = new TileSelector()
    selector.select(TREE, EVERYTHING, 400, 3, 300, K, SETTINGS)
    for (let i = 0; i < selector.count; i++) {
        assert.ok(
            (selector.px[i] ?? 0) <= SETTINGS.allowedPx + 1e-6,
            `level ${selector.level[i]} at ${selector.px[i]} px`,
        )
    }
    assert.ok(selector.worstPx <= SETTINGS.allowedPx && selector.worstPx > SETTINGS.allowedPx / 2)
    assert.ok((selector.perLevel[0] ?? 0) > 0, 'chunks near the camera')
    assert.ok((selector.perLevel[TOP] ?? 0) > 0, 'whole worlds at the horizon')
    assert.deepEqual(
        [...selector.perLevel.subarray(0, TREE.levels)].filter((n) => n === 0),
        [],
        'every level is used',
    )
})

test('detail falls off with distance: along any line, the level never gets finer further out', () => {
    const selector = new TileSelector()
    selector.select(TREE, EVERYTHING, 400, 3, 300, K, SETTINGS)
    for (const angle of [0, 0.7, 2.1, 4.4]) {
        let last = 0
        for (let r = 1; r < 2990; r += 7) {
            const x = 400 + Math.cos(angle) * r
            const z = 300 + Math.sin(angle) * r
            let level = -1
            for (let i = 0; i < selector.count; i++) {
                const size = TREE.tileSizeM[selector.level[i] ?? 0] ?? 0
                if (Math.floor(x / size) === selector.tx[i] && Math.floor(z / size) === selector.tz[i]) {
                    level = selector.level[i] ?? 0
                }
            }
            // A big tile's far corner is further than a small tile beside it, so allow one level of slack.
            assert.ok(level >= last - 1, `level ${level} beyond level ${last} at ${r} m`)
            last = Math.max(last, level)
        }
    }
})

test('the horizon costs hundreds of tiles; the same view in chunks would cost tens of thousands', () => {
    const selector = new TileSelector()
    const counts: number[] = []
    for (const viewDistanceM of [750, 1500, 3000]) {
        selector.select(TREE, EVERYTHING, 400, 3, 300, K, { ...SETTINGS, viewDistanceM })
        counts.push(selector.count)
    }
    const [near = 0, mid = 0, far = 0] = counts
    assert.ok(far < 600, `${far} tiles to 3 km`)
    assert.equal(chunksWithinM(TREE, 3000), 49_087)
    // Four times the ground from 750 m to 1.5 km, and again to 3 km: the tiles grow far more slowly.
    assert.ok(mid < near * 1.6 && far < mid * 2.2, `${near}, ${mid}, ${far}`)
})

test('a tile whose children have not all arrived is drawn itself: late, never a hole', () => {
    const selector = new TileSelector()
    selector.select(TREE, EVERYTHING, 400, 3, 300, K, SETTINGS)
    const complete = selector.count
    // One chunk under the camera is missing.
    const missing: LiveTiles = { slotOf: (level, tx, tz) => (level === 0 && tx === 16 && tz === 12 ? -1 : 1) }
    selector.select(TREE, missing, 400, 3, 300, K, SETTINGS)
    assert.equal(selector.holes, 0)
    assert.equal(selector.waiting, 1)
    assert.equal(selector.count, complete - 3, 'four chunks are replaced by their parent')
    assert.equal(coverAt(selector, 400, 300), 1)
    // Nothing has arrived but the top level: the world is drawn from that alone.
    const topOnly: LiveTiles = { slotOf: (level) => (level === TOP ? 1 : -1) }
    selector.select(TREE, topOnly, 400, 3, 300, K, SETTINGS)
    assert.equal(selector.holes, 0)
    assert.equal(selector.perLevel[TOP], selector.count)
    // And with nothing at all, every top tile in view is a hole.
    selector.select(TREE, { slotOf: () => -1 }, 400, 3, 300, K, SETTINGS)
    assert.equal(selector.count, 0)
    assert.equal(selector.holes, 68, 'every copy of the world within three kilometres')
})

test('what the walk asks for is inside the load radius of its level', () => {
    const selector = new TileSelector()
    for (const [camX, camY, camZ] of [
        [400, 3, 300],
        [391, 120, 12],
        [-80, 45, 1000],
    ] as const) {
        for (const allowedPx of [1, 2, 4]) {
            const settings = { ...SETTINGS, allowedPx }
            selector.select(TREE, EVERYTHING, camX, camY, camZ, K, settings)
            const ideal = selector.count
            const idealLeaves = selector.perLevel[0]
            // The same view when only tiles inside the radii have arrived: nothing is missing.
            selector.select(TREE, loadedAround(camX, camY, camZ, settings), camX, camY, camZ, K, settings)
            assert.equal(selector.waiting, 0, `waiting at ${camX}, ${camY}, ${camZ} with ${allowedPx} px`)
            assert.equal(selector.holes, 0)
            assert.equal(selector.count, ideal)
            assert.equal(selector.perLevel[0], idealLeaves)
        }
    }
})

test('from high up no chunk is wanted, and none is loaded', () => {
    const selector = new TileSelector()
    selector.select(TREE, EVERYTHING, 400, 150, 300, K, SETTINGS)
    assert.equal(selector.perLevel[0], 0)
    assert.equal(loadRadiusM(TREE, 0, 150, K, SETTINGS), 0)
    assert.ok(loadRadiusM(TREE, 0, 3, K, SETTINGS) > 60)
    assert.ok(loadRadiusM(TREE, TOP, 150, K, SETTINGS) > SETTINGS.viewDistanceM)
})

test('a camera that breathes on a split boundary flips nothing with hysteresis, and does without', () => {
    // Stand where the tile at (2, 1) of level 3 is exactly at the allowed error, and sway a little.
    const level = 3
    const boundary = ((TREE.maxErrorM[level] ?? 0) * K) / SETTINGS.allowedPx
    const camZ = 1.5 * (TREE.tileSizeM[level] ?? 0)
    const flips = (hysteresis: number): number => {
        const selector = new TileSelector()
        const settings = { ...SETTINGS, hysteresis }
        let changes = 0
        let last = 0
        for (let frame = 0; frame < 400; frame++) {
            const camX = 2 * (TREE.tileSizeM[level] ?? 0) - boundary + Math.sin(frame * 0.6) * 0.3
            selector.select(TREE, EVERYTHING, camX, 3, camZ, K, settings)
            // The first sway settles which side of the boundary things start on; count from then.
            if (frame > 20 && selector.count !== last) {
                changes += 1
            }
            last = selector.count
        }
        return changes
    }
    assert.equal(flips(HYSTERESIS), 0)
    assert.ok(flips(0) > 50, `${flips(0)} flips without hysteresis`)
})

test('the error labelled on a tile is its own error seen from here', () => {
    const selector = new TileSelector()
    selector.select(TREE, EVERYTHING, 400, 3, 300, K, SETTINGS)
    for (let i = 0; i < selector.count; i++) {
        const level = selector.level[i] ?? 0
        const d = distanceToTileM(TREE, level, selector.tx[i] ?? 0, selector.tz[i] ?? 0, 400, 3, 300)
        assert.ok(Math.abs((selector.px[i] ?? 0) - projectedPx(TREE.maxErrorM[level] ?? 0, d, K)) < 1e-4)
    }
})

test('the memory budget goes to the levels that have ground to hold, in proportion to what it weighs', () => {
    const out = new Float64Array(3)
    // Three levels asking for 100 m, 200 m and 400 m of ground, each a quarter as heavy as the one before.
    shareBudget([100, 200, 400], [16, 4, 1], 3, 90, out)
    assert.deepEqual([...out], [30, 30, 30], 'four times the ground at a quarter the weight is the same bytes')
    // From high up no chunk is asked for, and its share goes to the others.
    shareBudget([0, 200, 400], [16, 4, 1], 3, 90, out)
    assert.deepEqual([...out], [0, 45, 45])
    shareBudget([0, 0, 0], [16, 4, 1], 3, 90, out)
    assert.deepEqual([...out], [0, 0, 0])
    // With the real radii: down in the street the chunks get a share, and the three always add up to the budget.
    const radii = [0, 1, 2].map((level) => loadRadiusM(TREE, level, 3, K, SETTINGS))
    shareBudget(radii, [870, 179, 79], 3, 64, out)
    assert.ok((out[0] ?? 0) > 5 && (out[1] ?? 0) > 5 && (out[2] ?? 0) > 5, [...out].join(', '))
    assert.ok(Math.abs((out[0] ?? 0) + (out[1] ?? 0) + (out[2] ?? 0) - 64) < 1e-9)
})
