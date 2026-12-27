// Pin Panic in the stage: the level flow, the taps, the sound, and the rules run at a fixed step inside
// the kit's story time (slow motion slows the rules too). Before the first touch the Hand plays an ad of
// the level, very badly. The picture is view.ts.

import { type Kit, loadKit } from '../../kit/index.ts'
import type { MountGame } from '../../shell/types.ts'
import { levelFlow } from '../flow.ts'
import { buzz } from '../juice.ts'
import { synth } from '../sfx.ts'
import { AD, levelAt, LEVELS } from './levels.ts'
import { advice, bot, cave, newRun, type Pin, type PinEvent, pull, quiet, type Run, STEP, step, type Why } from './sim.ts'
import { makeView } from './view.ts'

let kit: Kit
export const ready = async (): Promise<void> => {
  kit = await loadKit({ cast: ['milo', 'grumbo'], crowd: true, kitchen: true })
}

/** For a screenshot: play this many seconds, or up to a beat of the story, looking at the cost every so many. */
export interface Take { seconds: number; until?: string; every?: number }

/** How near to a pin a tap is on it, in metres. */
const NEAR = 0.75
/** Tries at a level before Milo says which pin; two more, and he does not wait to be asked. */
const PATIENCE = 4
const TIPS: Record<Why, string> = {
  lava: 'Lava falls too. Look at what is under a pin before you pull it.',
  napper: 'Nappers sleep until something wakes them. See to him before dinner comes past.',
  burnt: 'Lava burns dinner. Get rid of it first, or turn it to stone with water.',
  eaten: 'Nappers eat what lands on them. Send dinner another way, or something hot his way first.',
  stuck: 'Dinner cannot get to him any more. Try another pin first.',
}

