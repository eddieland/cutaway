import assert from 'node:assert/strict'
import { test } from 'node:test'

import { CORRIDOR_FLOOR, MIN_LEAF, ROOM_FLOOR, SOLID, deadEnds, generateDungeon, split } from './technique.ts'
import type { Dungeon, DungeonSettings, Rect } from './technique.ts'

const BASE: DungeonSettings = {
    seed: 1,
    width: 48,
    height: 48,
    depth: 4,
    roomSize: 0.7,
    loopChance: 0.25,
    connect: true,
}

function overlap(a: Rect, b: Rect): boolean {
    return a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1
}

/** Everything a dungeon must be, whatever its settings. Returns a description of the first fault, or ''. */
function fault(d: Dungeon): string {
    const leaves = d.nodes.filter((node) => node.a === -1)
    if (leaves.length !== d.rooms.length) {
        return 'a leaf has no room'
    }
    let area = 0
    for (const leaf of leaves) {
        area += (leaf.x1 - leaf.x0) * (leaf.z1 - leaf.z0)
        if (leaf.x1 - leaf.x0 < MIN_LEAF || leaf.z1 - leaf.z0 < MIN_LEAF) {
            return 'a leaf is too small'
        }
    }
    if (area !== d.width * d.height) {
        return 'the leaves do not tile the floor'
    }
    for (const [r, room] of d.rooms.entries()) {
        const leaf = d.nodes[room.node]!
        const inside = room.x0 > leaf.x0 && room.z0 > leaf.z0 && room.x1 < leaf.x1 && room.z1 < leaf.z1
        if (!inside || room.x1 - room.x0 < 3 || room.z1 - room.z0 < 3) {
            return `room ${r} does not fit its leaf`
        }
        for (let other = r + 1; other < d.rooms.length; other++) {
            // One tile bigger all round: rooms must not even share a wall.
            const o = d.rooms[other]!
            if (overlap({ x0: room.x0 - 1, z0: room.z0 - 1, x1: room.x1 + 1, z1: room.z1 + 1 }, o)) {
                return `rooms ${r} and ${other} touch`
            }
        }
    }
    for (const [c, corridor] of d.corridors.entries()) {
        const length = corridor.alongX ? corridor.x1 - corridor.x0 : corridor.z1 - corridor.z0
        if (length < 2) {
            return `corridor ${c} is shorter than the two walls it passes through`
        }
        // Grown by a tile along x, then along z: a corridor may share an edge with the two rooms it joins
        // and with nothing else. Meeting another corridor corner to corner, round a pillar, is allowed.
        const wide = { x0: corridor.x0 - 1, z0: corridor.z0, x1: corridor.x1 + 1, z1: corridor.z1 }
        const tall = { x0: corridor.x0, z0: corridor.z0 - 1, x1: corridor.x1, z1: corridor.z1 + 1 }
        for (const [r, room] of d.rooms.entries()) {
            const ends = r === corridor.a || r === corridor.b
            if (overlap(corridor, room) || ((overlap(wide, room) || overlap(tall, room)) && !ends)) {
                return `corridor ${c} runs into room ${r}`
            }
        }
        for (let other = c + 1; other < d.corridors.length; other++) {
            if (overlap(wide, d.corridors[other]!) || overlap(tall, d.corridors[other]!)) {
                return `corridors ${c} and ${other} touch`
            }
        }
        const a = d.rooms[corridor.a]!
        const b = d.rooms[corridor.b]!
        const meets = corridor.alongX
            ? corridor.x0 === a.x1 &&
              corridor.x1 === b.x0 &&
              corridor.z0 >= Math.max(a.z0, b.z0) &&
              corridor.z1 <= Math.min(a.z1, b.z1)
            : corridor.z0 === a.z1 &&
              corridor.z1 === b.z0 &&
              corridor.x0 >= Math.max(a.x0, b.x0) &&
              corridor.x1 <= Math.min(a.x1, b.x1)
        if (!meets) {
            return `corridor ${c} does not run from room ${corridor.a} to room ${corridor.b}`
        }
    }
    let floor = 0
    for (const tile of d.tiles) {
        floor += tile === SOLID ? 0 : 1
    }
    let expected = 0
    for (const rect of [...d.rooms, ...d.corridors]) {
        expected += (rect.x1 - rect.x0) * (rect.z1 - rect.z0)
    }
    return floor === expected ? '' : 'the tiles do not match the rooms and corridors'
}

