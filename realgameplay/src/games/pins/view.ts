// Pin Panic on the art kit: the Duke's oven, cut open, with Milo at the bottom of it and dinner at the
// top. First the Hand plays, badly; then you do. The rules (sim.ts) say what happened; this acts it out.
// rock.ts is the cave, liquid.ts the lava and the water, props.ts everything loose.

import * as THREE from 'three'

import type { Body, Kit, Shot, Stage, Word } from '../../kit/index.ts'
import { calm, clamp, damp, ease, lerp } from '../juice.ts'
import { type Pt, probe, type Spot } from './field.ts'
import { LEVELS } from './levels.ts'
import { Liquid } from './liquid.ts'
import { Props } from './props.ts'
import { FRONT, lit, PINS, Rock } from './rock.ts'
import { cave, FOOD, type Level, LAVA, NAPPER, type Pin, type PinEvent, type Run, type Why } from './sim.ts'

export type Beat = 'hook' | 'demo' | 'run' | 'win' | 'feast' | 'loss' | 'floor'
export interface View {
  /** A level is up: the ad for it, on `ad`, or straight to it (`null`: it has been tried). */
  reset(ad: Run | null, run: Run, level: number): void
  /** The ad once more. */
  take(ad: Run): void
  begin(run: Run): void
  events(run: Run, list: readonly PinEvent[]): void
  /** `ahead` is how much of a step has passed since the last one. */
  frame(run: Run, ahead: number, dt: number): void
  /** Where on the board this place on the stage is, 0 to 1 across and down. */
  aim(x: number, y: number): Pt
  /** The Hand is on its way to a pin (0 to 1), and then has it. */
  reach(pin: Pin | null, k: number): void
  /** Show the pin to pull next; `null` stops. */
  advise(pin: string | null): void
  blank(on: boolean): void
  /** What he has eaten so far, in calories. */
  readonly points: number
}

/** The whole tower, from the floor to the cook. */
const BOARD: Shot = { at: [0, 6.6, 16.2], to: [0, 5.75, 0], fov: 50 }
const TALLER = 1.3
const SHOUTS: Record<Why, readonly [string, string]> = {
  lava: ['<b class="bad">TOO SPICY!</b>', 'EXTRA <b class="bad">CRISPY.</b>'],
  napper: ['<b class="bad">HE’S UP!</b>', 'RUDE <b class="bad">AWAKENING.</b>'],
  burnt: ['<b class="bad">BURNT!</b>', 'VERY <b class="bad">WELL DONE.</b>'],
  eaten: ['<b class="bad">NOT ENOUGH LEFT!</b>', 'HE ATE <b class="bad">YOUR DINNER.</b>'],
  stuck: ['<b class="bad">OH NO!</b>', 'KITCHEN <b class="bad">CLOSED.</b>'],
}

