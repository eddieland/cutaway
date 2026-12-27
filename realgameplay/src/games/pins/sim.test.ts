import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { FAR, HALF, probe, TALL } from './field.ts'
import { AD, LEVELS } from './levels.ts'
import { advice, bot, CHAR, FOOD, GONE, LAVA, newRun, play, pull, quiet, type Run, STEP, step, STONE } from './sim.ts'

const count = (run: Run, kind: number): number => run.kind.subarray(0, run.n).filter((k) => k === kind).length

test('what the Hand pulls is a way to lose', () => {
  for (const level of [AD, ...LEVELS.slice(1)]) assert.equal(play(newRun(level), level.wrong.map((p) => [p])).phase, 'lost', level.idea)
  assert.equal(play(newRun(AD), [['lava']]).phase, 'lost')
  assert.deepEqual(LEVELS[0]!.wrong, [])
})

test('the same pulls give the same bits, on this machine and on yours', () => {
  // FNV-1a over everything a run holds, after its solution. Change a rule or a level, and these change:
  // the failed line prints the new ones. If they differ on another machine only, a rule is not exact.
  const print = (run: Run): string => {
    let h = 0x811c9dc5
    for (const list of [run.x, run.y, run.kind]) for (const b of new Uint8Array(list.buffer, list.byteOffset, list.byteLength)) h = Math.imul(h ^ b, 0x01000193) >>> 0
    return `${h.toString(16)}/${run.eaten}/${run.steps}`
  }
  assert.deepEqual([AD, ...LEVELS].map((l) => print(play(newRun(l), l.solve))), GOLDEN)
})

test('the rules use only arithmetic that is exact everywhere', () => {
  for (const file of ['./sim.ts', './field.ts']) {
    const used = [...readFileSync(new URL(file, import.meta.url), 'utf8').matchAll(/Math\.(\w+)/g)].map((m) => m[1])
    assert.deepEqual([...new Set(used)].filter((f) => !['sqrt', 'min', 'max', 'floor', 'ceil', 'abs', 'imul', 'sign'].includes(f!)), [], file)
  }
})

test('nothing leaves the cave, and nothing sinks into the rock', () => {
  const spot = { d: 0, nx: 0, ny: 0 }
  for (const level of LEVELS) {
    const run = newRun(level)
    let since = 99
    for (let i = 0; i < 700 && run.phase === 'running'; i++) {
      const p = bot(run, since)
      if (p) {
        pull(run, p)
        since = 0
      }
      since += STEP
      step(run)
      if (i % 20) continue
      for (let b = 0; b < run.n; b++) {
        if (run.kind[b] === GONE) continue
        assert.ok(Math.abs(run.x[b]!) < HALF && run.y[b]! > 0 && run.y[b]! < TALL, `${level.idea}: a body got out`)
        assert.ok(probe(run.field, run.x[b]!, run.y[b]!, spot).d > -0.05, `${level.idea}: a body is in the rock`)
      }
    }
  }
  assert.ok(FAR > 0.5)
})

test('lava burns dinner and Milo, water makes stone of it, and burnt dinner is no bridge', () => {
  const burnt = play(newRun(LEVELS[1]!), [['lava']])
  assert.equal(burnt.phase, 'lost')
  assert.ok(burnt.scalds > 0)
  const stone = play(newRun(LEVELS[4]!), [['water']], 4)
  assert.ok(count(stone, STONE) > 5)
  const bare = play(newRun(LEVELS[4]!), [['dinner']], 12)
  assert.equal(bare.phase, 'lost')
  assert.ok(count(bare, CHAR) + count(bare, FOOD) + bare.eaten <= bare.dinner && count(bare, FOOD) + bare.eaten < bare.need)
})

test('a thief wakes when something falls on him, eats dinner, and lava is the end of him', () => {
  const robbed = play(newRun(LEVELS[6]!), [['dinner']])
  assert.equal(robbed.phase, 'lost')
  assert.ok(robbed.nappers[0]!.ate > 0)
  assert.equal(play(newRun(LEVELS[9]!), [['lava']], 3).nappers[0]!.state, 'gone')
})

test('a pin comes out once, and only while there is a game', () => {
  const run = newRun(LEVELS[1]!)
  assert.equal(pull(run, 'nothing'), false)
  assert.equal(pull(run, 'dinner'), true)
  assert.equal(pull(run, 'dinner'), false)
  const seen = new Set<string>()
  for (let i = 0; i < 400 && run.phase === 'running'; i++) for (const e of step(run)) seen.add(e.t)
  for (const t of ['pull', 'out', 'bite', 'enough', 'won']) assert.ok(seen.has(t), t)
  assert.equal(pull(run, 'lava'), false)
})

test('the hint knows the next pin, until a wrong one is pulled', () => {
  const run = newRun(LEVELS[3]!)
  assert.ok(quiet(run) || run.still === 0)
  assert.equal(advice(run)![0], 'top')
  pull(run, 'top')
  assert.equal(advice(run)![0], 'low')
  const wrong = newRun(LEVELS[3]!)
  pull(wrong, 'lava')
  assert.equal(advice(wrong), null)
  assert.equal(count(wrong, LAVA) > 0, true)
})

const GOLDEN = [
  '2078cc66/20/178', '452a9fef/20/367', '5996d140/15/158', '9a5e70a8/15/98',
  'c1062b75/16/264', '3f1bfd1/10/405', '2edee7b0/10/602', '19f7a7c7/18/183',
  'dc9e432f/11/256', '711392ac/18/343', '4658bdf7/11/395', '5a41d46e/11/555',
  'ee0583b3/9/480', 'c94a030b/13/539', '7ef9ca6f/9/502', '1f80c298/9/688',
]
