import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { EndResult, GameContext } from '../shell/types.ts'
import { levelFlow } from './flow.ts'
import { memoryStore } from './progress.test.ts'

/** A context with no browser behind it: a stage that is only a dataset and an event target. */
function fake(saved: Record<string, unknown> = {}) {
  const run = new AbortController()
  const events = new EventTarget()
  const stage = Object.assign(events, { dataset: {} as Record<string, string> }) as unknown as HTMLElement
  const seen = { level: null as number | null, score: null as string | number | null, card: null as EndResult | null, hides: 0 }
  const store = memoryStore(saved)
  const ctx = {
    stage,
    store,
    signal: run.signal,
    header: { level: (n) => void (seen.level = n), score: (v) => void (seen.score = v) },
    end: { show: (r) => void (seen.card = r), hide: () => void (seen.hides++, (seen.card = null)) },
  } as Partial<GameContext> as GameContext
  return { ctx, seen, store, run, stage }
}

test('it loads the saved level at once, ready, with the readouts set', () => {
  const { ctx, seen, stage } = fake({ level: 3 })
  const loads: [number, number][] = []
  const flow = levelFlow(ctx, { load: (level, seed) => loads.push([level, seed]) })
  assert.deepEqual(loads, [[3, 3]])
  assert.equal(flow.phase, 'ready')
  assert.equal(seen.level, 3)
  assert.equal(seen.score, 0)
  assert.equal(stage.dataset.phase, 'ready')
  assert.equal(stage.dataset.level, '3')
})

test('begin works once; win saves, shows the card, and its button loads the next level', () => {
  const { ctx, seen, store, stage } = fake()
  const loads: number[] = []
  const flow = levelFlow(ctx, { load: (level) => loads.push(level) })
  assert.equal(flow.begin(), true)
  assert.equal(flow.begin(), false)
  assert.equal(stage.dataset.phase, 'running')

  flow.win({ score: 250, stars: 2, note: 'Nice.' })
  assert.equal(flow.phase, 'won')
  assert.deepEqual(store.data, { level: 2, best: 250 })
  const card = seen.card!
  assert.equal(card.won, true)
  assert.equal(card.title, 'You beat the ad!')
  assert.equal(card.score, 250)
  assert.equal(card.best, 'New best!')
  assert.equal(card.stars, 2)
  assert.equal(card.action, 'Next level')

  card.onAction()
  assert.deepEqual(loads, [1, 2])
  assert.equal(flow.level, 2)
  assert.equal(flow.phase, 'ready')
  assert.equal(flow.attempt, 1)
})

test('a banked win is saved at once, only once, and restart goes on from it', () => {
  const { ctx, seen, store } = fake({ best: 100 })
  const flow = levelFlow(ctx, { load: () => {} })
  flow.bank(900)
  assert.deepEqual(store.data, { best: 100 }, 'nothing to bank before the run')
  flow.begin()
  flow.bank(250)
  assert.deepEqual(store.data, { level: 2, best: 250 })
  assert.equal(seen.card, null)
  flow.win({ score: 250 })
  assert.deepEqual(store.data, { level: 2, best: 250 })
  assert.equal(seen.card!.title, 'You beat the ad!')
  assert.equal(seen.card!.best, 'New best!')
  seen.card!.onAction()
  assert.equal(flow.level, 2)

  flow.begin()
  flow.bank(10)
  flow.restart()
  assert.equal(flow.level, 3)
  assert.equal(flow.phase, 'ready')
})

test('a lower score keeps the old best and says what it was', () => {
  const { ctx, seen, store } = fake({ best: 1200 })
  const flow = levelFlow(ctx, { load: () => {} })
  flow.begin()
  flow.win({ score: 300 })
  assert.equal(seen.card!.best, 'Best 1,200')
  assert.equal(store.data.best, 1200)
})

test('losing shows Try again, saves nothing, and comes back to the same level as the next attempt', () => {
  const { ctx, seen, store } = fake({ level: 5 })
  const loads: number[] = []
  const flow = levelFlow(ctx, { load: (level) => loads.push(level) })
  flow.begin()
  flow.lose({ note: 'Mind the lava.' })
  assert.equal(flow.phase, 'lost')
  assert.equal(seen.card!.won, false)
  assert.equal(seen.card!.title, 'Just like the ad!')
  assert.equal(seen.card!.action, 'Try again')
  assert.deepEqual(store.data, { level: 5 })
  seen.card!.onAction()
  assert.deepEqual(loads, [5, 5])
  assert.equal(flow.attempt, 2)
})

test('win and lose only count while running: no double ending, no ending before the start', () => {
  const { ctx, seen, store } = fake()
  const flow = levelFlow(ctx, { load: () => {} })
  flow.win({ score: 10 })
  flow.lose()
  assert.equal(seen.card, null)
  flow.begin()
  flow.lose()
  flow.win({ score: 10 })
  assert.equal(seen.card!.won, false)
  assert.deepEqual(store.data, {})
})

test('restart reloads the level; after a win it goes on to the next rather than back', () => {
  const { ctx } = fake()
  const loads: number[] = []
  const flow = levelFlow(ctx, { load: (level) => loads.push(level) })
  flow.begin()
  flow.restart()
  assert.deepEqual(loads, [1, 1])
  assert.equal(flow.phase, 'ready')
  flow.begin()
  flow.win({ score: 1 })
  flow.restart()
  assert.deepEqual(loads, [1, 1, 2])
})

test('the stage can ask for the bot, and the run ending cleans the stage', () => {
  const { ctx, stage, run } = fake()
  const asked: boolean[] = []
  levelFlow(ctx, { load: () => {}, autoplay: (on) => asked.push(on) })
  stage.dispatchEvent(new CustomEvent('autoplay', { detail: true }))
  stage.dispatchEvent(new CustomEvent('autoplay', { detail: false }))
  assert.deepEqual(asked, [true, false])
  run.abort()
  assert.equal(stage.dataset.phase, undefined)
  assert.equal(stage.dataset.level, undefined)
  stage.dispatchEvent(new CustomEvent('autoplay', { detail: true }))
  assert.equal(asked.length, 2, 'nothing listens after the run')
})

test('load can read the flow on its very first call', () => {
  const { ctx } = fake({ level: 2, best: 70 })
  const seen: number[][] = []
  levelFlow(ctx, { load: (_level, _seed, flow) => seen.push([flow.level, flow.best, flow.attempt]) })
  assert.deepEqual(seen, [[2, 70, 1]])
})

test('a lost run with a score saves a new best, and the card and header show whole scores', () => {
  const { ctx, seen, store } = fake({ best: 300 })
  const flow = levelFlow(ctx, { load: () => {} })
  flow.begin()
  flow.lose({ score: 500.7 })
  assert.equal(seen.card!.score, 500)
  assert.equal(seen.card!.best, 'New best!')
  assert.deepEqual(store.data, { best: 500 })
  seen.card!.onAction()
  flow.begin()
  flow.win({ score: 600.9 })
  assert.equal(seen.card!.score, 600)
  assert.equal(seen.score, 600)
  assert.equal(store.data.best, 600)
})

test("the header's restart counts as another try once the level has started", () => {
  const { ctx } = fake()
  const flow = levelFlow(ctx, { load: () => {} })
  flow.restart()
  assert.equal(flow.attempt, 1, 'nothing was tried yet')
  flow.begin()
  flow.restart()
  assert.equal(flow.attempt, 2)
  flow.begin()
  flow.lose()
  flow.restart()
  assert.equal(flow.attempt, 3)
})