const mount: MountGame = (ctx) => {
  const { stage: el, signal } = ctx
  const stage = kit.stage(ctx, { world: null })
  const sfx = synth(ctx.sound, signal)
  let run!: Run, ad: Run | null = null
  /** The Hand: which of its pins it is on, and for how long. */
  let turn = 0, reach = 0, done = 0
  let acc = 0, since = 0, sincePull = 99, asked = 0
  let playing = false, paused = false
  /** The ending being acted out; the card comes after it, or at once if the player has seen enough. */
  let ending: (() => void) | null = null

  const over = (): void => {
    const f = ending
    ending = null
    f?.()
  }
  const view = makeView(kit, stage, el, over)

  const newAd = (n: number): Run => newRun(n === 1 ? AD : levelAt(n))
  const flow = levelFlow(ctx, {
    load(n, _seed, f) {
      const level = levelAt(n)
      cave(level)
      run = newRun(level)
      ad = f.attempt > 1 ? null : newAd(n)
      acc = since = turn = reach = done = asked = 0
      sincePull = 99
      ending = null
      view.reset(ad, run, n)
    },
    autoplay(on) {
      playing = on
      if (on) begin()
    },
  })

  function begin(): void {
    if (!flow.begin()) return
    const fresh = ad !== null
    ad = null
    acc = 0
    view.begin(run)
    ctx.header.score(0)
    if (fresh) {
      sfx.play('pop')
      sfx.play('whoosh')
    }
  }

  /** Try this pin. */
  function take(pin: Pin): void {
    if (pull(run, pin.id)) {
      sincePull = asked = 0
      sfx.play('slide')
      buzz(25)
    }
  }
  /** The pin under a finger, if there is one. */
  function pinAt(e: PointerEvent): Pin | null {
    const box = el.getBoundingClientRect(), [x, y] = view.aim((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height)
    let best: Pin | null = null, near = NEAR
    for (const p of run.pins) {
      if (p.state !== 'in') continue
      const dx = p.tip[0] - p.ring[0], dy = p.tip[1] - p.ring[1], t = Math.max(0, Math.min(1, ((x - p.ring[0]) * dx + (y - p.ring[1]) * dy) / (dx * dx + dy * dy)))
      const d = Math.hypot(x - p.ring[0] - dx * t, y - p.ring[1] - dy * t)
      if (d < near) {
        near = d
        best = p
      }
    }
    return best
  }

  function handle(events: PinEvent[]): void {
    view.events(run, events)
    for (const e of events) switch (e.t) {
      case 'out':
        sfx.play('clink')
        break
      case 'bite':
        sfx.play('nom')
        sfx.note(run.eaten - 1)
        ctx.header.score(view.points)
        buzz(8)
        break
      case 'hiss':
        sfx.play('hiss')
        break
      case 'char':
        sfx.play('sizzle')
        break
      case 'ouch':
        sfx.play('wrong')
        buzz(40)
        break
      case 'wake':
        sfx.play('up')
        break
      case 'steal':
        sfx.play('nom')
        break
      case 'pop':
        sfx.play('splash')
        sfx.play('boom')
        break
      case 'won': {
        sfx.play('win')
        const { stars } = e, score = view.points
        flow.bank(score)
        ending = () => flow.win({ score, stars, note: flow.level === LEVELS.length ? 'That was the whole menu. Now try it the other way round.' : stars === 3 ? 'Calories, all of them. He licked the floor.' : 'Calories. He says there was more.', delay: 0 })
        break
      }
      case 'lost': {
        sfx.play('fail')
        buzz(60)
        const note = TIPS[e.why], title = run.eaten >= run.need * 0.7 ? 'Almost beat the ad!' : 'Just like the ad!'
        ending = () => flow.lose({ title, note, delay: 0 })
        break
      }
    }
  }

  /** Whether the pins of this level cannot be seen yet. */
  const blind = (): boolean => ad !== null && (el.dataset.beat === 'hook' || ad.level !== run.level)

  // Input: tap a pin, its ring or anywhere along it; or its number, from the top down.
  const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void) => el.addEventListener(type, fn, { signal })
  on('pointerdown', (e) => {
    if ((e.target as Element).closest('button') || !e.isPrimary) return
    sfx.unlock()
    if (ending) {
      if (since > 0.6) over()
      return
    }
    // Nothing to pull yet: he is in close-up, or the first level's ad is on a board of its own.
    const elsewhere = blind()
    begin()
    if (flow.phase !== 'running' || elsewhere) return
    const pin = pinAt(e)
    if (pin) take(pin)
  })
  document.addEventListener('keydown', (e) => {
    if (paused || e.repeat || e.metaKey || e.ctrlKey || e.altKey || !/^[1-9]$/.test(e.key)) return
    sfx.unlock()
    if (ending) return
    const elsewhere = blind()
    begin()
    if (flow.phase !== 'running' || elsewhere) return
    const pin = [...run.pins].sort((a, b) => b.ring[1] - a.ring[1])[Number(e.key) - 1]
    if (pin) take(pin)
  }, { signal })

  /** The ad, take after take, until someone cannot watch it any more. */
  function advertise(dt: number): Run {
    let run = ad!
    if (el.dataset.beat !== 'demo') return run
    acc += dt
    while (acc >= STEP) {
      acc -= STEP
      const id = run.level.wrong[turn], pin = run.pins.find((p) => p.id === id)
      if (pin && run.phase === 'running') {
        reach += STEP
        view.reach(pin, (reach - (turn ? 0.7 : 0.5)) / 0.75)
        if (reach > (turn ? 1.7 : 1.5) && pull(run, pin.id)) view.reach(pin, 1)
        // It holds on to it, very pleased, and then wants the next one.
        if (reach > 2.6 && run.level.wrong[turn + 1]) {
          turn++
          reach = 0
        }
      }
      view.events(run, step(run))
      if (run.phase !== 'running') done += STEP
    }
    if (done > 1.9 || reach > 12) {
      turn = reach = done = 0
      view.take((run = ad = newAd(flow.level)))
    }
    return run
  }

  const running = stage.play((dt) => {
    if (ad) {
      view.frame(advertise(dt), acc, dt)
      return
    }
    acc += dt
    while (acc >= STEP) {
      acc -= STEP
      if (flow.phase === 'running') {
        sincePull += STEP
        if (playing) {
          const id = bot(run, sincePull), pin = run.pins.find((p) => p.id === id)
          if (pin && sincePull > 0.6) take(pin)
        }
      }
      const events = step(run)
      if (events.length) handle(events)
    }
    if (!ending) help(dt)
    if (ending) since += dt
    view.frame(run, acc, dt)
  })

  /** Somebody has been at this for a while. */
  function help(dt: number): void {
    if (!quiet(run) || run.phase !== 'running') return
    asked += dt
    const next = advice(run)
    if (next && flow.attempt >= PATIENCE && asked > (flow.attempt >= PATIENCE + 2 ? 0.4 : 3)) view.advise(next[0])
    else if (!next && asked > 4 && flow.phase === 'running') stage.hint('Stuck? Pull the rest, or start over')
  }

  // For screenshots: hold the clock and step it by hand, so a picture is of an exact moment however
  // slowly this machine draws. It is drawn once, when all the takes are done; what it cost is on the
  // stage, or the dearest there was if a take looks every so often: counting needs no pixels, so
  // those are one pixel big. `data-film` names the beats that never came.
  /** Whatever this draws, draw one pixel of it. */
  const tiny = (f: () => void): void => {
    stage.renderer.setScissor(0, 0, 1, 1)
    stage.renderer.setScissorTest(true)
    f()
    stage.renderer.setScissorTest(false)
  }
  on('film' as never, ((e: CustomEvent<Take[]>) => {
    // The first pause leaves a picture, if one of nothing.
    stage.scene.visible = false
    running.pause()
    stage.scene.visible = true
    const most = { triangles: 0, calls: 0 }, missed: string[] = []
    const look = (): void => {
      stage.draw()
      most.triangles = Math.max(most.triangles, stage.cost.triangles)
      most.calls = Math.max(most.calls, stage.cost.calls)
    }
    view.blank(true)
    for (const { seconds, until, every } of e.detail) {
      const frames = Math.round(seconds * 60), gap = Math.round((every ?? 0) * 60)
      for (let i = 0; i < frames && (!until || el.dataset.beat !== until); i++) {
        stage.step(1 / 60)
        if (gap && i % gap === 0) tiny(look)
      }
      if (until && el.dataset.beat !== until) missed.push(until)
    }
    el.dataset.film = missed.join()
    view.blank(false)
    if (!e.detail.length) return
    stage.step(0)
    look()
    el.dataset.cost = JSON.stringify(most)
  }) as never)

  return {
    pause() {
      paused = true
      running.pause()
    },
    resume() {
      paused = false
      running.resume()
    },
    restart() {
      over() // a level already won stays won
      flow.restart()
    },
    destroy() {
      if (ending) {
        over()
        ctx.end.hide()
      }
      running.destroy()
      delete el.dataset.beat
      delete el.dataset.cost
      delete el.dataset.film
    },
  }
}

export default mount
