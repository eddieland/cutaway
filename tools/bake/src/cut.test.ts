import assert from 'node:assert/strict'
import { test } from 'node:test'

import { isCutManifest, parseCutIsland } from '@cutaway/core'

import { buildClusterHierarchy } from './cluster-hierarchy.ts'
import { bakeCut } from './cut.ts'
import { ISLAND_CELL_M, islandMesh } from './island.ts'

// A small island, 48 cells a side: 4,608 triangles.
const CELLS = 48
const { manifest, files } = await bakeCut(CELLS)
const wire = files.get(manifest.file) ?? new Uint8Array(0)

/** Inflate as the exhibit will: with the platform's own stream, which Node has too. */
function inflate(bytes: Uint8Array): Promise<ArrayBuffer> {
    const stream = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(new DecompressionStream('gzip'))
    return new Response(stream).arrayBuffer()
}

test('the bake is one gzip file that is not named as one, in a directory named after its content', async () => {
    assert.deepEqual([...files.keys()], [manifest.file])
    assert.ok(!manifest.file.endsWith('.gz'))
    assert.deepEqual([...wire.subarray(0, 2)], [0x1f, 0x8b], 'a gzip stream')
    assert.match(manifest.dir, /^cut-[0-9a-f]{8}\/$/u)
    assert.equal(manifest.wireBytes, wire.length)
    assert.equal(manifest.bytes, (await inflate(wire)).byteLength)
    assert.ok(manifest.wireBytes < manifest.bytes * 0.6, `${manifest.wireBytes} of ${manifest.bytes} bytes`)
    const again = await bakeCut(CELLS)
    assert.equal(again.manifest.dir, manifest.dir)
    assert.notEqual((await bakeCut(CELLS + 1)).manifest.dir, manifest.dir)
})

test('the file round-trips: inflated and parsed, it is the island and its hierarchy', async () => {
    const mesh = islandMesh(CELLS)
    const hierarchy = await buildClusterHierarchy(mesh)
    const buffer = await inflate(wire)
    const island = parseCutIsland(buffer, manifest)
    assert.deepEqual(island.positions, mesh.positions)
    assert.deepEqual(island.clusters, hierarchy.clusters)
    assert.deepEqual(island.bounds, hierarchy.bounds)
    assert.deepEqual(island.vertices, hierarchy.vertices)
    assert.deepEqual(new Uint8Array(buffer, island.triangleWords.byteOffset), hierarchy.triangles)
    assert.equal(island.bounds.buffer, buffer, 'views, not copies')
    // Handing over the file as fetched, still compressed, is caught by its size.
    assert.throws(() => parseCutIsland(new Uint8Array(wire).buffer, manifest), /bytes inflated/u)
})

test('the manifest says what the file holds, and survives JSON', () => {
    assert.equal(manifest.sizeM, CELLS * ISLAND_CELL_M)
    assert.equal(manifest.vertexCount, (CELLS + 1) ** 2)
    assert.equal(manifest.triangleCount, CELLS * CELLS * 2)
    assert.equal(manifest.maxTriangles, 64)
    assert.equal(manifest.levels[0]?.triangles, manifest.triangleCount)
    assert.equal(
        manifest.levels.reduce((sum, level) => sum + level.clusters, 0),
        manifest.clusterCount,
    )
    const text = JSON.stringify(manifest)
    const read: unknown = JSON.parse(text)
    assert.ok(isCutManifest(read))
    assert.deepEqual(read, manifest)
})
