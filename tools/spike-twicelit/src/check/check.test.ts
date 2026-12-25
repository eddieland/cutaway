import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

import { Game } from '../play/game.ts'
import { Power, createBody, stepBody } from '../play/motion.ts'
import { ALL_ROOMS, buildRoom, cellsWith, gridOf, roomOf } from '../play/room.ts'
import type { Room } from '../play/room.ts'
import type { RoomData } from '../play/rooms.ts'
import { RUN } from '../play/run.ts'
import { unpack } from '../play/tape.ts'
import { explore } from './explore.ts'
import { standingIn } from './pool.ts'
import { stamp } from './prove.ts'

test('the game the bot played still reaches the end, with every bead', () => {
    const game = new Game()
    for (const keys of unpack(RUN)) {
        game.step(keys)
    }
    assert.equal(game.mode, 'end')
    assert.equal(game.seen.size, ALL_ROOMS.length)
    assert.equal(game.beads.size, 5)
})

test('the kept proof is about these rooms and these moves, and it holds', async () => {
    const proof: unknown = JSON.parse(await readFile(new URL('proof.json', import.meta.url), 'utf8'))
    assert.partialDeepStrictEqual(proof, {
        // When this fails: `node src/check/prove.ts --write`, a few minutes.
        of: await stamp(),
        allRooms: true,
        allBeads: true,
        allSconces: true,
        endWith: ['back + weight + burst'],
        traps: [],
        noWayHome: [],
    })
})

test('the keys the search finds do the same in the game’s own motion', () => {
    // Up the well with the leap back: a place half way through a leap once counted as ground here.
    const room = roomOf('c1')
    const start = createBody(23.1 * 16, 28 * 16)
    start.ground = true
    const body = structuredClone(start)
    const quest = { room, powers: Power.back, coarse: 5, exact: true, open: () => false, starts: [start] }
    const found = explore({ ...quest, goal: 'exit:right:c4' })
    assert.ok(found.stop >= 0)
    const keys = found.keysTo(found.stop)
    const grid = gridOf(
        room,
        cellsWith(room, () => false),
    )
    let at = 0
    for (const place of found.wayTo(found.stop)) {
        for (; at < found.frames(place); at++) {
            stepBody(body, keys[at] ?? 0, grid, Power.back)
        }
        const { x, y } = found.place(place)
        assert.deepEqual([body.x, body.y], [x, y], `after ${at} frames`)
    }
})

test('the search for traps finds one where there is one', () => {
    // The first room, with a pit that is too deep to jump out of.
    const deep: RoomData = {
        id: 'pit',
        name: 'pit',
        area: 'sill',
        on: [0, 0, 1, 1],
        solid: [[0, 6, 28, 10]],
        holes: [
            [0, 2, 2, 4],
            [6, 6, 3, 8],
        ],
    }
    const pit: Room = { ...buildRoom(deep), exits: [{ to: 's1', side: 'left', at: [0, 2, 2, 4] }] }
    const start = createBody(5 * 16, 6 * 16)
    start.ground = true
    const quest = { room: pit, powers: 0, coarse: 8, open: () => false, starts: [start] }
    const { standing } = standingIn(quest, true)
    assert.ok(standing.some(([col, row]) => col === 7 && row === 14))
    // And only there: from above, the door is near.
    assert.ok(standing.every(([, row]) => row === 14))
})