test('the cuts stop at the depth asked for and tile the floor', () => {
    for (let depth = 0; depth <= 6; depth++) {
        const nodes = split(3, 64, 64, depth)
        const leaves = nodes.filter((node) => node.a === -1)
        assert.ok(leaves.length <= 2 ** depth)
        assert.ok(nodes.every((node) => node.depth <= depth))
        assert.equal(nodes.length, leaves.length * 2 - 1, 'a binary tree')
    }
    assert.equal(split(3, 64, 64, 4).filter((node) => node.a === -1).length, 16)
})

test('a thousand seeds: every room is reachable, rooms never touch, corridors join only their two rooms', () => {
    for (let seed = 0; seed < 1000; seed++) {
        const d = generateDungeon({ ...BASE, seed })
        assert.equal(fault(d), '', `seed ${seed}`)
        assert.equal(d.reachableCount, d.rooms.length, `seed ${seed}`)
        const tree = d.corridors.filter((corridor) => corridor.tree).length
        assert.equal(tree, d.rooms.length - 1, 'a spanning tree has one corridor fewer than rooms')
    }
})

test('it holds at every depth, room size and loop chance, on a floor that is not square', () => {
    let checked = 0
    for (let seed = 0; seed < 40; seed++) {
        for (const depth of [1, 2, 3, 5, 6]) {
            for (const roomSize of [0, 0.5, 1]) {
                for (const loopChance of [0, 1]) {
                    const d = generateDungeon({ ...BASE, seed, depth, roomSize, loopChance, width: 80, height: 56 })
                    assert.equal(fault(d), '', `seed ${seed} depth ${depth} size ${roomSize} loops ${loopChance}`)
                    assert.equal(d.reachableCount, d.rooms.length)
                    checked += 1
                }
            }
        }
    }
    assert.equal(checked, 1200)
})

test('the same seed gives the same dungeon; another seed gives another', () => {
    const a = generateDungeon(BASE)
    const b = generateDungeon(BASE)
    assert.deepEqual(a.tiles, b.tiles)
    assert.deepEqual(a.rooms, b.rooms)
    assert.deepEqual(a.corridors, b.corridors)
    assert.notDeepEqual(generateDungeon({ ...BASE, seed: 2 }).tiles, a.tiles)
})

test('the loop chance adds corridors and moves nothing: rooms stay put, dead ends only fall', () => {
    for (let seed = 0; seed < 50; seed++) {
        const none = generateDungeon({ ...BASE, seed, loopChance: 0 })
        const some = generateDungeon({ ...BASE, seed, loopChance: 0.4 })
        const all = generateDungeon({ ...BASE, seed, loopChance: 1 })
        assert.deepEqual(some.rooms, none.rooms)
        assert.equal(none.corridors.length, none.rooms.length - 1, 'no loops: the tree alone')
        assert.ok(some.corridors.length >= none.corridors.length && all.corridors.length >= some.corridors.length)
        assert.ok(deadEnds(all) <= deadEnds(some) && deadEnds(some) <= deadEnds(none))
    }
})

test('break it: without the connection pass rooms are sealed off, and the flood fill counts them', () => {
    let sealedDungeons = 0
    let reached = 0
    let rooms = 0
    for (let seed = 0; seed < 200; seed++) {
        const d = generateDungeon({ ...BASE, seed, connect: false })
        assert.equal(fault(d), '', `seed ${seed}`)
        assert.ok(d.corridors.every((corridor) => !corridor.tree))
        sealedDungeons += d.reachableCount < d.rooms.length ? 1 : 0
        reached += d.reachableCount
        rooms += d.rooms.length
        assert.ok(d.reachable[0] === 1, 'the room the flood starts in always counts')
    }
    assert.ok(sealedDungeons > 190, `${sealedDungeons} of 200 dungeons have a sealed room`)
    assert.ok(reached < rooms * 0.5, `${reached} of ${rooms} rooms reached`)
})

test('tiles are rooms, corridors or solid, and nothing else', () => {
    const d = generateDungeon(BASE)
    const counts = [0, 0, 0]
    for (const tile of d.tiles) {
        counts[tile]! += 1
    }
    assert.equal(counts[SOLID]! + counts[ROOM_FLOOR]! + counts[CORRIDOR_FLOOR]!, 48 * 48)
    assert.ok(counts[ROOM_FLOOR]! > 300 && counts[CORRIDOR_FLOOR]! > 15)
})
