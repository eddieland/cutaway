// The level flow every game shares: ready (the level is up, waiting for the first touch), running,
// then won or lost with the shell's end card, and on to the next level or the same one again.
// It keeps the header's readouts, the saves (`progress.ts`) and `data-phase` / `data-level` on
// the stage (what the screenshots look at) in step, so a game only says `begin`, `win` and `lose`.

import type { GameContext } from '../shell/types.ts'
import { progress } from './progress.ts'

export type Phase = 'ready' | 'running' | 'won' | 'lost'

export interface FlowOptions {
  /** Build this level and show it, waiting for the first touch. The level sets how hard it is;
   *  the seed is what its random choices come from (the level's number, unless it is a special run).
   *  The first call comes before `levelFlow` returns, so read the flow from the third argument. */
  load(level: number, seed: number, flow: Flow): void
  /** For screenshots and critics: let the game's own bot play in the real view, or stop it. */
  autoplay?(on: boolean): void
}

export interface Win {
  score: number
  stars?: 1 | 2 | 3
  /** Instead of "You beat the ad!". */
  title?: string
  /** One line under the score. */
  note?: string
  /** Milliseconds before the card, so the last hit can land. */
  delay?: number
}

export interface Loss {
  /** Instead of "Just like the ad!". */
  title?: string
  /** One line: what to try next time. */
  note?: string
  /** Shown on the card, and saved if it is a new best. */
  score?: number
  delay?: number
}

export interface Flow {
  readonly level: number
  readonly seed: number
  readonly best: number
  readonly phase: Phase
  /** Tries at this level since it came up, counting this one. */
  readonly attempt: number
  /** The first touch: ready becomes running. False if the level was not waiting. */
  begin(): boolean
  /** Save a win the moment it happens, for a game that acts out an ending before its card: the level
   *  and the best are safe even if the page closes. `win` still shows the card, and saves nothing twice. */
  bank(score: number): void
  win(result: Win): void
  lose(result?: Loss): void
  /** The same level from the top (the header's restart). */
  restart(): void
}

const fmt = (n: number): string => n.toLocaleString('en-US')

export function levelFlow(ctx: GameContext, options: FlowOptions): Flow {
  const saved = progress(ctx.store)
  let level = saved.level
  let phase: Phase = 'ready'
  let attempt = 1
  /** The win already saved, and what the card says of it. */
  let banked: { score: number; before: number; fresh: boolean } | null = null

  function load(): void {
    phase = 'ready'
    banked = null
    ctx.end.hide()
    ctx.header.level(level)
    ctx.header.score(0)
    ctx.stage.dataset.phase = phase
    ctx.stage.dataset.level = String(level)
    options.load(level, level, flow)
  }

  function set(next: Phase): void {
    phase = next
    ctx.stage.dataset.phase = next
  }

  // scripts/shots.ts asks for the bot with an event on the stage: no globals, gone with the run.
  ctx.stage.addEventListener('autoplay', (e) => options.autoplay?.((e as CustomEvent<boolean>).detail !== false), { signal: ctx.signal })
  ctx.signal.addEventListener(
    'abort',
    () => {
      delete ctx.stage.dataset.phase
      delete ctx.stage.dataset.level
    },
    { once: true },
  )

  const flow: Flow = {
    get level() {
      return level
    },
    get seed() {
      return level
    },
    get best() {
      return saved.best
    },
    get phase() {
      return phase
    },
    get attempt() {
      return attempt
    },
    begin() {
      if (phase !== 'ready') return false
      set('running')
      return true
    },
    bank(points) {
      if (phase !== 'running' || banked) return
      const before = saved.best
      const score = Math.floor(points)
      banked = { score, before, fresh: saved.won(score) }
    },
    win(r) {
      if (phase !== 'running') return
      flow.bank(r.score)
      set('won')
      const { score, before, fresh } = banked!
      ctx.header.score(score)
      ctx.end.show({
        won: true,
        title: r.title ?? 'You beat the ad!',
        score,
        best: fresh ? 'New best!' : before > 0 ? `Best ${fmt(before)}` : undefined,
        stars: r.stars,
        note: r.note,
        action: 'Next level',
        delay: r.delay,
        onAction: () => {
          level = saved.level
          attempt = 1
          load()
        },
      })
    },
    lose(r = {}) {
      if (phase !== 'running') return
      set('lost')
      const score = r.score === undefined ? undefined : Math.floor(r.score)
      const fresh = score !== undefined && saved.scored(score)
      ctx.end.show({
        won: false,
        title: r.title ?? 'Just like the ad!',
        score,
        best: fresh ? 'New best!' : saved.best > 0 ? `Best ${fmt(saved.best)}` : undefined,
        note: r.note,
        action: 'Try again',
        delay: r.delay,
        onAction: () => {
          attempt += 1
          load()
        },
      })
    },
    restart() {
      // After a win the next level is already saved: restart goes on to it rather than back.
      if (phase === 'won' || banked) {
        level = saved.level
        attempt = 1
      } else if (phase !== 'ready') attempt += 1
      load()
    },
  }

  load()
  return flow
}