export function makeView(kit: Kit, st: Stage, el: HTMLElement, over: () => void): View {
  const { fx, rig } = st
  const liquid = new Liquid(), props = new Props(kit, st, liquid.glow)
  const fork = kit.piece('fork')
  const milo = kit.actor(st, 'milo'), duke = kit.actor(st, 'grumbo').wear(kit.piece('toque'), [0, 0.42, 0])
  const mob = kit.crowd(st, 4), hand = kit.hand(st).hide()
  mob.sharp = 40
  st.span = 8.5
  const oven = kit.piece('frame'), wall = kit.piece('wall')
  oven.castShadow = wall.castShadow = false
  oven.material = lit(liquid.glow, 'frame')
  st.scene.add(oven, wall, liquid.object)
  st.add({ object: new THREE.Group(), dispose: () => liquid.dispose() })
  const tally = kit.word(st, '+0', { size: 0.36, max: 6, color: 'gold' })
  const plate = kit.piece('burger')
  plate.scale.setScalar(0.42)

  /** The ad may play on another board than the level: both are built while the hook is on. */
  const boards: { level: Level; rock: Rock }[] = [0, 1].map(() => ({ level: null as unknown as Level, rock: new Rock(liquid.glow) }))
  for (const b of boards) st.scene.add(b.rock.object)
  const board = (level: Level, spare = false): void => {
    let b = boards.find((q) => q.level === level)
    if (!b) {
      b = boards.find((q) => (spare ? !q.rock.object.visible : q.rock.object.visible)) ?? boards[0]!
      b.level = level
      b.rock.build(cave(level), level.pins)
    }
    if (!spare) for (const q of boards) q.rock.object.visible = q === b
  }

  let beat: Beat = 'hook', t = 0, met = false, elsewhere = false
  /** The run on the board, and who sleeps in it. */
  let naps: Body[] = []
  let mood = '', hold = 0, scorn = 0, hush = 0, quiet = 0, points = 0, sway = 0, sizzle = 0, count = 0
  let held = false, target: Pin | null = null, reachK = 0
  let smoke = 0, beside: 1 | -1 = 1
  const v = new THREE.Vector3(), w = new THREE.Vector3()

  const go = (b: Beat): void => {
    beat = b
    el.dataset.beat = b
  }
  const shout = (html: string, seconds: number, tilt = -3): void => {
    st.caption(html, tilt)
    hush = seconds
  }
  const mutter = (text: string, seconds: number): void => {
    st.say(text, milo)
    quiet = seconds
  }
  const slow = (pace: number, seconds: number): void => {
    if (!calm()) st.slow(pace, seconds)
  }
  const at = (run: Run): V3 => [run.level.milo[0], run.level.milo[1], 0]
  /** Down in his room with him. */
  const close = (run: Run, zoom = 1): Shot => {
    const [x, y] = run.level.milo
    return { at: [x + beside * 0.68, y + 1.45, 7.9 / zoom], to: [x + beside * 0.72, y + 1.7, 0], fov: 50, roll: 0.03 }
  }

  /** How high a leap there is room for above him. */
  function headroom(run: Run): number {
    const [x, y] = run.level.milo, rock = cave(run.level), spot: Spot = { d: 0, nx: 0, ny: 0 }
    let top = 1.2
    while (top < 5 && probe(rock, x, y + top, spot).d > 0.45) top += 0.1
    // He is two and a half high with his hair.
    return Math.max(0.22, (top + 0.4 - 2.5) / TALLER)
  }
  /** The side of him with less lava on it: 1 is ours to the right. */
  function roomy(run: Run): 1 | -1 {
    const [mx, my] = run.level.milo
    let left = 0, right = 0
    for (let i = 0; i < run.n; i++) if (run.kind[i] === LAVA && run.y[i]! < my + 2.4) run.x[i]! < mx ? left++ : right++
    return left === right ? (mx > 0.05 ? -1 : 1) : left < right ? -1 : 1
  }
  /** The Duke, down in Milo's room, on this side of him; with somebody's dinner. */
  function visit(run: Run, side: 1 | -1, dinner = true): void {
    const [x, y] = run.level.milo
    duke.hold(null, 'left').hold(null, 'right')
    if (dinner) duke.hold(plate, side > 0 ? 'left' : 'right', [-side * 0.22, 0.32, 0.25])
    duke.object.position.set(x + side * 1.08, y + 0.16, -0.8)
    duke.object.rotation.y = -side * 0.2
    duke.object.scale.setScalar(0.6)
    beside = side
    props.clear()
  }

  /** Everybody to their places for this run. */
  function set(run: Run): void {
    board(run.level)
    props.reset(run)
    mob.clear()
    naps = run.nappers.map((b) => mob.add(b.x, 0, { y: b.y - NAPPER, mood: 'rest', scale: 0.98, yaw: b.x < run.level.milo[0] ? 0.35 : -0.35 }))
    points = hold = scorn = smoke = 0
    mood = ''
    tally.object.visible = false
    const [x, y, z] = at(run)
    for (const a of [milo, duke]) a.object.visible = true
    milo.object.position.set(x, y, z)
    milo.object.rotation.set(0, 0, 0)
    milo.object.scale.setScalar(TALLER)
    milo.hold(fork, 'left')
    milo.play('idle', { fade: 0 }).feel('want')
    duke.object.position.set(1.1, 8.8, -2.95)
    duke.object.rotation.set(0, 0, 0)
    duke.object.scale.setScalar(1)
    milo.singe(false)
    milo.leap = headroom(run)
    duke.hold(null, 'left').hold(null, 'right')
    duke.play('laugh', { fade: 0 }).feel('smug')
  }

  function reset(ad: Run | null, real: Run, level: number): void {
    met = !ad || level > 1
    elsewhere = ad !== null && ad.level !== real.level
    st.script([])
    fx.clear()
    st.slow(1, 0)
    st.badge(null)
    st.hint('')
    st.caption('')
    st.say('')
    st.vignette(0.25)
    t = hush = quiet = 0
    held = false
    target = null
    hand.hide()
    const first = ad ?? real
    set(first)
    if (!ad) {
      go('run')
      rig.cut(BOARD)
      shout(level % 2 ? 'ONE <b>MORE</b> TRY' : 'STILL <b class="bad">HUNGRY!</b>', 1.4)
      return
    }
    if (ad.level !== real.level) {
      for (const b of boards) if (b.level !== ad.level) b.rock.object.visible = false
      board(real.level, true)
    }
    // Milo, very hungry, and who is about to help.
    go('hook')
    held = true
    hand.stand().press(true)
    st.badge(5)
    st.vignette(0.6)
    milo.play('cry', { fade: 0 }).feel('heartbreak')
    // Somebody has dinner already.
    milo.hold(null)
    visit(ad, 1)
    duke.play('laugh', { fade: 0 }).feel('want')
    st.caption(level > LEVELS.length ? 'SAME OVEN. <b class="bad">BACKWARDS!</b>' : level === 1 ? 'SO <b class="bad">HUNGRY!</b>' : ['DINNER <b>TIME?</b>', 'HUNGRY <b class="bad">AGAIN!</b>', '99% <b class="bad">BURN IT!</b>'][level % 3]!, -2)
    mutter(level === 1 ? 'just dinner. please' : 'not him again', 9)
    rig.cut(close(ad, 0.92))
    if (!calm()) rig.move(close(ad, 0.97), 1.4)
    st.script([
      [0.8, () => milo.play('flee').feel('panic')],
      [1.55, () => {
        set(ad)
        st.flash(0.4)
        take(ad)
        rig.move(BOARD, calm() ? 0.01 : 0.9)
      }],
    ])
  }

  function take(ad: Run): void {
    if (beat === 'demo') {
      set(ad)
      st.flash(0.5)
      rig.cut(BOARD)
    }
    go('demo')
    t = 0
    held = false
    target = null
    hand.stand().press(false).object.position.set(0, -6, 2)
    milo.play('idle').feel('want')
    st.vignette(0.35)
    shout('PULL <b>THE PIN!</b>', 1.5)
    st.say('')
    st.badge(5)
    st.hint(elsewhere ? 'Tap to take over' : 'Tap a pin to take over')
  }

  function begin(run: Run): void {
    const ad = beat === 'hook' || beat === 'demo'
    st.script([])
    st.badge(null)
    st.hint('')
    if (ad) {
      fx.clear()
      st.flash(0.5)
      set(run)
      hand.object.getWorldPosition(v)
      hand.press(false).knock(v.x > 0 ? 9 : -9, 7, 4)
      fx.impact([v.x, Math.max(1, v.y), FRONT + 0.8], 0.5)
      rig.shake(0.5)
      rig.move(BOARD, calm() ? 0.01 : 0.35)
      mutter(met ? 'oh good. it’s you' : 'wait. who’s this?', 1.1)
      milo.play('jump').feel('joy')
      hold = 0.7
      duke.play('hit').feel('rage')
      scorn = 0.9
      shout('FEED <b>HIM!</b>', 1.3)
    } else st.caption('')
    held = false
    target = null
    st.vignette(0.25)
    go('run')
    t = 0
  }

  // What happened.

  function events(run: Run, list: readonly PinEvent[]): void {
    const playing = beat === 'run'
    for (const e of list) switch (e.t) {
      case 'pull': {
        const p = run.pins.find((q) => q.id === e.pin)!
        fx.chunks([p.ring[0] - p.ux * 0.4, p.ring[1], FRONT], { count: 7, color: ['#ffd9a0', '#8f6fe0', '#7250c2'], speed: 2.6, size: 0.07 })
        props.glow = null
        rig.shake(0.18)
        if (playing) {
          milo.feel('panic').bump(0.12)
          hold = 0.35
          mood = ''
        }
        break
      }
      case 'out': {
        const p = run.pins.find((q) => q.id === e.pin)!
        props.drop(p)
        break
      }
      case 'bite': {
        count++
        points += CALORIES[props.dish(e.i)]!
        const [x, y] = run.level.milo
        milo.headAt(v)
        fx.chunks([v.x, v.y - 0.12, 0.62], { count: 6, color: CRUMBS[props.dish(e.i)]!, speed: 2.6, size: 0.06 })
        if (mood !== 'eat') milo.play('cheer')
        mood = 'eat'
        milo.feel('joy', count % 2 ? { up: 0.25, dn: 0.7, jaw: 0.6 } : { up: 0, dn: 0.05, jaw: 0, w: 0.35, cheek: 1 }, 0.03).bump(0.16)
        hold = 0.35
        tally.set(`+${points}`, 'gold')
        tally.bounce(0.7)
        tally.object.visible = true
        tally.object.position.set(x > 0.1 ? x - 1.35 : x + 1.35, y + 2.3, 0.9)
        if (scorn <= 0 && count % 4 === 0) {
          duke.play('hit').feel('rage').bump(0.2)
          scorn = 0.8
        }
        break
      }
      case 'hiss':
        props.steam(e.x, e.y, 0.1, 2)
        if (sizzle <= 0) rig.shake(0.05)
        sizzle = 0.1
        break
      case 'char':
        props.steam(e.x, e.y, 0.1, 2, '#6a5876')
        props.spark(e.x, e.y, 0.2, 5)
        break
      case 'ouch':
        milo.play('flee').feel('scream').bump(0.35)
        mood = 'fear'
        hold = 0.6
        smoke = Math.min(1, e.n / 4)
        props.spark(e.x, e.y, 0.5, 8)
        props.steam(e.x, run.level.milo[1] + 2.5, -0.2, 1, '#8b7a96', 0.14)
        rig.shake(0.3)
        if (playing && e.n === 1) mutter('HOT. HOT. HOT', 1.2)
        break
      case 'wake': {
        const b = naps[e.who]
        if (b) b.mood = 'charge'
        fx.star(e.x, e.y + 0.8, FRONT + 0.3, 0.3)
        if (playing) mutter('he’s awake. HE’S AWAKE', 1.4)
        break
      }
      case 'steal':
        fx.chunks([e.x, e.y, 0.5], { count: 4, color: CRUMBS[props.dish(e.i)]!, speed: 2, size: 0.05 })
        if (naps[e.who]) {
          naps[e.who]!.squash = 0.7
          naps[e.who]!.scale = Math.min(1.22, naps[e.who]!.scale + 0.03)
        }
        break
      case 'pop': {
        const b = naps[e.who]
        if (b) b.mood = 'gone'
        if (playing) st.say('')
        fx.burst([e.x, e.y, 0.3], { count: 26, color: ['#ff2f6e', '#ff5f8f', '#ff9ac0'], speed: 5, size: 0.13 })
        fx.impact([e.x, e.y, FRONT + 0.2], 0.6, ['#ff2f6e', '#5a36c8', '#ffc83d'])
        props.steam(e.x, e.y, 0.3, 5)
        rig.shake(0.3)
        break
      }
      case 'enough':
        milo.bump(0.3)
        break
      case 'won':
        if (playing) win(run)
        break
      case 'lost':
        if (playing) lose(run, e.why)
        else flop(run)
        break
    }
  }

  /** The Hand has lost again, and has not noticed. */
  function flop(run: Run): void {
    tally.object.visible = false
    milo.singe(run.scalds > 0).play('fall').feel('scream').bump(0.5)
    hold = 9
    smoke = 1
    duke.play('laugh').feel('joy')
    scorn = 9
    shout(['99% <b class="bad">FAIL!</b>', 'CAN <b>YOU</b> DO BETTER?'][Math.floor(st.time) % 2]!, 9, 3)
    props.steam(run.level.milo[0], run.level.milo[1] + 2.3, -0.9, 5, '#8b7a96', 0.2)
    rig.shake(0.6)
  }

  function win(run: Run): void {
    go('win')
    t = 0
    hold = scorn = 99
    st.say('')
    st.caption('DINNER <b class="good">IS SERVED!</b>', -4)
    slow(0.35, 0.7)
    st.flash(0.35)
    rig.shake(0.5)
    milo.play('jump').feel('joy').bump(0.3)
    duke.play('hit').feel('scream').bump(0.4)
    const [x, y] = run.level.milo
    fx.impact([x, y + 2.4, FRONT + 0.6], 0.8)
    rig.move(close(run, 0.9), calm() ? 0.01 : 0.75)
    st.script([
      [0.75, () => {
        go('feast')
        t = 0
        st.flash(0.7)
        mob.clear()
        milo.play('cheer', { fade: 0 }).feel('joy')
        milo.object.rotation.y = 0.1
        // The cook has come down to see who ate it all.
        visit(run, roomy(run), false)
        // His dinner on the side the cook is not: the tears have to be seen.
        milo.hold(null, 'left').hold(plate, beside > 0 ? 'right' : 'left', [0, 0.32, 0])
        duke.play('cry', { fade: 0 })
        hand.stand().press(false).object.scale.setScalar(1.7)
        hand.lie(0.2, 1.75, 1)
        hand.object.position.y += 0.04
        tally.object.visible = false
        st.vignette(0.35)
        rig.cut(close(run, 1.02))
        if (!calm()) rig.move(close(run, 1.2), 2.2)
        mutter('we did it. can i have seconds', 9)
        for (const s of [-1, 1]) fx.burst([x + s * 1.6, y + 2.2, 0.8], { count: 14, speed: 4, size: 0.08 })
        fx.rain([x, 0, 0.9], 14)
      }],
      [2.7, over],
    ])
  }

  function lose(run: Run, why: Why): void {
    go('loss')
    t = 0
    hold = scorn = 99
    const [x, y] = run.level.milo, spicy = why === 'lava'
    st.say('')
    tally.object.visible = false
    milo.play(spicy || why === 'napper' ? 'fall' : 'hit').feel('scream').bump(0.5)
    slow(0.3, 0.45)
    st.flash(0.4)
    rig.shake(0.9)
    rig.punch(1)
    st.caption(SHOUTS[why][0], 4)
    duke.play('laugh').feel('joy')
    if (spicy) {
      smoke = 1
      props.steam(x, y + 2.3, -0.9, 5, '#8b7a96', 0.2)
      props.spark(x, y + 0.8, 0.6, 20)
    }
    rig.move(close(run, 0.9), calm() ? 0.01 : 0.7)
    st.script([
      [0.7, () => {
        go('floor')
        t = 0
        st.flash(0.5)
        // The cook has come down with a dinner of his own.
        visit(run, roomy(run))
        duke.play('laugh', { fade: 0 }).feel('smug')
        milo.singe(spicy)
        milo.play(spicy ? 'idle' : 'cry', { fade: 0 }).feel(spicy ? 'dizzy' : 'heartbreak')
        st.caption(SHOUTS[why][1], -2)
        st.vignette(0.6)
        rig.cut(close(run, 1.02))
        if (!calm()) rig.move(close(run, 1.18), 1.8)
        mutter({ lava: 'i can taste colours', napper: 'he sat on my dinner plans', burnt: 'i’d still eat it', eaten: 'that was mine', stuck: 'hello? waiter?' }[why], 9)
      }],
      // The way ads go: back it comes.
      [1.6, () => {
        held = true
        hand.stand().press(true)
        st.badge(5)
        rig.shake(0.35)
        milo.play('flee').feel('scream').bump(0.4)
      }],
      [2.5, over],
    ])
  }

  // Every frame.

  function frame(run: Run, ahead: number, dt: number): void {
    t += dt
    hold -= dt
    scorn -= dt
    sizzle -= dt
    if (hush > 0 && (hush -= dt) <= 0) st.caption('')
    if (quiet > 0 && (quiet -= dt) <= 0) st.say('')
    // The camera never quite stands still, so the rooms have a depth to look into.
    if (!calm()) {
      sway += dt
      rig.orbit(0.045 * Math.cos(sway * 0.55))
    }
    for (const [i, b] of run.nappers.entries()) {
      const body = naps[i]
      if (!body || body.mood === 'gone' || beat === 'feast') continue
      body.x = b.x + b.vx * ahead
      body.y = b.y + b.vy * ahead - NAPPER * body.scale
      if (b.state === 'awake') body.yaw = damp(body.yaw, clamp(b.vx * 0.5, -0.9, 0.9), 6, dt)
      fx.shade(body.x, 0.05, 0.42, b.y - NAPPER + 0.03)
    }
    const [mx, my] = run.level.milo
    fx.shade(mx, 0, 0.62, my + 0.03)
    if (beat === 'feast' || beat === 'floor') fx.shade(duke.object.position.x, -0.7, 0.8, my + 0.05)
    tally.object.visible &&= beat === 'win' || hold > -1.2
    if (smoke > 0 && Math.random() < dt * 9 * smoke) {
      milo.headAt(v)
      props.steam(v.x, v.y + 0.55, -0.1, 1, '#8b7a96', 0.13)
    }
    props.frame(run, ahead, dt)
    liquid.update(run, ahead, st.time, st.renderer)
    feel(run)
    lead()
  }

  /** Where the Hand is. */
  function lead(): void {
    if (held) {
      hand.poke(milo, 2.7)
      return
    }
    if (!target || beat !== 'demo') return
    // It pulls the pin half way out and lets go, delighted.
    const o = hand.object, p = target, out = Math.min(0.7, p.out), done = ease.inOutCubic(clamp((p.out - 0.7) / 3, 0, 1))
    v.set(lerp(p.ring[0] + p.ux * (out - 0.02), p.ring[0] * 0.62, done), p.ring[1] + p.uy * out + 0.1 - done * 0.5, FRONT + 0.75)
    const s = p.ring[0] > 0 ? 1 : -1, k = ease.inOutCubic(clamp(reachK, 0, 1))
    w.set(s * 1.5, -2.5, 3.4)
    o.position.lerpVectors(w, v, k)
    o.position.y += Math.sin(k * Math.PI) * 0.8
    if (done > 0) hand.press(false)
    o.scale.setScalar(3.1)
    o.rotation.set(-0.25, 0.3 * s, -lerp(1, 0.45, k) * s)
  }

  /** His face tells what is coming. */
  function feel(run: Run): void {
    let near = 99, what = -1, hot = 99, hx = 0, hy = 0
    const [mx, my] = run.level.milo
    for (let i = 0; i < run.n; i++) {
      const k = run.kind[i]!
      if (k !== FOOD && k !== LAVA) continue
      const dx = run.x[i]! - mx, dy = run.y[i]! - my - 1, d = Math.sqrt(dx * dx + dy * dy), falling = run.vy[i]! < -1.5
      if (k === LAVA && (falling || dy < 1.4) && d < hot) {
        hot = d
        hx = run.x[i]!
        hy = run.y[i]!
      }
      if (k === FOOD && (falling || dy < 1.4) && d < near) {
        near = d
        what = i
      }
    }
    const thief = run.nappers.find((b) => b.state === 'awake' && b.y < my + 2.6)
    if (thief) {
      hot = 1
      hx = thief.x
      hy = thief.y
    }
    if (beat !== 'run' && beat !== 'demo') {
      milo.look(null)
      return
    }
    // Down to him is only what is coming fast and is not far.
    const next = hot < 4.2 ? 'fear' : near < 6 ? 'want' : 'wait'
    if (next === 'fear') milo.look(v.set(hx, hy, 0.6))
    else if (what >= 0 && next === 'want') milo.look(v.set(run.x[what]!, run.y[what]!, 0.8))
    else milo.look(null)
    if (hold > 0) return
    if (next !== mood) {
      mood = next
      if (next === 'fear') milo.play('flee').feel('scream').bump(0.2)
      else if (next === 'want') milo.play('jump').feel('want').bump(0.15)
      else milo.play('idle').feel(run.eaten ? 'joy' : 'want')
    }
    if (scorn > 0) return
    scorn = 1.5
    if (next === 'fear') duke.play('laugh').feel('evil')
    else if (run.eaten) duke.play('idle').feel('grit')
    else duke.play(Math.floor(st.time / 3) % 2 ? 'laugh' : 'idle').feel('smug')
  }

  const ray = new THREE.Raycaster(), flat = new THREE.Plane(new THREE.Vector3(0, 0, 1), -PINS - 0.2), ndc = new THREE.Vector2()
  return {
    get points() {
      return points
    },
    reset,
    take,
    begin,
    events,
    frame,
    aim(x, y) {
      ray.setFromCamera(ndc.set(x * 2 - 1, 1 - y * 2), rig.camera)
      return ray.ray.intersectPlane(flat, v) ? [v.x, v.y] : [99, 99]
    },
    reach(pin, k) {
      target = pin
      reachK = k
      hand.press(k >= 1)
    },
    advise(pin) {
      if (pin && !props.glow) mutter('psst. that one', 3)
      props.glow = pin
    },
    blank(on) {
      for (const { face } of [milo, duke]) {
        if (on) face.update = () => {}
        else delete (face as Partial<typeof face>).update // the class's own is under it
      }
      liquid.blank = on
    },
  }
}
type V3 = [number, number, number]
/** By dish (`DISHES`): what a bite of it is worth, and what falls off. */
const CALORIES = [95, 60, 80, 70, 50, 65]
const CRUMBS = [['#e8953a', '#36d96b', '#8a3f1f'], ['#ff4fa0', '#ffd9a0'], ['#c96a2a', '#fff2dc'], ['#ffc83d', '#ff5f4a'], ['#ffcf3d', '#ffe88a'], ['#ff9ac8', '#bfe8ff']]
