import assert from 'node:assert/strict'
import { test } from 'node:test'

import { HLOD_LEVELS, parseChunkRecipe, parseTileMesh } from '@cutaway/core'
import type { ChunkContent, MeshSource, MeshTable } from '@cutaway/core'

import { bakeRecipeTile, coarsen, meshTile, rasterizeWorld } from './hlod.ts'
import type { HlodSource } from './hlod.ts'
import type { LodLevel } from './lod.ts'

/** A box-shaped stand-in for a kit model: enough for the grid, which only reads a model's bounds. */
function model(width: number, height: number, depth: number): MeshSource {
    return {
        vertices: new Float32Array(0),
        indices: new Uint32Array(0),
        min: [-width / 2, 0, -depth / 2],
        max: [width / 2, height, depth / 2],
    }
}

function chain(mesh: MeshSource, errors: readonly number[]): LodLevel[] {
    return errors.map((errorM, k) => ({
        mesh,
        triangles: 100 >> k,
        errorM,
        bytes: 0,
        kind: k === 0 ? 'original' : 'simplified',
    }))
}

/**
 * Model 0 is a house 2 m wide, 2 m tall and 1 m deep, with three levels; model 1 is a hydrant, far too small for
 * any grid.
 */
const CHAINS = [chain(model(2, 2, 1), [0, 0.1, 0.3]), chain(model(0.1, 0.2, 0.1), [0])]
/** The joined mesh table as a recipe stand-in numbers it: two models, then the house's two LOD levels. */
const TABLE: MeshTable = {
    modelCount: 4,
    vertexStart: new Uint32Array(4),
    vertexCount: new Uint32Array([100, 10, 50, 20]),
    indexStart: new Uint32Array(4),
    indexCount: new Uint32Array([300, 30, 150, 60]),
    min: new Float32Array(12),
    max: new Float32Array(12),
    vertices: new Float32Array(0),
    indices: new Uint16Array(0),
}

/** A world of 4 x 4 chunks of 8 m. Every chunk has a house at its centre and a hydrant in a corner. */
function source(): HlodSource {
    const chunk: ChunkContent & { model: number[] } = {
        district: 0,
        count: 2,
        x: [4, 1],
        z: [4, 1],
        yaw: [0, 0],
        scale: [1, 1],
        kind: [0, 1],
        model: [0, 1],
    }
    return {
        world: { seed: 1, sizeChunks: 4, chunkSizeM: 8 },
        chunk: () => chunk,
        chains: CHAINS,
        lods: {
            file: '',
            bytes: 0,
            models: [
                { first: 0, levels: [] },
                { first: 2, levels: [] },
            ],
        },
        table: TABLE,
    }
}

test('a recipe stand-in keeps what is big enough, each at the simplest level that fits', () => {
    const spec = { spanChunks: 2, kind: 'recipe', targetErrorM: 0.25 } as const
    const tile = bakeRecipeTile(source(), spec, 1, 0)
    const recipe = parseChunkRecipe(tile.bytes.buffer, 16)
    assert.equal(recipe.count, 4, 'four houses, no hydrants')
    // Level 1 of model 0 is the first LOD entry, which the joined table numbers after the kit's two models.
    assert.deepEqual([...recipe.model], [2, 2, 2, 2])
    assert.deepEqual(
        [...recipe.x].map((x) => Math.round(x)),
        [4, 12, 4, 12],
        'placed within the tile, not the chunk',
    )
    assert.equal(tile.triangles, 4 * 50)
    // The worst of what was done: a hydrant of 0.24 m left out, against houses 0.1 m wrong.
    assert.ok(Math.abs(tile.errorM - Math.hypot(0.1, 0.2, 0.1)) < 1e-6)
    assert.ok(tile.errorM <= spec.targetErrorM)
})

test('the height grid has a block where each house stands, and nothing for what is too small', () => {
    const grid = rasterizeWorld(source(), 0.5)
    assert.equal(grid.size, 64)
    let filled = 0
    for (const steps of grid.steps) {
        filled += steps > 0 ? 1 : 0
    }
    // A 2 m by 1 m footprint on a half-metre grid is 4 by 2 cells; sixteen houses.
    assert.equal(filled, 16 * 8)
    assert.equal(grid.steps[8 * 64 + 8], 16, 'two metres tall, in steps of an eighth of a metre')
    assert.equal(grid.steps[2 * 64 + 2], 0, 'the hydrant left no mark')
})

test('a coarser grid keeps a block where half of it was filled, at the same height in metres', () => {
    const fine = rasterizeWorld(source(), 0.5)
    const coarse = coarsen(fine)
    assert.equal(coarse.size, 32)
    assert.equal(coarse.cellM, 1)
    let filled = 0
    for (const steps of coarse.steps) {
        filled += steps > 0 ? 1 : 0
        assert.ok(steps === 0 || steps === 8, 'two metres is eight steps of a quarter')
    }
    // Each house lies across the line between two rows of coarse cells and half-fills four of them.
    assert.equal(filled, 16 * 4)
})

test('a mesh tile is tops and walls: one box per house, with nothing where tiles meet', () => {
    const grid = rasterizeWorld(source(), 0.5)
    const colours = {
        top: [
            [0.1, 0.1],
            [0, 0],
        ],
        side: [
            [0.6, 0.6],
            [0, 0],
        ],
    }
    const tile = meshTile(grid, 32, 0, 0, colours)
    const mesh = parseTileMesh(tile.bytes.buffer)
    // Four houses in a tile of two by two chunks: each one top and four walls.
    assert.equal(mesh.triangleCount, 4 * 5 * 2)
    assert.equal(tile.triangles, mesh.triangleCount)
    assert.equal(tile.liveBytes, mesh.bytes)
    assert.equal(mesh.heightM, 2)
    assert.equal(tile.errorM, 0.5, 'a cell')
    const part = mesh.parts[0]
    if (part === undefined) {
        throw new Error('the mesh has no part')
    }
    for (let at = 0; at < part.vertices.length; at += 8) {
        const px: number = part.vertices[at] ?? 0
        const pz: number = part.vertices[at + 2] ?? 0
        assert.ok(px > 0 && px < 16 && pz > 0 && pz < 16, 'inside the tile')
    }
})

test('the levels the bake uses divide the world into whole cells that fit a byte', () => {
    const worldM = 32 * 24
    let finest = 0
    for (const spec of HLOD_LEVELS) {
        if (spec.kind !== 'mesh') {
            continue
        }
        finest ||= spec.targetErrorM
        const cells = (spec.spanChunks * 24) / spec.targetErrorM
        assert.ok(Number.isInteger(Math.round(cells * 1e6) / 1e6) && cells <= 255, `${cells} cells across a tile`)
        assert.ok(Number.isInteger(Math.log2(spec.targetErrorM / finest)), 'each grid is the one before, halved')
    }
    assert.ok(Number.isInteger(Math.round((worldM / finest) * 1e6) / 1e6))
})
