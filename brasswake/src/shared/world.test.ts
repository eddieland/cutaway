import assert from 'node:assert/strict'
import test from 'node:test'

import { read, World } from './world.ts'
import { Yard } from './yard.ts'

test('cross with a bell in flight: no ghost, reroll, lost turn or stale write', () => {
    const world = new World('reserve', 45)
    world.join(1, true)
    world.join(2, false)
    assert.equal(world.order(1, 1, 1, 'hunt'), 'Queued')
    for (let i = 0; i < 3; i++) {
        world.tick()
    }
    assert.equal(world.order(1, 1, 5, 'answer'), 'Queued')
    assert.equal(world.order(1, 1, 4, 'cross'), 'Crossing')
    world.tick()
    assert.equal(world.order(1, 1, 5, 'back'), 'Moved')
    assert.equal(world.order(1, 2, 5, 'back'), 'Already ordered')
    world.tick()
    const seen: number[] = []
    world.frames((id, frame) => {
        assert.equal(frame.getUint16(14), 1)
        const me = read(frame, 0)
        seen.push(me.id)
        assert.equal(me.id, id)
        if (id === 1) {
            assert.equal(frame.getUint16(8), 1)
            assert.ok(me.first && me.stomp >= 12)
            assert.equal(me.bells, 1)
        }
    })
    assert.deepEqual(seen, [2, 1])
    assert.equal(world.players.get(1)?.hunt.game.beat, 5)
})

test('full square, nearest rail seats, one surviving winner', () => {
    for (const n of [50, 300, 1000]) {
        const world = new World('reserve', 127)
        for (let i = 1; i <= n; i++) {
            world.join(i, i % 2 === 0)
            world.order(i, 1, 1, 'hunt')
        }
        for (let i = 0; i < 35; i++) {
            world.tick()
        }
        const winner = world.yards[0].winner
        assert.ok(winner)
        assert.equal(world.players.get(winner)?.hunt.game.right.hp, 0)
        world.frames((id, frame) => {
            const count = Math.min(n, id % 2 ? 64 : 16)
            assert.equal(frame.byteLength, 16 + 12 * count)
            assert.equal(frame.getUint16(12), winner)
            const ids = Array.from({ length: count }, (_, i) => read(frame, i).id)
            assert.equal(new Set(ids).size, count)
            assert.equal(ids[0], id)
            assert.equal(ids[1], (id % n) + 1)
        })
    }
})

test('two views on a 400 ms line see the same fight, late refusal, and no false bell', () => {
    const own: DataView[] = []
    const far: DataView[] = []
    const replies: string[] = []
    const yard = new Yard('receipt', [
        {
            show: (frame) => {
                own.push(frame)
            },
            reply: () => {},
        },
        {
            show: (frame) => {
                far.push(frame)
            },
            reply: (_action, _at, result) => {
                replies.push(result)
            },
        },
    ])
    yard.delay = 400
    yard.rough = false
    yard.click(2, 'hunt', 0)
    yard.advance(600)
    assert.ok(own[1] && read(own[1], 1).started)
    assert.equal(far.length, 1)
    yard.advance(2800)
    assert.ok(far[4] && read(far[4], 0).due === 5)
    yard.click(2, 'answer', 5)
    yard.advance(3599)
    assert.deepEqual(replies, ['Queued'])
    yard.advance(3600)
    assert.deepEqual(replies, ['Queued', 'Late'])
    assert.ok(far[5] && own[5])
    assert.deepEqual(read(far[5], 0), read(own[5], 1))
    assert.equal(read(far[5], 0).bells, 2)
})
