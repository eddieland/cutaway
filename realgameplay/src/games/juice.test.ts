import assert from 'node:assert/strict'
import { test } from 'node:test'

import { clamp, damp, ease, floaters, lerp, loop, particles, shake, spring } from './juice.ts'
import { rng } from './rng.ts'

test('every easing starts at 0 and ends at 1', () => {
  for (const [name, f] of Object.entries(ease)) {
    assert.ok(Math.abs(f(0)) < 1e-9, `${name}(0) = ${f(0)}`)
    assert.ok(Math.abs(f(1) - 1) < 1e-9, `${name}(1) = ${f(1)}`)
    for (let t = 0; t <= 1; t += 0.05) assert.ok(Number.isFinite(f(t)), `${name}(${t})`)
  }
  assert.ok(ease.outBack(0.6) > 1, 'outBack overshoots')
})

test('lerp, clamp and damp', () => {
  assert.equal(lerp(10, 20, 0.25), 12.5)
  assert.equal(clamp(5, 0, 3), 3)
  assert.equal(clamp(-1, 0, 3), 0)
  // The same half second, in one step or in thirty: the same place.
  let a = 0
  for (let i = 0; i < 30; i++) a = damp(a, 100, 8, 1 / 60)
  assert.ok(Math.abs(a - damp(0, 100, 8, 0.5)) < 1e-6)
})

test('a spring settles on its target, even on a slow frame', () => {
  const s = spring(0)
  s.target = 1
  s.kick(5)
  for (let i = 0; i < 40; i++) s.update(0.1)
  assert.ok(Math.abs(s.value - 1) < 1e-3, `at ${s.value}`)
  assert.ok(Math.abs(s.velocity) < 1e-2)
})

test('shake moves after a hit and dies away to nothing', () => {
  const s = shake()
  s.update(1 / 60)
  assert.equal(s.x, 0)
  s.add(0.8)
  let moved = 0
  for (let i = 0; i < 10; i++) {
    s.update(1 / 60)
    moved = Math.max(moved, Math.abs(s.x) + Math.abs(s.y))
  }
  assert.ok(moved > 1, `moved ${moved}`)
  for (let i = 0; i < 120; i++) s.update(1 / 60)
  assert.equal(Math.abs(s.x) + Math.abs(s.y) + Math.abs(s.angle), 0)
})

test('particles live, fall and die; the pool never grows past its cap', () => {
  const p = particles(50, rng(1))
  p.burst(100, 100, { count: 20, life: 0.5 })
  assert.equal(p.count, 20)
  p.update(0.1)
  assert.equal(p.count, 20)
  for (let i = 0; i < 10; i++) p.update(0.1)
  assert.equal(p.count, 0)
  p.burst(0, 0, { count: 500 })
  assert.equal(p.count, 50)
  p.clear()
  assert.equal(p.count, 0)
})

test('floaters go away on their own', () => {
  const f = floaters()
  f.add('+12', 10, 10, { life: 0.5 })
  f.update(0.4)
  assert.equal(f.count, 1)
  f.update(0.2)
  assert.equal(f.count, 0)
})

test('a loop stopped from its own update runs nothing more: no update, no draw', (t) => {
  let next: ((now: number) => void) | null = null
  const g = globalThis as Record<string, unknown>
  g.requestAnimationFrame = (f: (now: number) => void) => ((next = f), 1)
  g.cancelAnimationFrame = () => (next = null)
  t.after(() => {
    delete g.requestAnimationFrame
    delete g.cancelAnimationFrame
  })
  for (const how of ['stop', 'abort'] as const) {
    const run = new AbortController()
    let updates = 0
    let draws = 0
    const l = loop(
      1 / 60,
      () => {
        updates++
        if (how === 'stop') l.stop()
        else run.abort()
      },
      () => draws++,
      run.signal,
    )
    l.start()
    next!(1000)
    assert.equal(draws, 1, 'the first frame only draws')
    next!(1100) // a slow frame: six steps are due
    assert.equal(updates, 1, how)
    assert.equal(draws, 1, how)
    assert.equal(l.running, false)
  }
})
