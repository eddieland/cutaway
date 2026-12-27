// Gate Rush on the art kit: Milo is evicted, the Duke walks off with his house, and a crowd of Errands
// carries Milo after it. First the Hand plays him, badly; then you do. The rules (sim.ts) say what happened; this acts it out. Milo rides backwards, facing us,
// so his face tells what is coming. Beats are in story time, so slow motion and a pause keep them whole.

import * as THREE from 'three'

import { type Body, type Kit, type Shot, type Stage, type V3, type Word, type WordColor } from '../../kit/index.ts'
import { calm, clamp, damp, ease, lerp } from '../juice.ts'
import { BACK, clear, EYE } from './signs.ts'
import { hurt, lesson as hands, radius, type Run, type RunEvent, through } from './sim.ts'
import { errands, GateToy, Roller, short } from './toys.ts'

const PI = Math.PI
/** How far ahead of the crowd the Duke marches, which is as far as the road is built. */
const LEAD = 23
/** Where he makes his stand, past the end of the road, and where the crowds meet. */
const STAND = 7.6, FRONT = 1.6
const MOST = 112, MOB = 64, FOES = 80, SIZE = 0.68
/** How many bodies stand for a crowd of `n`: every one at first, then fewer and fewer more, but always more. */
const bodies = (n: number): number => Math.ceil(n <= 40 ? Math.max(0, n) : 40 + (MOST - 40) * (1 - Math.exp(-(n - 40) / 170)))
const RUN: Shot = { at: [0, EYE, BACK], to: [0, 1.05, -4.7], fov: 53 }
const CLASH: Shot = { at: [1.95, 3.7, 7.7], to: [-0.35, 1.75, -3.6], fov: 57, roll: -0.05 }

/** Where the picture is in its story. The stage carries it as `data-beat`, for the screenshots. */
export type Beat = 'hook' | 'demo' | 'run' | 'clash' | 'win' | 'feast' | 'loss' | 'floor'
export interface View {
  /** The level, waiting, with the ad playing. `again` skips the introductions. */
  reset(ad: Run, real: Run, again: boolean): void
  /** Another take of the ad. */
  take(ad: Run): void
  begin(run: Run): void
  events(run: Run, events: readonly RunEvent[]): void
  /** `dt` is story time. */
  frame(run: Run, dt: number): void
  /** While nobody looks (a screenshot running up to its moment) the faces need not move: they are most of the work. */
  blank(on: boolean): void
  /** Where the Hand drags Milo and the crowd in the ad, in metres, `t` seconds into a take. */
  lesson(t: number): number
}

/** What the Errands throw. */
const SNOW = ['#ffffff', '#d8f4ff', '#bfe6ff']
const spot = new THREE.Color('#ffffff'), spots = [spot, new THREE.Color('#f2fbff'), new THREE.Color('#fff4fb')]

