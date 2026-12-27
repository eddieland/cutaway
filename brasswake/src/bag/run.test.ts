import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Run } from './run.ts'

test('A full satchel still takes the other six shafts, ten drops and one ladder', () => {
    const run = new Run()
    run.pack('axe')
    run.pack('flask')
    run.pack('shafts')
    run.pack('pole')
    for (let i = 0; i < 8; i++) {
        run.pack('roll')
    }
    run.pack('bow')
    run.pack('coins')
    assert.equal(run.free, 0)
    run.pack('wedge')
    assert.equal(run.chest.wedge, 1)
    run.pack('shafts')
    assert.equal(run.shots, 12)
    assert.equal(run.count('shafts'), 1)
    run.travel('stem')
    assert.equal(run.ready, false)
    run.release('shoulder')
    run.gather('sap')
    assert.equal(run.count('sap'), 1)
    assert.ok(run.put('pole'))
    run.ground.pop()
    run.travel('jig')
    run.gather('ladder')
    assert.deepEqual(run.ground, ['pole'])
    assert.equal(run.shoulder, 'ladder')
    assert.equal(run.put('pole'), false)
    assert.equal(run.free, 0)
})
test('Swap away even the wedge that pried the second scale loose, leave the packet here', () => {
    const run = new Run()
    run.pack('wedge')
    run.pack('shafts')
    run.travel('cart')
    run.gather('wood', 0)
    assert.equal(run.wood + run.count('wood'), 12)
    assert.equal(run.free, 0)
    run.gather('scale')
    assert.ok(run.trading)
    run.exchange(1)
    run.exchange(0)
    assert.equal(run.count('scale'), 2)
    assert.deepEqual(run.ground, ['shafts', 'wedge'])
    assert.equal(run.scale, false)
    run.travel('jig')
    assert.equal(run.shots, 0)
    assert.deepEqual(run.ground, [])
})
function approach() {
    const run = new Run()
    run.pack('bow')
    run.pack('shafts')
    run.travel('jig')
    run.gather('ladder')
    run.travel('rook')
    run.start()
    return run
}
test('The hard six-shot trip loses the ladder, two well-timed Answers save it and two shafts', () => {
    for (const answer of [false, true]) {
        const run = approach()
        for (let b = 1; b <= 30 && run.stage === 'fight'; b++) {
            if (answer && (b === 3 || b === 8)) {
                run.order = 'answer'
            }
            run.beat()
        }
        assert.equal(run.stage, 'clear')
        assert.equal(run.used, answer ? 4 : 6)
        assert.equal(run.shots, answer ? 2 : 0)
        assert.equal(run.count('shafts'), Number(answer))
        assert.equal(run.count('ladder'), Number(answer))
        assert.equal(run.fled, !answer)
        assert.equal(run.game?.left.practice.Defense, 0)
    }
})
test('Two bites ready, even with spare bread. A fall costs cargo but leaves glass and gear.', () => {
    const run = new Run()
    run.pack('axe')
    run.pack('bow')
    run.pack('shafts')
    run.pack('flask')
    for (let i = 0; i < 3; i++) {
        run.pack('roll')
    }
    run.travel('stem')
    run.gather('sap')
    run.travel('cart')
    run.gather('scale')
    run.travel('jig')
    run.gather('ladder')
    run.start()
    const a = run.game?.left
    assert.ok(a)
    assert.equal(a.food, 2)
    a.hp = 10
    run.order = 'eat'
    run.beat()
    assert.equal(run.count('roll'), 2)
    assert.equal(a.food, 1)
    run.beat()
    a.hp = 1
    run.beat()
    assert.equal(run.stage, 'home')
    assert.ok(run.fell)
    assert.equal(run.goals, 0)
    assert.equal(run.shots, 5)
    assert.equal(run.hand, 'bow')
    assert.equal(run.count('axe'), 1)
    assert.equal(run.count('flask'), 1)
})
