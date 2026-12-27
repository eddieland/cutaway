import assert from 'node:assert/strict'
import { test } from 'node:test'

import { arrive, casual, choose, type Hands, late, mercy, parked, PLAIN, reader, TAUGHT, taught, tricky, worst } from './players.ts'
import { ROADS } from './roads.ts'
import { BACK, EYE, EYES, HALF, hang, scale, TALL } from './signs.ts'
import { bot, GATE, good, lay, lesson, newAd, newRun, radius, type Run, share, SIDE, start, STEP, step, through } from './sim.ts'

function play(run: Run, hands: Hands): Run {
  start(run)
  for (let i = 0, to = 0; i < 60 * 90 && run.phase !== 'won' && run.phase !== 'lost'; i++) {
    if (i % 10 === 0) to = hands(run)
    step(run, STEP, to)
  }
  return run
}
/** The levels as they ship. If a change to the rules breaks what is said of them here, run make.ts. */
const shipped = ROADS.map((_, i) => newRun(i + 1))
const wins = (run: Run, hands: Hands): boolean => play(structuredClone(run), hands).phase === 'won'

test('a crowd takes the sum of the gates it stands in', () => {
  assert.ok(Math.abs(share(0, 2, -9, 0) - 0.5) < 1e-9)
  const pair = [{ id: 0, op: '×' as const, value: 3, x: -SIDE, home: 0, fed: 0, red: false }, { id: 1, op: '+' as const, value: -20, x: SIDE, home: 0, fed: 0, red: false }]
  assert.equal(through(pair, 10, -SIDE), 30)
  assert.equal(through(pair, 10, SIDE), 0)
  const both = through(pair, 60, 0)
  assert.ok(both > 40 && both < 120, `in the middle: ${both}`)
  assert.ok(radius(100) > radius(10) && radius(9999) < 2.5 && GATE > 1)
})

test('snowballs turn a bad gate into a good one', () => {
  const run = newAd()
  run.rows[0]!.gates[1]!.value = -4
  start(run)
  const events = []
  while (!run.rows[0]!.done) events.push(...step(run, STEP, SIDE))
  assert.ok(events.some((e) => e.t === 'fed' && e.turned))
  assert.ok(good(run.rows[0]!.gates[1]!) && run.n > 14)
})

test('the ad wins a gate over, then steers into the other one, and it hurts', () => {
  const run = newAd()
  start(run)
  while (!run.rows[0]!.done) step(run, STEP, lesson(run.time))
  assert.ok(run.rows[0]!.gates[0]!.value > 15, `the first gate says ${run.rows[0]!.gates[0]!.value}`)
  assert.ok(run.n >= 1 && run.n <= 4, `left ${run.n}`)
})

test('a level is the same every time, and playing it leaves the next try alone', () => {
  const a = play(newRun(7), bot), b = play(newRun(7), bot)
  assert.deepEqual(a, b)
  assert.notDeepEqual(newRun(7).rows, a.rows)
  assert.notDeepEqual(lay(7, 1).rows, lay(7, 2).rows)
  // Past the last one there is always another, with its own number on it.
  const far = newRun(ROADS.length + 1)
  assert.equal(far.level, ROADS.length + 1)
  assert.equal(far.foes, ROADS[ROADS.length - 20]![1])
})

test('a road can be chosen again', () => {
  const [road, foes] = choose(1, 12)
  assert.ok(road < 12 && foes > 5)
})

test('parking on any side of the road loses, and so does the worse gate', () => {
  for (const run of shipped) for (const hands of [...parked, worst]) assert.ok(!wins(run, hands), `level ${run.level} wins itself`)
})

test('going by the signs clears the first levels and no more, the red rule not every level, and a good player always has room', () => {
  for (const run of shipped) {
    assert.equal(wins(run, reader), run.level <= PLAIN, `reading the signs on level ${run.level}`)
    if (run.level <= TAUGHT) assert.ok(wins(run, late(taught)), `half a second late, the rule loses level ${run.level}`)
    if (tricky(run.level)) assert.ok(!wins(run, taught), `the rule is enough for level ${run.level}`)
    assert.ok(arrive(run, bot) >= run.foes * 1.25 && wins(run, bot), `level ${run.level}: ${arrive(run, bot)} against ${run.foes}`)
  }
})