export function makeView(kit: Kit, st: Stage, el: HTMLElement, over: () => void): View {
  const { fx, rig } = st
  const milo = kit.actor(st, 'milo'), duke = kit.actor(st, 'grumbo')
  const blue = errands(st, 220), red = kit.crowd(st, 150)
  const hand = kit.hand(st).hide()
  const whole = kit.house(), bitten = kit.house(true)
  st.span = 8.5
  const mine = kit.word(st, '10', { size: 0.58, max: 6 }), theirs = kit.word(st, '20', { size: 1.15, max: 6, color: 'red' })
  const words: { word: Word; age: number; life: number; at: THREE.Vector3; size: number }[] = []

  let pack: Body[] = [], foes: Body[] = []
  let gates = new Map<number, GateToy>(), rollers = new Map<number, Roller>(), mobs = new Map<number, { bodies: Body[]; word: Word; z: number }>()
  let beat: Beat = 'hook'
  let t = 0, hush = 0, quiet = 0, cx = 0, ride = 0, dukeZ = -LEAD, dukeX = 0, puff = 0, sulk = 0, drop = 0
  let mood: 'fear' | 'joy' | 'calm' | '' = ''
  let hold = 0, count = 0, downed = 0
  let clash0 = 1, pack0 = 1, foe0 = 1
  let asked = false
  /** The Hand has its finger in his cheek. */
  let held = false
  /** You have played him before. */
  let met = false
  /** How far the road moved this frame, and where it was. */
  let lastStep = 0, lastZ = 0
  let flight: { from: THREE.Vector3; t: number } | null = null
  const v = new THREE.Vector3()

  const go = (b: Beat): void => {
    beat = b
    el.dataset.beat = b
  }
  const shout = (html: string, seconds: number, tilt = -3): void => {
    st.caption(html, tilt)
    hush = seconds
  }
  /** Milo, to us. In a run only at the start of it: the road needs the picture. */
  const mutter = (text: string, seconds: number): void => {
    st.say(text, milo)
    quiet = seconds
  }
  const slow = (pace: number, seconds: number): void => {
    if (!calm()) st.slow(pace, seconds)
  }
  const float = (text: string, p: V3, size: number, color: WordColor, life = 0.9): void => {
    let w = words.find((q) => q.age >= q.life)
    if (!w) {
      if (words.length >= 4) w = words.reduce((a, b) => (a.age / a.life > b.age / b.life ? a : b))
      else words.push((w = { word: kit.word(st, '0', { size: 1, max: 7 }), age: 0, life: 0, at: new THREE.Vector3(), size: 1 }))
    }
    w.word.set(text, color)
    w.word.bounce(0.6)
    w.word.object.visible = true
    w.at.set(...p)
    Object.assign(w, { age: 0, life, size })
  }

  // The crowd.

  const slot = (i: number, m: number, R: number): [number, number] => {
    const q = R * Math.sqrt((i + 0.5) / m), a = i * 2.39996
    return [Math.cos(a) * q, Math.sin(a) * q * 0.86]
  }
  /** As many of them on the road as the number says, or as many as fit. */
  function muster(want: number, x: number, z: number, fling = true): void {
    while (pack.length < want) {
      const a = pack.length * 2.4
      pack.push(blue.add(x + Math.cos(a) * 0.5, z + Math.sin(a) * 0.5, { yaw: PI, scale: 0.05, tint: spots[pack.length % 3]!, y: 0 }))
    }
    // The ones in front go first.
    if (pack.length > want) {
      if (fling) pack.sort((a, b) => b.z - a.z)
      for (const b of pack.splice(Math.max(0, want))) {
        if (fling && beat === 'clash') fell(blue, b)
        else if (fling) blue.launch(b, (b.x - x) * 2.2 + Math.sin(b.phase * 5) * 4, 5 + 4 * Math.abs(Math.sin(b.phase * 3)), -3 + 7 * Math.sin(b.phase * 2))
        else b.mood = 'gone'
      }
    }
  }
  /** One down in the fight. There are hundreds, so only some fly and some burst: the budget is for the crowds. */
  function fell(crowd: typeof blue, b: Body): void {
    const k = ++downed % 8
    if (k === 0) crowd.launch(b, Math.sin(b.phase * 5) * 6, 5 + 4 * Math.abs(Math.sin(b.phase)), -3 + 6 * Math.sin(b.phase * 3))
    else if (k === 3 || k === 6) crowd.splat(b, fx)
    else b.mood = 'gone'
  }
  const crowdOf = (run: Run): number => (run.phase === 'clash' || beat === 'win' || beat === 'loss' ? Math.min(pack0, Math.ceil((run.n / clash0) * pack0)) : bodies(run.n))

  function clearRoad(): void {
    for (const g of gates.values()) g.leave()
    for (const r of rollers.values()) r.leave()
    for (const m of mobs.values()) st.remove(m.word)
    gates = new Map()
    rollers = new Map()
    mobs = new Map()
    for (const w of words) {
      w.age = w.life
      w.word.object.visible = false
    }
  }
  /** Everybody to their marks, for this run. */
  function set(run: Run): void {
    clearRoad()
    blue.clear()
    red.clear()
    pack = []
    foe0 = Math.max(1, Math.min(MOB, bodies(run.foes)))
    foes = Array.from({ length: foe0 }, () => red.add(0, -LEAD, { scale: 0.82 }))
    cx = run.x
    rig.anchor.set(run.x * 0.72, 0, -run.z)
    muster(bodies(run.n), run.x, -run.z)
    const R = radius(run.n)
    for (const [i, b] of pack.entries()) {
      const [x, z] = slot(i, pack.length, R)
      Object.assign(b, { x: run.x + x, z: -run.z + z, scale: SIZE })
    }
    clash0 = pack0 = Math.max(1, run.n)
    mood = ''
    hold = 0
    ride = run.n > 5 ? 0.5 : 0
    lastZ = -run.z
    milo.object.position.set(run.x, ride, -run.z + 0.4)
  }
  function grab(what = whole): void {
    whole.removeFromParent()
    bitten.removeFromParent()
    what.rotation.set(0, -0.35, 0)
    // The bite is on the side we see.
    what.scale.set(what === bitten ? -0.5 : 0.5, 0.5, 0.5)
    duke.hold(what, 'left', [-0.08, 0.02, 0])
    flight = null
  }

  function reset(ad: Run, real: Run, again: boolean): void {
    met = again || real.level > 1
    st.script([])
    fx.clear()
    st.slow(1, 0)
    t = puff = sulk = dukeX = hush = 0
    for (const a of [milo, duke]) {
      a.object.visible = true
      a.object.rotation.set(0, 0, 0)
      a.look(null)
    }
    held = true
    hand.stand().press(true)
    st.badge(5)
    st.hint('')
    grab()
    set(ad)
    if (again) {
      take(ad)
      rig.cut(RUN)
      st.caption('SAME AD <b class="bad">AGAIN!</b>')
      return
    }
    // The Duke with a house, whose house it is, and the Hand.
    go('hook')
    st.vignette(0.6)
    mine.object.visible = theirs.object.visible = false
    milo.object.scale.setScalar(1)
    milo.object.position.set(-0.15, 0, 0)
    milo.play('flee', { fade: 0 }).feel('scream')
    duke.object.scale.setScalar(1.12)
    duke.object.position.set(-1.05, 0, -4.2)
    duke.play('laugh', { fade: 0 })
    for (const [i, b] of pack.entries()) {
      const s = i % 2 ? 1 : -1, row = Math.floor(i / 2)
      Object.assign(b, { x: s * (0.95 + (row % 3) * 0.55), z: (s > 0 ? -0.7 : 0.55) - Math.floor(row / 3) * 0.95 - (row % 3) * 0.2, yaw: 0, mood: 'flee', scale: SIZE })
    }
    for (const [i, b] of foes.entries()) Object.assign(b, { x: ((i % 9) - 4) * 0.85, z: -5.4 - Math.floor(i / 9) * 0.9, scale: 1 })
    st.caption(real.level === 1 ? '<b class="bad">EVICTED!</b>' : real.level % 2 ? 'EVICTED <b class="bad">AGAIN!</b>' : 'THE RENT <b class="bad">WENT UP!</b>', -2)
    mutter(real.level === 1 ? 'not the hand! it always loses' : 'oh no. the hand again', 9)
    rig.anchor.set(0, 0, 0)
    rig.cut({ at: [0.35, 1.0, 5.1], to: [0.05, 1.95, 0], fov: 61, roll: 0.05 })
    if (!calm()) rig.move({ at: [0.3, 0.95, 4.4], to: [0.05, 2.0, 0], fov: 61, roll: -0.03 }, 1.6)
    st.script([
      [0.75, () => milo.feel('panic')],
      [1.15, () => milo.feel('scream')],
      [1.7, () => {
        set(ad)
        take(ad)
        rig.move(RUN, calm() ? 0.01 : 0.7)
      }],
    ])
  }

  /** The ad: the Hand has a small red gate right in front of it, and wins it over. */
  function take(ad: Run): void {
    set(ad)
    go('demo')
    t = 0
    asked = false
    st.vignette(0.35)
    lead(ad, 0, true)
    mine.object.visible = theirs.object.visible = true
    duke.play('run', { speed: 0.8 }).feel('evil')
    st.caption('FEED THE <b class="bad">RED ONE!</b>')
    st.hint('Drag to take over')
    st.say('')
    hush = quiet = 0
  }
  function lesson(at: number): number {
    if (at > 3.7 && !asked) {
      asked = true
      st.caption('CAN <b>YOU</b> DO BETTER?', -4)
    }
    if (beat !== 'demo') return 0
    st.badge(Math.min(5, 6 - at))
    hand.press(at > 0.2 && at < 3.4)
    return hands(at)
  }

  function begin(run: Run): void {
    st.script([])
    fx.clear()
    st.caption('')
    st.badge(null)
    st.hint('')
    st.flash(0.5)
    st.vignette(0.3)
    milo.look(null)
    milo.object.rotation.set(0, 0, 0)
    set(run)
    go('run')
    t = hush = 0
    // Off him.
    held = false
    hand.stand().press(false).poke(milo).knock(8, 7, -3)
    fx.impact([milo.object.position.x + 0.75, 1.35, milo.object.position.z + 0.4], 0.32)
    rig.shake(0.5)
    mutter(met ? 'oh good. it’s you' : 'wait. who’s this?', 1.3)
    lead(run, 0, true)
    mine.object.visible = theirs.object.visible = true
    duke.play('run').feel('evil')
    rig.move(RUN, calm() ? 0.01 : 0.35)
    shout(`BEAT HIS <b class="bad">${short(run.foes)}!</b>`, 1.2)
    if (run.level === 1) st.script([[1.3, () => shout('FEED A GATE: <b class="good">IT CLIMBS!</b>', 1.5, 3)]])
  }

  /** The road, as far as the Duke has got. */
  function build(run: Run, dt: number): void {
    const upTo = Math.min(run.z + LEAD - 3.2, run.length)
    for (const row of run.rows) {
      if (row.done || row.z > upTo) continue
      for (const g of row.gates) if (!gates.has(g.id)) gates.set(g.id, new GateToy(kit, st, g, -row.z))
      const h = row.hazard
      if (h?.kind === 'roller' && !rollers.has(h.id)) rollers.set(h.id, new Roller(st, h, -row.z))
      if (h?.kind === 'mob' && !mobs.has(h.id)) {
        const n = clamp(h.k, 5, 13)
        const word = kit.word(st, short(h.k), { size: 0.66, max: 5, color: 'red' })
        mobs.set(h.id, { z: -row.z, word, bodies: Array.from({ length: n }, (_, i) => {
          const [x, z] = slot(i, n, 1.15)
          return red.add(h.x + x, -row.z + z, { scale: 0.86 })
        }) })
      }
    }
    const next = run.rows.find((q) => !q.done)
    for (const [id, g] of gates) {
      g.next = g.z === -(next?.z ?? 0)
      if (g.z <= -run.z + 3.4) continue
      g.leave()
      gates.delete(id)
    }
    for (const [id, r] of rollers) if (r.z > -run.z + 5) {
      r.leave()
      rollers.delete(id)
    }
    for (const [id, m] of mobs) {
      const h = run.rows.find((r) => r.hazard?.id === id)?.hazard
      if (h && !run.rows.find((r) => r.hazard === h)!.done) {
        m.word.set(short(h.k))
        m.word.object.visible = h.k > 0
        const y = next?.hazard === h ? Math.max(1.75, Math.min(2.6, clear(-run.z - m.z) + 0.3)) : 2.6
        m.word.object.position.set(h.x, damp(m.word.object.position.y || y, y, 12, dt), m.z)
        m.word.object.scale.setScalar(1)
        keepIn(m.word.object, m.word.text.length, 0.66)
        m.word.face(rig.camera)
      } else m.word.object.visible = false
      if (m.z > -run.z + 2.6) {
        st.remove(m.word)
        for (const b of m.bodies) if (b.mood === 'charge') b.mood = 'gone'
        mobs.delete(id)
      }
    }
  }

  function events(run: Run, list: readonly RunEvent[]): void {
    for (const e of list) {
      switch (e.t) {
        case 'fed': {
          gates.get(e.id)?.fed(e.turned)
          if (puff <= 0) {
            puff = 0.05
            fx.muzzle([e.x, 1.05, -e.z + 0.35], 0.24)
            fx.chunks([e.x, 1.05, -e.z + 0.3], { color: SNOW, count: 2, speed: 3, size: 0.07 })
          }
          if (e.turned) {
            rig.punch(0.5)
            shout('IT’S <b class="good">GOOD NOW!</b>', 0.9, 3)
            milo.bump(0.3)
          }
          break
        }
        case 'thinned': {
          const m = mobs.get(e.id), b = m?.bodies.filter((q) => q.mood === 'charge').sort((a, c) => c.z - a.z)[0]
          if (!m || !b) break
          const h = run.rows.find((r) => r.hazard?.id === e.id)?.hazard
          const alive = m.bodies.filter((q) => q.mood === 'charge').length
          if (h && h.k < alive * 1.2) red.launch(b, Math.sin(b.phase * 5) * 4, 6, -7)
          else red.hit(b)
          break
        }
        case 'swap':
          shout('THEY <b class="bad">MOVED!</b>', 0.7, 3)
          rig.shake(0.2)
          break
        case 'gate':
          passed(run, e)
          break
        case 'hurt': {
          float(`-${short(e.lost)}`, [beside(), 1.05, -e.z], 0.6, 'red', 1)
          rig.shake(0.7)
          slow(0.35, 0.35)
          fx.impact([run.x * 0.5 + e.x * 0.5, 0.9, -e.z], 0.5, ['#25c8ff', '#ffe23d', '#ffffff'])
          for (const b of mobs.get(e.id)?.bodies ?? []) if (b.mood === 'charge') red.launch(b, (b.x - run.x) * 3, 6 + 2 * Math.sin(b.phase), -9)
          milo.play('hit').feel('scream')
          mood = ''
          hold = 0.7
          duke.feel('joy')
          sulk = 0.8
          if (e.lost > run.n * 0.06) shout(e.kind === 'roller' ? '<b class="bad">FLATTENED!</b>' : '<b class="bad">AMBUSH!</b>', 0.8, 3)
          break
        }
        case 'finish':
          go('clash')
          t = 0
          clash0 = Math.max(1, run.n)
          size(run)
          shout('<b class="bad">CHAAARGE!</b>', 1.2, -4)
          rig.move(CLASH, calm() ? 0.01 : 0.6)
          rig.shake(0.5)
          st.lines(0.5, 0.6)
          milo.play('cheer').feel(run.n > run.foes ? 'grit' : 'panic')
          duke.play('loom')
          slow(0.5, 0.4)
          break
        case 'clash': {
          const at = -(run.length + FRONT)
          for (let i = 0; i < 2 && puff <= 0; i++) fx.burst([Math.sin(t * 31 + i) * 1.6, 0.7, at], { color: i ? ['#ff2f6e', '#ff9ac0'] : ['#25c8ff', '#d8f8ff'], count: 3, speed: 6, size: 0.14 })
          if (puff <= 0) {
            puff = 0.08
            fx.muzzle([Math.sin(t * 23) * 1.7, 0.7 + 0.3 * Math.sin(t * 40), at + 0.2], 0.5)
            // A rumble. Any more and the numbers cannot be read.
            rig.shake(0.13)
          }
          break
        }
        case 'won':
          win(run, e.left)
          break
        case 'lost':
          lose(run, e.early)
          break
      }
    }
  }

  /** The side of Milo with more road, for a word that must not cover him or the count: -1 or 1. */
  const beside = (): number => (cx > 0 ? -1 : 1)
  /** Move a word, `size` high, along the picture until all of it is between `from` and `to` (-1 and 1 are
   *  the edges), and shrink one that is too long for that. */
  function keepIn(o: THREE.Object3D, chars: number, size: number, from = -0.94, to = 0.94): void {
    const cam = rig.camera as THREE.PerspectiveCamera
    v.copy(o.position).applyMatrix4(cam.matrixWorldInverse)
    const half = -v.z * Math.tan((cam.fov * PI) / 360) * cam.aspect, room = ((to - from) / 2) * half
    if (room <= 0) return
    const wide = Math.min(chars * size * 0.45, room)
    o.scale.multiplyScalar(wide / (chars * size * 0.45))
    const dx = clamp(v.x, from * half + wide, to * half - wide) - v.x
    if (dx) o.position.addScaledVector(v.setFromMatrixColumn(cam.matrixWorld, 0), dx)
  }
  /** How far across the picture a place is: -1 to 1. */
  const across = (x: number, y: number, z: number): number => v.set(x, y, z).project(rig.camera).x
  function passed(run: Run, e: RunEvent & { t: 'gate' }): void {
    const d = e.after - e.before, z = -e.z
    for (const g of gates.values()) if (g.z === z) g.used(e.ids.includes(g.rule.id))
    if (d > 0) {
      const big = e.after >= e.before * 1.9
      float(`+${short(d)}`, [beside(), 1.05, z], big ? 0.66 : 0.52, 'green', 0.9)
      fx.ring([cx, 0.06, z], 3, '#8ff0ff')
      fx.chunks([cx, 1, z], { color: SNOW, count: big ? 16 : 8, speed: 6, size: 0.09, push: [0, 2, -7] })
      rig.punch(big ? 0.9 : 0.4)
      mine.bounce(big ? 0.5 : 0.2)
      if (big) {
        st.lines(0.5, 0.35)
        if (e.before > run.foes || e.after <= run.foes) shout(['<b class="good">MORE!!</b>', '<b>SO MANY!</b>', '<b class="good">BIGGER!</b>'][Math.floor(e.z) % 3]!, 0.8)
      }
      if (beat === 'run' && e.before <= run.foes && e.after > run.foes) shout('MORE THAN <b class="good">HIM!</b>', 1.1)
      // The first time a red gate is the better one, say so while there is time.
      const next = run.level < 3 && beat === 'run' ? run.rows.find((q) => !q.done) : undefined
      if (next?.gates.some((g) => g.red && g.value < 0 && -g.value < run.n)) shout('SMALL RED? <b class="good">FEED IT!</b>', 1.4, 3)
      milo.play('cheer').feel('joy').bump(0.3)
      mood = 'joy'
      hold = 0.8
      duke.feel('rage')
      sulk = 1
    } else if (d < 0) {
      float(`-${short(-d)}`, [beside(), 1.05, z], 0.6, 'red', 1)
      rig.shake(0.8)
      st.flash(0.3)
      slow(0.3, 0.45)
      milo.play('hit').feel('heartbreak')
      mood = ''
      hold = 0.9
      duke.feel('joy')
      sulk = 1
      if (beat === 'demo') {
        st.caption('<b class="bad">FAIL!</b>', 3)
        mutter('every. single. time.', 2)
      }
      else shout('<b class="bad">WHY?!</b>', 0.9, 3)
    }
  }

  /** For the fight: ours is the crowd that ran in, and theirs is to it as the numbers are, as far as
   *  there is room for them. */
  function size(run: Run): void {
    pack0 = Math.max(1, bodies(run.n))
    foe0 = Math.round(clamp((pack0 * run.foes) / run.n, 1, FOES))
    for (const b of foes.splice(foe0)) b.mood = 'gone'
    while (foes.length < foe0) foes.push(red.add(dukeX + Math.sin(foes.length * 2.4), dukeZ - 0.5 - (foes.length % 5) * 0.4, { scale: 0.82 }))
  }

  // The two endings.

  function win(run: Run, left: number): void {
    go('win')
    t = 0
    st.caption('GIVE IT <b>BACK!</b>', -4)
    hush = 0
    slow(0.3, 1.1)
    st.flash(0.4)
    st.lines(0.6, 1)
    rig.shake(0.8)
    whole.getWorldPosition(v)
    const from = v.clone()
    duke.hold(null)
    st.scene.add(whole)
    whole.position.copy(from)
    whole.scale.setScalar(0.85)
    flight = { from, t: 0 }
    duke.play('hit').feel('scream', { cross: 0.8 }).bump(0.5)
    const o = duke.object.position
    fx.impact([o.x, 2.2, o.z + 1.2], 1.1)
    fx.coins([o.x, 2, o.z + 1], 14)
    milo.play('jump').feel('want')
    theirs.object.visible = mine.object.visible = false
    rig.move({ at: [1.5, 2.6, 6.4], to: [0.6, 2.4, -4], fov: 60, roll: -0.06 }, calm() ? 0.01 : 0.4)
    st.script([
      [1.05, () => {
        go('feast')
        t = 0
        clearRoad()
        red.clear()
        foes = []
        st.flash(1)
        flight = null
        const z = -run.z
        rig.anchor.set(0, 0, z)
        mine.object.visible = false
        // He is not letting go of it again.
        milo.object.position.set(0, 0, z)
        milo.object.rotation.set(0, 0.08, 0)
        milo.object.scale.setScalar(1)
        milo.play('cheer', { fade: 0 }).feel('joy')
        whole.scale.set(0.62, 0.42, 0.5)
        // And the other one, flat on its back.
        hand.stand().press(false).object.scale.setScalar(1.6)
        hand.lie(0.1, z + 1.75, 1)
        mutter('we beat it. WE BEAT IT', 9)
        // As many as can all be given a face.
        blue.clear()
        pack = []
        muster(clamp(left, 6, 16), 0, z)
        for (const [i, b] of pack.entries()) {
          const s = i % 2 ? 1 : -1, row = Math.floor(i / 2)
          // Four in front, for a look at them; the rest round the back.
          if (i < 4) Object.assign(b, { x: s * (row ? 0.78 : 0.3), z: z + 1.0 + row * 0.12, yaw: -s * 0.2 + (row ? -s * 0.2 : 0), mood: 'charge', scale: 0.5, y: 0 })
          else Object.assign(b, { x: s * (1.05 + (row % 3) * 0.6), z: z - 0.35 - Math.floor(row / 3) * 0.9, yaw: -s * 0.25, mood: 'charge', scale: 0.85, y: 0 })
        }
        duke.object.position.set(1.55, 0, z - 3.9)
        duke.object.rotation.set(0, -0.25, 0)
        duke.object.scale.setScalar(0.8)
        duke.play('cry', { fade: 0 })
        st.caption('HOME <b class="good">SWEET HOME!!</b>')
        st.vignette(0.3)
        rig.cut({ at: [0.3, 1.0, 5.0], to: [0.12, 1.6, 0], fov: 57, roll: 0.05 })
        if (!calm()) rig.move({ at: [0.25, 1.1, 4.3], to: [0.1, 1.5, 0], fov: 56, roll: -0.03 }, 2.2)
        fx.rain([0, 0, z - 0.5], 26)
        fx.coins([0.3, 0.8, z - 1.6], 22)
        float(`+${short(left)}`, [-0.7, 3.4, z - 0.8], 0.46, 'gold', 9)
      }],
      [2.1, () => fx.rain([0, 0, -run.z - 0.5], 20)],
      [3.1, over],
    ])
  }

  function lose(run: Run, early: boolean): void {
    go('loss')
    t = 0
    milo.play('fall').feel('scream').bump(0.6)
    slow(0.25, 0.6)
    st.flash(0.5)
    rig.shake(1)
    rig.punch(1)
    mine.set('0', 'red')
    st.caption(early ? '<b class="bad">NOBODY LEFT!</b>' : '<b class="bad">OH NO!</b>', 4)
    duke.play('laugh')
    const z = -run.z
    st.script([
      [1.1, () => {
        // The Duke, the house, and Milo made to watch.
        go('floor')
        t = 0
        clearRoad()
        red.clear()
        foes = []
        st.flash(0.8)
        rig.anchor.set(0, 0, z)
        mine.object.visible = theirs.object.visible = false
        muster(0, 0, z, false)
        blue.clear()
        // One Errand left. It is doing its best.
        pack = [blue.add(0.88, z + 0.35, { yaw: -0.7, scale: 0.78, tint: spot, mood: 'flee' })]
        milo.object.position.set(0.05, 0, z)
        milo.object.rotation.set(0, 0.12, 0)
        milo.object.scale.setScalar(1)
        milo.play('flee', { fade: 0 }).feel('heartbreak')
        duke.object.position.set(-1.1, 0, z - 3.9)
        duke.object.rotation.set(0, 0.12, 0)
        duke.object.scale.setScalar(1.05)
        duke.play('laugh', { fade: 0 }).feel('want')
        for (const dx of [-3.1, -2.3, 2, 2.9]) red.add(dx, z - 3.4 + Math.abs(dx) * 0.2)
        st.caption('<b class="bad">UH OH…</b>', -2)
        mutter('please. not the house', 9)
        st.vignette(0.75)
        rig.cut({ at: [0.2, 1.05, 5.1], to: [0.1, 1.9, 0], fov: 60 })
        if (!calm()) rig.move({ at: [0.15, 1.05, 4.5], to: [0.08, 1.95, 0], fov: 60, roll: 0.04 }, 1.2)
      }],
      [2.2, () => {
        whole.getWorldPosition(v)
        grab(bitten)
        duke.play('laugh').feel('smug').bump(0.5)
        fx.chunks([v.x, v.y, v.z + 0.3], { count: 16, color: ['#2f7bff', '#ffc83d', '#ff4f7d', '#ffffff'], speed: 4, size: 0.1 })
        fx.impact([v.x, v.y, v.z + 0.5], 0.6, ['#ffc83d', '#ffffff'])
        rig.shake(0.6)
        rig.punch(1)
        slow(0.4, 0.5)
        st.caption('<b class="bad">CHOMP.</b>', 3)
        milo.feel('scream')
      }],
      [2.9, () => {
        milo.play('cry')
        st.caption('HE <b class="bad">ATE THE HOUSE.</b>', -2)
        st.say('')
      }],
      // The way ads go: back it comes.
      [3.5, () => {
        held = true
        hand.stand().press(true)
        st.badge(5)
        rig.shake(0.4)
        milo.feel('scream').bump(0.5)
        mutter('oh no. it’s back', 9)
      }],
      [4.6, over],
    ])
  }

  // Every frame.

  function frame(run: Run, dt: number): void {
    t += dt
    puff -= dt
    hold -= dt
    sulk -= dt
    if (hush > 0 && (hush -= dt) <= 0) st.caption('')
    if (quiet > 0 && (quiet -= dt) <= 0) st.say('')
    if (beat !== 'hook' && beat !== 'feast' && beat !== 'floor') {
      build(run, dt)
      cx = damp(cx, run.x, 22, dt)
      rig.anchor.x = damp(rig.anchor.x, beat === 'clash' ? 0 : cx * 0.72, 9, dt)
      rig.anchor.z = -run.z
      carry(run, dt)
      lead(run, dt)
      if (run.phase === 'running') {
        feel(run)
        shots(run)
      }
    }
    for (const w of words) {
      if (w.age >= w.life) continue
      w.age += dt
      const u = w.age / w.life, held = w.life > 5
      w.word.object.visible = u < 1
      if (!held && cx * w.at.x > 0.3) w.at.x = beside()
      // They travel with the crowd, in front of Milo, or they would be gone before they are read.
      w.word.object.position.set(held ? w.at.x : cx + w.at.x * 1.2, w.at.y + (held ? 0 : 0.35 * ease.outCubic(u)), held ? w.at.z : -run.z + 1)
      w.word.object.scale.setScalar(w.size * (held ? 1 + 0.04 * Math.sin(t * 7) : u > 0.75 ? (1 - u) * 4 : 1))
      // Beside him, whichever side it was.
      const side = held ? 0 : w.at.x, by = side ? across(cx + side * 0.6, w.at.y, -run.z + 1) : 0
      keepIn(w.word.object, w.word.text.length, w.size, side > 0 ? by : -0.92, side < 0 ? by : 0.92)
      w.word.face(rig.camera, 0.1)
    }
    if (flight) {
      flight.t += dt
      const u = clamp(flight.t / 1.0, 0, 1), p = milo.object.position
      whole.position.set(lerp(flight.from.x, p.x, u), lerp(flight.from.y, 2.4, u) + 5 * u * (1 - u), lerp(flight.from.z, p.z, u))
      whole.rotation.set(0.3 * Math.sin(flight.t * 5), flight.t * 4, 0.4)
      v.copy(whole.position).sub(rig.camera.position).multiplyScalar(1.12).add(rig.camera.position)
      fx.glow(v.x, v.y, v.z, 1.9, '#ffd23f', 0.5)
      fx.star(v.x, v.y, v.z, 1.25, '#ffd23f')
    }
    if (beat === 'feast') {
      const o = milo.object.position, h = Math.abs(Math.sin(t * 6.4))
      whole.position.set(o.x, 0.2 + 0.3 * h, o.z)
      whole.rotation.set(0, 0.08 + 0.1 * Math.sin(t * 3.2), 0.06 * Math.sin(t * 6.4))
    }
    if (held) hand.poke(milo, beat === 'demo' ? 1.9 : 2.3)
    if ((beat === 'floor' && t > 1.6) || beat === 'feast') if (puff <= 0) {
      puff = 0.13
      fx.tears(beat === 'floor' ? milo.headAt(v) : duke.headAt(v), beat === 'floor' ? 1 : 1.6, beat === 'floor' ? 0.12 : -0.25)
    }
  }

  /** The Errands under him, and Milo on top. */
  function carry(run: Run, dt: number): void {
    const fight = beat === 'clash' || beat === 'win' || beat === 'loss', want = crowdOf(run), before = pack.length
    muster(want, run.x, -run.z)
    if (pack.length > before) for (const b of pack.slice(before)) b.squash = 1.7
    const m = pack.length, R = fight ? Math.min(2.9, 0.4 + 0.26 * Math.sqrt(m)) : radius(run.n), deep = fight ? 1 : 1 + 0.35 * clamp((m - 40) / 60, 0, 1), ahead = Math.max(0, 0.86 * R - 1.4)
    // In the fight they press up to the line and hold it as they melt away.
    const mid = beat === 'win' ? dukeZ + 1.6 : fight ? lerp(-run.z, -(run.length + FRONT) + R * 0.86 + 0.1, ease.inOutCubic(clamp(t / 0.6, 0, 1))) : -run.z
    const turned = mood === 'fear' || (beat === 'demo' && hold > 0)
    for (const [i, b] of pack.entries()) {
      // With only a few left they keep out from behind him.
      // A huge one is as wide as the road lets it be, and longer, to the front.
      const [sx, sz] = slot(i, m, R), z = sz * deep - 0.86 * R * (deep - 1) - (fight ? 0 : ahead), x = m > 5 || fight ? sx : sx + 0.85, rate = 7 + (i % 5) * 1.7
      b.x = damp(b.x, cx + x * (fight ? 1.25 : 1), rate, dt)
      // The road slides under them: only the jostle is damped.
      b.z = damp(b.z - (fight ? 0 : lastStep), mid + z, rate, dt)
      b.scale = damp(b.scale, SIZE, 9, dt)
      const shy = turned && i % 3 === 0
      b.mood = turned && i % 4 !== 1 ? 'flee' : 'charge'
      b.yaw = damp(b.yaw, shy ? 0.4 * Math.sin(b.phase) : PI + 0.25 * Math.sin(b.phase), 12, dt)
    }
    const o = milo.object, back = fight ? Math.min(R * 0.4, 0.7) : Math.min(R * 0.72, 1.15)
    ride = damp(ride, m > 5 ? 0.5 + 0.05 * Math.sin(st.time * 9) : 0, 8, dt)
    const was = o.position.x
    if (beat !== 'loss' || t < 0.1) o.position.set(damp(o.position.x, cx, 14, dt), ride, damp(o.position.z - lastStep, (fight ? mid : -run.z) + back, 14, dt))
    else o.position.y = damp(o.position.y, 0, 9, dt)
    o.scale.setScalar(0.96)
    const side = dt > 0 ? clamp((o.position.x - was) / dt / 8, -1, 1) : 0
    o.rotation.y = damp(o.rotation.y, beat === 'clash' ? 0.5 + 0.25 * Math.sin(st.time * 5) : beat === 'win' ? PI - 0.5 : 0.12 * Math.sin(st.time * 2), 9, dt)
    o.rotation.z = damp(o.rotation.z, -side * 0.35, 12, dt)
    // In the fight both numbers fall, and each fall is a bounce: not every frame, or they never land.
    count = Math.min(count, 0.13) - dt
    const tell = !fight || count <= 0 || run.n === 0 || run.foes === 0
    if (tell) count = 0.13
    if (beat !== 'loss' && tell) mine.set(short(run.n), run.n > run.foes ? 'green' : 'blue')
    if (tell) theirs.set(short(run.foes), 'red')
    mine.object.scale.setScalar(Math.min(1, 3.4 / mine.text.length) * (fight ? 1.15 : 1))
    // On the road at their feet, where there is never a gate behind it; in the fight over his head.
    if (fight) mine.object.position.set(o.position.x + 0.05, ride + 2.75, o.position.z + 0.45)
    else mine.object.position.set(cx, 0.36, -run.z + Math.min(Math.max(0.6, 0.86 * R) + 0.3, 1.9))
    // In the fight each number has its own half of the picture.
    keepIn(mine.object, mine.text.length, 0.58 * mine.object.scale.x, fight ? -0.9 : -0.94, fight ? -0.03 : 0.94)
    mine.face(rig.camera)
    if (beat === 'demo') mine.object.visible = t > 0.6
    lastZ = -run.z
  }
  /** The Duke and his Nappers: in front all the way, until the road runs out. */
  function lead(run: Run, dt: number, cut = false): void {
    const o = duke.object, end = -(run.length + STAND)
    const was = dukeZ
    dukeZ = Math.max(-run.z - LEAD, end)
    if (cut) dukeX = 0
    dukeX = damp(dukeX, dukeZ > end ? 0.7 * Math.sin(st.time * 0.9) : 0, 3, dt)
    o.position.set(dukeX, 0, dukeZ)
    o.rotation.set(0, 0.1 * Math.sin(st.time * 1.3), 0)
    o.scale.setScalar(cut ? 1.4 : damp(o.scale.x, 1.4, 4, dt))
    if (sulk <= 0 && sulk > -0.1) {
      sulk = -1
      duke.feel(beat === 'clash' ? 'rage' : 'evil')
    }
    if (dukeZ === end && was !== end && beat === 'run') duke.play('laugh')
    const want = Math.ceil((run.foes / run.foes0) * foe0), fight = beat === 'clash' || beat === 'loss'
    if (foes.length > want) {
      foes.sort((a, b) => a.z - b.z)
      for (const b of foes.splice(want)) fell(red, b)
    }
    const R = 0.4 + 0.24 * Math.sqrt(foes.length)
    const mid = fight ? lerp(dukeZ + 2.6, -(run.length + FRONT) - R * 0.86 - 0.1, ease.inOutCubic(clamp(t / 0.6, 0, 1))) : dukeZ + 2.4
    for (const [i, b] of foes.entries()) {
      const [x, z] = slot(i, foes.length, R)
      if (cut) Object.assign(b, { x: x * 1.35, z: mid + z, scale: 0.82, yaw: 0 })
      b.x = damp(b.x, x * 1.35 + dukeX * 0.4, 6, dt)
      b.z = damp(b.z + (dukeZ - was), mid + z, 8, dt)
    }
    if (cut) theirs.set(short(run.foes), 'red')
    // On the road beside his face, over every gate there is.
    theirs.object.position.set(fight ? 1.75 : dukeX - 2.9, fight ? 2.75 : 4.3, fight ? -(run.length + FRONT + 1.4) : dukeZ + 2)
    theirs.object.visible = beat !== 'win' && beat !== 'hook'
    theirs.object.scale.setScalar(fight ? 0.7 : 1)
    if (fight) keepIn(theirs.object, theirs.text.length, 0.8, 0.03, 0.9)
    // As he gets near it would leave the picture, first digit first.
    else if (beat !== 'hook') {
      // Once he stands there is soon too little room beside his face: it moves down over his chest, and
      // as much nearer as it gets smaller, in front of his fist.
      const wide = 2 * theirs.text.length * 1.15 * 0.45, face = across(dukeX - 1.35, 4.3, dukeZ + 2)
      const all = wide * (across(dukeX + 1, 4.3, dukeZ + 2) - across(dukeX, 4.3, dukeZ + 2))
      const tight = dukeZ === end ? clamp((0.8 - (face + 0.94) / all) / 0.25, 0, 1) : 0
      drop = cut ? tight : damp(drop, tight, 12, dt)
      theirs.object.position.y = lerp(4.3, 2.6, drop)
      keepIn(theirs.object, theirs.text.length, 1.15, -0.94, Math.max(face, -0.94 + 0.7 * all))
      theirs.object.position.lerp(rig.camera.position, 0.25 * drop)
      theirs.object.scale.multiplyScalar(1 - 0.25 * drop)
    }
    theirs.face(rig.camera)
  }

  /** What they make of what is coming, if nobody steers. */
  function feel(run: Run): void {
    if (hold > 0) return
    if (beat === 'demo' && run.n < 5) {
      if (mood !== '') return
      mood = 'calm'
      milo.play('cry').feel('heartbreak')
      return
    }
    const row = run.rows.find((q) => !q.done && q.z > run.z), gap = row ? row.z - run.z : 99
    let next: typeof mood = 'calm'
    if (row && gap < 10.5) {
      const out = row.hazard ? run.n - hurt(row.hazard, run.n, run.x) : through(row.gates, run.n, run.x)
      next = out < run.n * 0.95 ? 'fear' : out > run.n * 1.6 ? 'joy' : 'calm'
    }
    if (next === mood) return
    mood = next
    if (next === 'fear') milo.play('flee').feel('scream').bump(0.2)
    else if (next === 'joy') milo.play('cheer').feel('want')
    else milo.play('thumbs').feel('smug')
    if (next === 'fear' && beat === 'demo') mutter('not that one. NOT THAT ONE', 2)
  }

  function shots(run: Run): void {
    for (const [i, b] of run.balls.entries()) fx.ball(b.x, 0.62 + 0.3 * clamp((b.z - b.from) / 4, 0, 1), -b.z, 0.15, SNOW[(Math.floor(b.from * 5) + i) % 3]!)
  }

  return {
    reset,
    take,
    begin,
    events,
    lesson,
    blank(on) {
      for (const { face } of [milo, duke]) {
        if (on) face.update = () => {}
        else delete (face as Partial<typeof face>).update // the class's own is under it
      }
    },
    frame(run, dt) {
      lastStep = lastZ + run.z > 0 && lastZ + run.z < 1.5 ? lastZ + run.z : 0
      frame(run, dt)
    },
  }
}
