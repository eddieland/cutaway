import assert from 'node:assert/strict'
import { test } from 'node:test'

import { buildDungeonMesh, placeProps, tileToWorldX, tileToWorldZ } from './dungeon-mesh.ts'
import { generateDungeon } from './dungeon.ts'

const dungeon = generateDungeon({
    seed: 3,
    width: 48,
    height: 48,
    depth: 4,
    roomSize: 0.7,
    loopChance: 0.25,
    connect: true,
})

test('the mesh has a run of triangles for every room and corridor, and they cover the index list', () => {
    const mesh = buildDungeonMesh(dungeon)
    assert.equal(mesh.cells, dungeon.rooms.length + dungeon.corridors.length)
    assert.equal(mesh.cellStart[0], 0)
    assert.equal(mesh.cellStart[mesh.cells], mesh.indices.length)
    for (let c = 0; c < mesh.cells; c++) {
        const count = (mesh.cellStart[c + 1] ?? 0) - (mesh.cellStart[c] ?? 0)
        assert.ok(count >= 6 * 5 && count % 6 === 0, `cell ${c} has ${count} indices`)
    }
    const vertices = mesh.positions.length / 3
    assert.equal(mesh.normals.length, vertices * 3)
    assert.equal(mesh.uvs.length, vertices * 2)
    assert.equal(mesh.aux.length, vertices * 2)
    assert.ok(mesh.indices.every((index) => index < vertices))
})

test('no wall face is built between two solid tiles: side faces equal the floor edges that meet a wall', () => {
    const mesh = buildDungeonMesh(dungeon)
    let edges = 0
    const { width, height, tiles } = dungeon
    const solid = (x: number, z: number): boolean =>
        x < 0 || z < 0 || x >= width || z >= height || tiles[z * width + x] === 0
    for (let z = 0; z < height; z++) {
        for (let x = 0; x < width; x++) {
            if (!solid(x, z)) {
                edges +=
                    Number(solid(x - 1, z)) +
                    Number(solid(x + 1, z)) +
                    Number(solid(x, z - 1)) +
                    Number(solid(x, z + 1))
            }
        }
    }
    let sideQuads = 0
    for (let v = 0; v < mesh.normals.length / 3; v += 4) {
        sideQuads += mesh.normals[v * 3 + 1] === 0 ? 1 : 0
    }
    assert.equal(sideQuads, edges)
})

test('a sealed room is marked on its floor, and only there', () => {
    const sealed = new Uint8Array(dungeon.rooms.length)
    sealed[2] = sealed[5] = 1
    const mesh = buildDungeonMesh(dungeon, { sealed })
    let marked = 0
    for (let v = 0; v < mesh.aux.length / 2; v++) {
        marked += mesh.aux[v * 2 + 1] === 1 ? 1 : 0
    }
    assert.equal(marked, 2 * 4, 'four floor corners per sealed room')
})

test('doors, when asked for, are two extra runs per corridor after the cells', () => {
    const plain = buildDungeonMesh(dungeon)
    const withDoors = buildDungeonMesh(dungeon, { doors: true })
    assert.equal(plain.doors, 0)
    assert.equal(withDoors.doors, dungeon.corridors.length * 2)
    assert.equal(withDoors.cells, plain.cells)
    assert.equal(withDoors.cellStart.length, plain.cells + withDoors.doors + 1)
    for (let door = 0; door < withDoors.doors; door++) {
        const run = plain.cells + door
        // Two faces and a top: three rectangles.
        assert.equal((withDoors.cellStart[run + 1] ?? 0) - (withDoors.cellStart[run] ?? 0), 18)
    }
    assert.equal(withDoors.cellStart[plain.cells], plain.indices.length, 'the cells come first, unchanged')
})

test('props stand inside rooms, clear of the walls, sorted by kind, the same every time', () => {
    const props = placeProps(dungeon, 3, 5, 0.2)
    assert.ok(props.count > 20, `${props.count} props`)
    assert.deepEqual(placeProps(dungeon, 3, 5, 0.2).x, props.x)
    assert.equal(props.kindStart[5], props.count)
    for (let i = 0; i < props.count; i++) {
        const room = dungeon.rooms[props.room[i] ?? -1]
        assert.ok(room !== undefined)
        const x = props.x[i] ?? 0
        const z = props.z[i] ?? 0
        assert.ok(x > tileToWorldX(dungeon, room.x0 + 1) && x < tileToWorldX(dungeon, room.x1 - 1))
        assert.ok(z > tileToWorldZ(dungeon, room.z0 + 1) && z < tileToWorldZ(dungeon, room.z1 - 1))
        assert.ok(i === 0 || (props.kind[i] ?? 0) >= (props.kind[i - 1] ?? 0))
    }
})