test('the next two rows can be read over whatever is in front of them', () => {
  const top = (y: number, away: number) => (y - EYE) / (away + BACK)
  // Up to the last metre and a half, a quarter of a second, when the front row is as good as gone.
  for (let near = 1.5; near <= 9.6; near += 0.1) for (const behind of [true, false]) {
    const sign = hang(near, true, behind), next = top(hang(near + 9.6, false, false) - HALF, near + 9.6)
    assert.ok(next > top(Math.max(EYES, sign + HALF * scale(near)), near), `${near.toFixed(1)} m ahead hides the row behind it`)
  }
  assert.ok(hang(5, true, false) + HALF < TALL, 'a number hangs in its gate')
})

test('a red gate is worth feeding in a fair share of rows, if you are early', () => {
  let pairs = 0, red = 0, blue = 0, late = 0, close = 0
  for (const run of shipped) {
    const c = structuredClone(run)
    start(c)
    for (const row of c.rows) {
      const from = structuredClone(c), i = c.rows.indexOf(row)
      const stand = (hands: (r: Run) => number) => {
        const r = structuredClone(from)
        while (!r.rows[i]!.done && r.phase === 'running') step(r, STEP, hands(r))
        return r.n
      }
      if (row.move === 'still' && row.gates.length === 2) {
        const bad = row.gates.find((g) => g.red), ends = row.gates.map((g) => stand(() => g.x))
        if (bad) {
          pairs++
          const a = stand(() => bad.x), b = stand(() => -bad.x)
          if (a > b * 1.1) {
            red++
            // The last half second only: too few snowballs to turn it.
            if (stand((r) => (row.z - r.z > 3.4 ? -bad.x : bad.x)) < b) late++
          } else if (b > a * 1.1) blue++
        } else if (Math.min(...ends) > Math.max(...ends) * 0.7) close++
      }
      for (let k = 0, to = 0; !row.done && c.phase === 'running'; k++) {
        if (k % 10 === 0) to = bot(c)
        step(c, STEP, to)
      }
    }
  }
  console.log(`${pairs} red and blue pairs: red better in ${red}, blue in ${blue}; coming late to a good red one is worse than the safe one in ${late}; ${close} close blue pairs`)
  assert.ok(red > pairs * 0.25 && blue > pairs * 0.25)
  assert.ok(late > red * 0.5)
})

test('nobody loses a level for taking half a second over every row', () => {
  for (const run of shipped) assert.ok(wins(run, late(bot)), `level ${run.level}: ${arrive(run, late(bot))} against ${run.foes}`)
})

test('levels do not all open the same way', () => {
  const first = shipped.slice(3).map(({ n, rows: [row] }) => `${n} ${row!.hazard?.kind ?? row!.gates.map((g) => (g.op === '×' ? '×' : g.red ? 'red' : '+')).sort().join()}`)
  assert.ok(new Set(first).size > 12, [...new Set(first)].join('; '))
  assert.ok(new Set(first.map((s) => s.split(' ')[1])).size >= 4)
})

test('levels get harder without jumping about', () => {
  // Not the players the Duke was measured with.
  const rate = shipped.map((run) => Array.from({ length: 200 }, (_, i) => arrive(run, casual(9000 + i)) > run.foes).filter(Boolean).length / 200)
  console.log(rate.map((r, i) => `${i + 1}: ${Math.round(r * 100)}%`).join('  '))
  for (const [i, r] of rate.entries()) assert.ok(Math.abs(r - mercy(i + 1)) < 0.15, `level ${i + 1}: ${r}, meant to be ${mercy(i + 1).toFixed(2)}`)
  // Nor a wall between two levels that are not.
  for (let i = 1; i < rate.length - 1; i++) assert.ok(rate[i]! > (rate[i - 1]! + rate[i + 1]!) / 2 - 0.15, `level ${i + 1} is much harder than the ones beside it`)
  const mean = (from: number, to: number) => rate.slice(from, to).reduce((x, y) => x + y, 0) / (to - from)
  // By the last twenty it is as hard as it gets.
  assert.ok(Math.abs(mean(50, 60) - mean(40, 50)) < 0.05, `levels 51 to 60: ${mean(50, 60)} after ${mean(40, 50)}`)
  for (let i = 0; i < 40; i += 10) assert.ok(mean(i, i + 10) > mean(i + 10, i + 20), `levels ${i + 11} to ${i + 20} are no harder than the ten before`)
})
