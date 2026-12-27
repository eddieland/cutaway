// Loadout Lane on the art kit: Milo is broke, so the Duke repossesses Dumpling and runs, dropping bills
// behind him; Milo runs after them with whatever gun he has. First the Hand plays him, then you do. The rules (sim.ts) say what happened; this acts it out.
// Scenes are beats in story time, so slow motion, a pause and a screenshot all keep them whole.

import * as THREE from 'three'

import { type Body, type Kit, type Shot, type Stage, type V3, type Word } from '../../kit/index.ts'
import { calm, clamp, damp, ease, lerp } from '../juice.ts'
import { gunOf, lookOf } from './arsenal.ts'
import { at, Crate, DEEP, Prize, short, WIDE } from './lane.ts'
import { reaction } from './reaction.ts'
import { MAX_TIER, power, type Run, type RunEvent, weapon } from './sim.ts'

const PI = Math.PI
/** Seconds of his fire a block may take and still be blue. */
const TOUGH = 1.9
/** How far ahead of Milo the Duke runs, which is as far as the lane is built. */
const LEAD = 26.5
/** He puts a block down in front of him, never through him. */
const CLEAR = 2.6
/** Once through the ad, in seconds, and when the bill hits him. */
const LAP = 4.8, HIT = 3.0
/** Working views: over Milo's right shoulder, high enough to see past his hair. */
const RUN: Shot = { at: [0.85, 4.5, 6.3], to: [0.45, 1.15, -5.2], fov: 52 }
const LADDER: Shot = { at: [1.6, 4.1, 6.6], to: [1.0, 1.4, -5], fov: 54, roll: -0.03 }
/** A new gun, a new pose: round the other way, and lower each time, until he towers over us. */
const CLOSER: readonly Shot[] = [
  { at: [0.1, 1.9, 5.7], to: [-0.3, 1.5, -1], fov: 52, roll: -0.05 },
  { at: [1.5, 1.5, 5.0], to: [0, 1.45, -1], fov: 52, roll: 0.09 },
  { at: [-0.9, 0.8, 4.7], to: [-0.1, 1.7, -1], fov: 58, roll: -0.1 },
]

/** Where the picture is in its story. The stage carries it as `data-beat`, for the screenshots. */
export type Beat = 'hook' | 'demo' | 'run' | 'upgrade' | 'ladder' | 'win' | 'reunion' | 'loss' | 'floor'

export interface View {
  /** The level, waiting. `again` skips the introductions. */
  reset(run: Run, again: boolean): void
  begin(): void
  events(run: Run, events: readonly RunEvent[]): void
  /** `dt` is story time. */
  frame(run: Run, dt: number): void
}

export function makeView(kit: Kit, st: Stage, el: HTMLElement, over: () => void): View {
  const { fx, rig } = st
  const milo = kit.actor(st, 'milo'), duke = kit.actor(st, 'grumbo'), pup = kit.actor(st, 'dumpling')
  const mob = kit.crowd(st, 90)
  const hand = kit.hand(st).hide()
  const eye = new THREE.Object3D()
  st.scene.add(eye)
  st.span = 9
  // The town falls back into cool haze, and the Duke stays in front of it.
  st.scene.fog = new THREE.Fog('#dccdff', 20, 150)
  const face = reaction(st, milo, el)

  let crates = new Map<number, Crate>(), prizes = new Map<number, Prize>()
  let guards: Body[] = []
  const words: { word: Word; age: number; life: number; at: THREE.Vector3; size: number; ride: boolean }[] = []
  let beat: Beat = 'hook'
  let t = 0
  let x = 0
  let turn = 0
  let armed = 0
  let nerves = 0
  let hush = 0
  let quiet = 0
  /** The Hand has its finger in his cheek. */
  let held = false
  /** You have played him before. */
  let met = false
  /** The biggest bill there is, coming down the lane at the Hand's idea of a good place to stand. */
  let huge: Crate | null = null
  let puff = 0
  let recoil = 0
  let chase = LEAD
  let dukeX = 0
  let sulk = 0
  let passed = 0
  /** How far a block he has just missed has pushed him off his line. */
  let shove = 0
  let taught = false
  /** The Duke, hit by the last shot: how fast he goes, and how high. */
  let thrown: { t: number; z: number } | null = null
  /** The digits of a broken block, on their way down. */
  const digits: { word: Word; v: THREE.Vector3; turn: THREE.Vector3; age: number }[] = []
  let flight: { from: THREE.Vector3; t: number } | null = null
  const muzzle = new THREE.Vector3(), v = new THREE.Vector3()

  const go = (b: Beat): void => {
    beat = b
    face.on = b === 'run' || b === 'ladder' || b === 'demo'
    el.dataset.beat = b
  }
  /** Shout, and stop shouting: the lane needs the top of the picture back. */
  const shout = (html: string, seconds: number, tilt = -3): void => {
    st.caption(html, tilt)
    hush = seconds
  }
  /** Milo, to us. In a run only at the start of it: the lane needs the picture. */
  const mutter = (text: string, seconds: number): void => {
    st.say(text, milo)
    quiet = seconds
  }
  /** Take a breath: slower, if motion is welcome. */
  const slow = (pace: number, seconds: number): void => {
    if (!calm()) st.slow(pace, seconds)
  }
  const float = (text: string, p: V3, size: number, color: 'gold' | 'green' | 'white' | 'red', life = 0.9, ride = false): void => {
    let w = words.find((q) => q.age >= q.life)
    if (!w) {
      if (words.length >= 4) w = words.reduce((a, b) => (a.age / a.life > b.age / b.life ? a : b))
      else words.push((w = { word: kit.word(st, '0', { size: 1, max: 7 }), age: 0, life: 0, at: new THREE.Vector3(), size: 1, ride: false }))
    }
    w.word.set(text, color)
    w.word.bounce(1.2)
    w.word.object.visible = true
    w.at.set(...p)
    // One that rides keeps its place beside him: left on the road it would fly in our face.
    if (ride) w.at.sub(milo.object.position)
    Object.assign(w, { age: 0, life, size, ride })
    if (ride) for (const o of words) if (o !== w && o.ride && o.age < o.life) {
      o.age = o.life
      o.word.object.visible = false
    }
  }

  function arm(tier: number): void {
    armed = tier
    milo.arm(gunOf(kit, tier))
  }
  function grab(): void {
    pup.object.rotation.set(0, 0, 0)
    pup.object.scale.setScalar(0.8)
    duke.hold(pup.object)
    flight = null
  }
  function clearLane(): void {
    huge?.leave()
    huge = null
    for (const c of crates.values()) c.leave()
    for (const p of prizes.values()) p.leave()
    crates = new Map()
    prizes = new Map()
    for (const d of digits) d.age = 9
    for (const w of words) {
      w.age = w.life
      w.word.object.visible = false
    }
  }

  function reset(run: Run, again: boolean): void {
    met = again || run.level > 1
    clearLane()
    mob.clear()
    fx.clear()
    st.slow(1, 0)
    st.vignette(0.4)
    // Whatever scene was on, it is over: its next beat belongs to a run that is gone.
    st.script([])
    thrown = null
    shove = 0
    taught = run.level > 2 || again
    milo.show(false, true)
    t = x = nerves = puff = sulk = dukeX = passed = hush = 0
    chase = LEAD
    // Everyone where the story starts, out of sight of where it ended.
    for (const a of [milo, duke]) {
      a.object.visible = true
      a.object.rotation.set(0, 0, 0)
      a.look(null)
    }
    milo.object.position.set(0, 0, 0)
    milo.object.scale.setScalar(1)
    rig.anchor.set(0, 0, 0)
    arm(run.tier)
    grab()
    pup.play('idle').feel('heartbreak')
    guards = Array.from({ length: 9 }, (_, i) => mob.add(0, 0, { yaw: 0, scale: 1.1, phase: i * 1.7 }))
    held = true
    hand.stand().press(true)
    st.badge(5)
    st.hint('')
    st.say('')
    if (again) {
      duke.object.scale.setScalar(1.35)
      demo()
      rig.cut(RUN)
      st.caption('SAME AD <b class="bad">AGAIN!</b>')
      return
    }
    // He has the dog, Milo has nothing, and the Hand has Milo.
    go('hook')
    milo.arm(null)
    chase = 4.4
    turn = 0
    duke.object.scale.setScalar(1.12)
    duke.play('laugh')
    milo.play('flee').feel('scream')
    st.vignette(0.65)
    st.caption(run.level === 1 ? 'BROKE? HE TAKES <b class="bad">THE DOG!</b>' : run.level % 2 ? 'BROKE <b class="bad">AGAIN!</b>' : 'LATE FEE: <b class="bad">ONE DOG!</b>', -2)
    mutter(run.level === 1 ? 'not the hand! it always loses' : 'oh no. the hand again', 9)
    const a: Shot = { at: [0.45, 1.05, 5.0], to: [0.15, 1.85, 0], fov: 61, roll: 0.05 }
    rig.cut(a)
    if (!calm()) rig.move({ at: [0.38, 1.0, 4.4], to: [0.15, 1.9, 0], fov: 61, roll: -0.03 }, 1.5)
    st.script([
      [0.7, () => milo.feel('panic')],
      [1.15, () => milo.feel('scream')],
      [1.55, () => {
        demo()
        rig.move(RUN, calm() ? 0.01 : 0.75)
      }],
    ])
  }

  /** The Hand shows how it is done. It has never once looked. */
  function demo(): void {
    go('demo')
    arm(armed)
    milo.show(false)
    t = 0
    st.caption('PAY THE <b class="bad">BIG ONE!</b>')
    st.hint('Drag to take over')
    st.say('')
    hush = quiet = 0
    st.vignette(0.4)
    turn = PI
    milo.play('run', { speed: 0.8 }).feel('grit')
    duke.play('run', { speed: 0.8 }).feel('evil')
  }
  /** Where the Hand has dragged him to by now, in road units: clear of the bill, and then not. */
  function lesson(): number {
    const u = t % LAP
    let to = 0
    if (u < 0.5) to = 0
    else if (u < 1.3) to = lerp(0, 0.5, ease.inOutCubic((u - 0.5) / 0.8))
    else if (u < 1.9) to = 0.5
    else if (u < 2.35) to = lerp(0.5, -0.55, ease.inOutCubic((u - 1.9) / 0.45))
    else if (u < 4.2) to = -0.55
    else to = lerp(-0.55, 0, ease.inOutCubic((u - 4.2) / 0.4))
    if (nerves < 0 && u < 1.9) {
      face.mood('calm')
      if (nerves > -1) milo.feel('grit')
      nerves = -1
    }
    hand.press(u > 0.4)
    if (u > 1.9 && u < HIT) {
      if (nerves <= 0) milo.feel('scream')
      face.mood('bad')
      nerves = 0.2
    }
    return to
  }
  /** The big bill needs its side of the lane: what really stands there waits out of sight. */
  function clear(on: boolean): void {
    for (const c of crates.values()) c.thing.object.visible = !on || c.rule.x > 0.3
    for (const p of prizes.values()) p.show(!on || p.rule.x > 0.3)
  }
  /** The bill the Hand has in mind, and what comes of it. */
  function bill(dt: number): void {
    const u = t % LAP, was = u - dt
    st.badge(Math.min(5, LAP + 1 - u))
    if (!huge && u > 0.3 && u < HIT) {
      huge = new Crate(kit, st, { id: -2, x: -0.55, z: 20, w: 1, hp: 9999, max: 9999 }, true)
      if (t > LAP) st.caption('PAY THE <b class="bad">BIG ONE!</b>')
    }
    if (was < 1.95 && u >= 1.95) mutter('other way. OTHER WAY', 0.9)
    clear(huge !== null && u < HIT)
    if (!huge) return
    huge.update(dt)
    huge.thing.object.scale.multiplyScalar(1.6)
    huge.thing.object.position.z = lerp(-20, -DEEP - 0.35, clamp((u - 0.3) / (HIT - 0.3), 0, 1))
    if (u < HIT) return
    huge.burst()
    huge = null
    milo.play('hit').feel('dizzy').bump(0.8)
    fx.impact([milo.object.position.x, 1.1, milo.object.position.z - 0.5], 0.7)
    rig.shake(0.7)
    rig.punch(0.6)
    duke.play('laugh')
    st.caption('<b class="bad">FAIL!</b>', 3)
    mutter('every. single. time.', 1.5)
    face.mood('bad')
    nerves = 1.2
  }

  function begin(): void {
    st.script([])
    go('run')
    hush = 0
    st.caption('')
    st.badge(null)
    st.hint('')
    huge?.leave()
    huge = null
    clear(false)
    arm(armed)
    // Off him.
    held = false
    hand.stand().poke(milo).knock(8, 7, -3)
    fx.impact([milo.object.position.x + 0.75, 1.35, milo.object.position.z + 0.4], 0.32)
    rig.shake(0.5)
    st.flash(0.4)
    mutter(met ? 'oh good. it’s you' : 'wait. who’s this?', 1.3)
    nerves = 0
    face.mood('calm')
    st.vignette(0.35)
    turn = PI
    t = 0
    duke.play('run').feel('evil')
    milo.play('run').feel('grit')
    rig.move(RUN, calm() ? 0.01 : 0.45)
  }

  /** The lane, as far as the Duke has got. */
  function build(run: Run): void {
    const upTo = beat === 'hook' ? 0 : run.z + chase - CLEAR
    const wall = run.blocks.findIndex((b) => b.ladder !== undefined && b.hp > 0)
    for (const [i, b] of run.blocks.entries()) {
      const due = b.ladder === undefined ? b.z < upTo : wall >= 0 && i <= wall + 1 && b.z < upTo
      if (!due || b.hp <= 0 || crates.has(b.id) || b.z < run.z - 1) continue
      crates.set(b.id, new Crate(kit, st, b, b.hp > power(run.tier) * TOUGH))
      // A few Nappers come with it, along the kerb: never in front of a number.
      if (b.ladder === undefined && i % 2 === 0) for (let k = 0; k < 3; k++) mob.add((i % 4 ? -1 : 1) * (3.05 + (k % 2) * 0.35), at(b.z) - 0.6 - k * 1.0, { scale: 0.86 })
    }
    for (const g of run.guns) if (g.z < upTo && !g.taken && !prizes.has(g.id) && g.z > run.z - 1) prizes.set(g.id, new Prize(kit, st, g))
  }

  /** Out of the lane once it is behind him. */
  function tidy(run: Run): void {
    for (const [id, c] of crates) if (c.rule.z < run.z - 4) {
      c.leave()
      crates.delete(id)
    }
    for (const [id, p] of prizes) if (p.rule.z < run.z - 3) {
      p.leave()
      prizes.delete(id)
    }
  }

  function events(run: Run, list: readonly RunEvent[]): void {
    for (const e of list) {
      switch (e.t) {
        case 'shot': {
          milo.shoot(muzzle)
          if (recoil <= 0 && beat !== 'upgrade') {
            recoil = 0.09
            kick = 0.08 + 0.025 * run.tier
            fx.muzzle(muzzle, 0.2 + 0.06 * run.tier)
            milo.bump(0.04 + 0.02 * run.tier)
            if (run.tier > 3) rig.shake(0.05)
          }
          break
        }
        case 'hit': {
          const c = crates.get(e.id)
          if (!c) break
          c.hit(c.rule.ladder === undefined ? 0.45 : 0.9)
          if (puff <= 0) {
            puff = 0.07
            const o = c.thing.object.position
            const px = c.rule.ladder === undefined ? o.x : x * WIDE
            fx.muzzle([px + (Math.sin(t * 40) * 0.3), 0.8 + 0.2 * Math.cos(t * 31), o.z + 0.75], 0.24 + 0.05 * run.tier)
            fx.chunks([px, 0.9, o.z + 0.7], { count: c.rule.ladder === undefined ? 2 : 4, speed: 4.5, size: 0.08 + 0.012 * run.tier, color: lookOf(run.tier).colors })
          }
          break
        }
        case 'break':
          broke(run, e)
          break
        case 'gun-up':
          prizes.get(e.id)?.better()
          break
        case 'equip':
          equip(run, e.tier, e.tier === MAX_TIER)
          break
        case 'spare':
          for (const [id, g] of prizes) if (id === e.id) {
            fx.coins([milo.object.position.x, 0.9, milo.object.position.z - 0.6], 8, milo.object)
            float(`+${short(e.value)}`, beside(), 0.3, 'gold', 0.7, true)
            g.leave()
            prizes.delete(id)
          }
          break
        case 'finish':
          go('ladder')
          rig.move(LADDER, calm() ? 0.01 : 0.7)
          rig.shake(0.5)
          shout('FINAL <b class="bad">NOTICE!</b>', 1.6)
          duke.play('loom')
          milo.feel('rage')
          break
        case 'won':
          win(run, e.mult)
          break
        case 'lost':
          lose(run)
          break
      }
    }
    for (const p of prizes.values()) if (list.some((e) => e.t === 'hit') || p.rule.charge > 0) p.hit()
  }

  /** Over the road at his shoulder: a number there is never on top of another one. */
  function beside(): V3 {
    const p = milo.object.position
    return [p.x + 1.2, 0.95, p.z - 0.5]
  }
  /** The number comes apart with the block it was on. */
  function tumble(text: string, p: V3, size: number): void {
    if (calm()) return
    for (const [i, ch] of [...text].slice(0, 4).entries()) {
      let d = digits.find((q) => q.age > 1)
      if (!d) {
        if (digits.length >= 6) return
        digits.push((d = { word: kit.word(st, '0', { size: 1, max: 1 }), v: new THREE.Vector3(), turn: new THREE.Vector3(), age: 0 }))
      }
      const u = i - (Math.min(4, text.length) - 1) / 2
      d.age = 0
      d.word.set(ch)
      d.word.object.visible = true
      d.word.object.rotation.set(0, 0, 0)
      d.word.object.scale.setScalar(size)
      d.word.object.position.set(p[0] + u * size * 0.8, p[1], p[2])
      d.v.set(u * 3 + Math.sin(t * 9 + i) * 1.5, 6 + (i % 2) * 1.6, -8)
      d.turn.set(5 + i * 2, u * 4, -u * 6)
    }
  }

  function broke(run: Run, e: RunEvent & { t: 'break' }): void {
    const c = crates.get(e.id), p: V3 = [e.x * WIDE, 1, at(e.z) - DEEP]
    c?.burst()
    crates.delete(e.id)
    tumble(short(e.value), [p[0], 1, p[2]], e.ladder === undefined ? 0.6 : 0.9)
    duke.play('hit')
    stumble = 1
    const close = e.ladder === undefined && e.z - run.z < 3.2
    pup.feel('joy')
    sulk = 0.9
    if (e.ladder !== undefined) {
      const last = e.ladder >= 6
      fx.coins([x * WIDE, 1.2, p[2] - 1], 14 + e.ladder * 2, milo.object)
      // Over his own head: the Duke's face and the next wall's number are both on the right.
      float(`×${e.ladder + 2}`, [milo.object.position.x - 0.1, 2.2, milo.object.position.z - 0.4], 0.62 + e.ladder * 0.03, last ? 'red' : 'gold', 1.1, true)
      rig.shake(0.35 + e.ladder * 0.05)
      rig.punch(0.6)
      duke.play('hit').feel(last ? 'panic' : 'rage').bump(0.3)
      return
    }
    fx.coins([p[0], 1, p[2] - 2], 7, milo.object)
    float(`+${short(e.value)}`, beside(), 0.3, 'gold', 0.7, true)
    rig.shake(close ? 0.6 : 0.3)
    duke.feel('rage')
    // Whoever stood behind it goes with it.
    for (const b of mob.bodies) if (!guards.includes(b) && b.mood === 'charge' && Math.hypot(b.x - p[0], b.z - p[2]) < 2.3) mob.launch(b, (b.x - p[0]) * 3 + Math.sin(b.phase) * 3, 6 + 2 * Math.cos(b.phase), -10)
    if (close) {
      slow(0.3, 0.5)
      rig.punch(0.8)
      st.lines(0.5, 0.4)
      shout('PHEW!', 0.9, 3)
      milo.feel('joy')
      face.mood('good')
      nerves = 0.9
    }
  }

  function equip(run: Run, tier: number, best: boolean): void {
    arm(tier)
    const p = milo.object.position
    for (const [id, g] of prizes) if (g.rule.taken) {
      g.leave()
      prizes.delete(id)
    }
    el.dataset.gun = String(tier)
    go('upgrade')
    t = 0
    milo.show(true).play('jump').feel(best ? 'want' : 'joy').bump(0.35)
    nerves = 1.5
    turn = 0.12 // round to show us, and back
    face.mood('good')
    slow(0.22, 0.6)
    st.flash(0.22)
    st.lines(0.7, 0.5)
    rig.punch(0.7)
    if (!calm() && run.z < run.length) rig.move(CLOSER[(tier - 2) % 3]!, 0.28, ease.outCubic)
    fx.ring([p.x, 0.06, p.z], 1.5, '#ff9a2f', true, 0.35)
    fx.chunks([p.x, 1.2, p.z - 1.2], { count: 12, speed: 4, size: 0.07, push: [0, 2, -9] })
    shout(`<b>${weapon(tier).name}!</b>`, 1.1, -4)
  }

  // The two endings.

  function win(run: Run, mult: number): void {
    go('win')
    t = 0
    const z = milo.object.position.z
    for (const p of prizes.values()) p.leave()
    prizes.clear()
    // The last wall goes too, whole or not: the shot that breaks it is the one that hits him.
    for (const c of crates.values()) c.burst()
    crates = new Map()
    fx.wreck([milo.object.position.x + 0.8, 1.2, z - 1.4], { color: ['#fff27a', '#ff9d00', '#ff2f78'], frame: '#ff2f78', count: 5, speed: 7, push: [1, 1, -5] })
    milo.play('shoot').feel('joy')
    st.caption(`<b>×${mult}!</b> GIVE HIM BACK!`, -4)
    hush = 0
    slow(0.3, 1.5)
    st.flash(0.5)
    st.lines(0.6, 1)
    rig.shake(0.8)
    // One in the stomach, and the hand opens.
    pup.object.getWorldPosition(v)
    const from = v.clone()
    duke.hold(null)
    st.scene.add(pup.object)
    pup.object.position.copy(from)
    pup.object.scale.setScalar(1.3)
    pup.play('jump').feel('joy')
    flight = { from, t: 0 }
    duke.play('hit').feel('scream', { cross: 0.8 }).bump(0.5)
    fx.impact([duke.object.position.x, 2.2, duke.object.position.z + 1.2], 1.1)
    fx.coins([duke.object.position.x, 1.2, duke.object.position.z + 1], 12)
    for (const b of mob.bodies) if (b.mood === 'charge') mob.launch(b)
    thrown = { t: 0, z: duke.object.position.z }
    rig.move({ at: [1.3, 2.3, 6.8], to: [0.9, 2.2, -4], fov: 58, roll: -0.05 }, calm() ? 0.01 : 0.5)
    st.script([
      // Never mind the gun: catch him.
      [0.3, () => {
        milo.arm(null).play('cheer').feel('want').look(pup.object)
        turn = PI - 0.7
      }],
      [1.0, () => {
        go('reunion')
        clearLane()
        mob.clear()
        guards = []
        st.flash(1)
        flight = thrown = null
        duke.object.rotation.set(0, 0, 0)
        rig.anchor.x = 0
        milo.object.position.set(0, 0, z)
        x = 0
        turn = 0
        milo.object.rotation.y = 0.1
        milo.arm(null).play('cheer', { fade: 0 }).feel('joy')
        milo.look(null)
        pup.object.position.set(0.95, 0, z + 0.35)
        pup.object.rotation.set(0, -0.3, 0)
        pup.object.scale.setScalar(1.2)
        pup.play('cheer').feel('joy')
        duke.object.position.set(1.95, 0, z - 4)
        duke.object.rotation.y = -0.25
        duke.object.scale.setScalar(0.68)
        duke.play('cry', { fade: 0 })
        // And the other one, flat on its back.
        hand.stand().object.scale.setScalar(1.6)
        hand.lie(0.3, z + 1.7, 1)
        mutter('we beat it. WE BEAT IT', 9)
        for (const [i, dx] of [-1.4, -2.2, 3.6, -3].entries()) mob.add(dx, z - 5.4 - (i % 2), { mood: 'flee' })
        st.caption('GOOD <b class="good">BOY!!</b>')
        st.vignette(0.3)
        rig.cut({ at: [0.35, 1.0, 4.9], to: [0.5, 1.55, 0], fov: 56, roll: 0.05 })
        if (!calm()) rig.move({ at: [0.45, 1.15, 4.4], to: [0.48, 1.5, 0], fov: 55, roll: -0.03 }, 2.2)
        fx.rain([0, 0, z - 0.5], 26)
        fx.coins([0.3, 0.8, z - 1.6], 24)
        float(`×${mult}`, [1.25, 2.95, z - 0.5], 0.62, 'gold', 9)
      }],
      [2.1, () => {
        fx.rain([0, 0, z - 0.5], 20)
        fx.coins([1.4, 0.6, z - 1.4], 14)
      }],
      [3.0, over],
    ])
    void run
  }

  function lose(run: Run): void {
    go('loss')
    t = 0
    const z = milo.object.position.z
    const hit = [...crates.values()].find((c) => c.rule.hp > 0 && c.rule.ladder === undefined && Math.abs(c.rule.z - run.z) < 0.6 && Math.abs(c.rule.x - run.x) < 0.5)
    const left = hit?.rule.hp ?? 1
    hit?.thing.hit(3)
    milo.play('fall').feel('scream').bump(0.6)
    slow(0.22, 0.6)
    st.flash(0.6)
    rig.shake(1)
    rig.punch(1)
    st.caption('<b class="bad">BONK!</b>', 4)
    fx.impact([milo.object.position.x, 0.75, z - 0.7], 0.34, ['#ffe23d', '#ffffff', '#ff5fb4'])
    duke.play('laugh')
    // From the side, on whichever side nothing stands in the way: we have to see his face.
    const taken = (s: number) => [...crates.values()].some((c) => c !== hit && Math.abs(c.rule.z - run.z) < 3 && (c.rule.x - run.x) * s > 0.3)
    const s = taken(1) && !taken(-1) ? -1 : !taken(1) && taken(-1) ? 1 : run.x > 0 ? 1 : -1
    for (const [id, c] of crates) if (c !== hit && (c.rule.x - run.x) * s > 0.3) {
      c.leave()
      crates.delete(id)
    }
    for (const g of prizes.values()) g.leave()
    prizes.clear()
    for (const b of mob.bodies) if (Math.abs(b.z - z) < 5 && (b.x - milo.object.position.x) * s > 0) b.mood = 'gone'
    rig.anchor.x = milo.object.position.x
    milo.object.rotation.set(0, PI - s * 0.95, 0)
    rig.cut({ at: [s * 5.2, 1.7, 0.6], to: [0, 1.35, 0.35], fov: 54, roll: s * 0.06 })
    st.script([
      [0.62, () => milo.feel('dizzy')],
      [1.05, () => {
        // Flat out, reaching, while the Duke enjoys it.
        go('floor')
        t = 0
        clearLane()
        mob.clear()
        guards = []
        st.flash(0.8)
        x = 0
        turn = 0
        rig.anchor.x = 0
        milo.arm(null)
        milo.object.position.set(-0.7, 0, z)
        milo.object.rotation.y = 0.8
        milo.play('crawl', { fade: 0 })
        duke.object.position.set(-0.75, 0, z - 5.4)
        duke.object.rotation.y = 0.15
        duke.object.scale.setScalar(0.95)
        duke.play('laugh', { fade: 0 })
        pup.feel('heartbreak')
        for (const dx of [-3, -2.2, 1.7, 2.6]) mob.add(dx, z - 4.6 + Math.abs(dx) * 0.3)
        st.caption('BYE, <b class="bad">DUMPLING!</b>', 2)
        st.vignette(0.8)
        rig.cut({ at: [0.1, 3.2, 5.2], to: [0.0, 0.95, -0.9], fov: 56 })
        if (!calm()) rig.move({ at: [0.5, 2.9, 4.7], to: [-0.05, 1.0, -0.9], fov: 55, roll: -0.04 }, 3)
        // And the block, with what was left of it.
        dropped = { word: String(left), t: -0.85, hit: false }
      }],
      [2.6, () => {
        duke.play('point').feel('joy')
        milo.bump(0.5)
      }],
      [3.2, () => duke.play('laugh').bump(0.4)],
      // The way ads go: back it comes.
      [3.6, () => {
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
  /** The last block, on its way to the back of his head. */
  let dropped: { word: string; t: number; hit: boolean } | null = null
  let tail: Crate | null = null

  function frame(run: Run, dt: number): void {
    t += dt
    recoil -= dt
    puff -= dt
    nerves -= dt
    sulk -= dt
    if (hush > 0 && (hush -= dt) <= 0) st.caption('')
    if (quiet > 0 && (quiet -= dt) <= 0) st.say('')
    const p = milo.object.position
    const live = beat === 'run' || beat === 'upgrade' || beat === 'ladder' || beat === 'demo' || beat === 'hook'

    if (live) {
      x = beat === 'demo' ? damp(x, lesson(), 14, dt) : beat === 'hook' ? 0 : t < 0.4 && run.time < 0.5 ? damp(x, run.x, 16, dt) : run.x
      if (beat === 'demo') bill(dt)
      const was = p.x
      p.set(x * WIDE + dodge(run, dt), 0, at(run.z) + kick)
      kick *= Math.exp(-dt * 16)
      // He leans into it, and looks where he is thrown.
      const side = dt > 0 ? clamp((p.x - was) / dt / 9, -1, 1) : 0
      milo.object.rotation.y = damp(milo.object.rotation.y, turn - side * 0.55, 13, dt)
      milo.object.rotation.z = damp(milo.object.rotation.z, side * 0.3 + shove * 0.25, 12, dt)
      milo.object.rotation.x = beat === 'run' || beat === 'ladder' ? -0.09 : 0
      // It lags a swerve a little, but never so far that he leaves the picture.
      const mid = p.x * (beat === 'ladder' || beat === 'upgrade' ? 1 : 0.88)
      rig.anchor.x = clamp(damp(rig.anchor.x, mid, 11, dt), mid - 0.55, mid + 0.55)
      rig.anchor.z = p.z
      if (beat === 'upgrade' && t > 0.24) {
        const late = run.z >= run.length
        turn = PI
        milo.show(false)
        go(late ? 'ladder' : 'run')
        rig.move(late ? LADDER : RUN, calm() ? 0.01 : 0.55)
      }
      build(run)
      tidy(run)
      act(run)
      lead(run, dt)
      nappers(run, dt)
      shots(run)
    }
    if (held) hand.poke(milo, beat === 'demo' ? 1.9 : 2.3)
    for (const c of crates.values()) c.update(dt, live && c.rule.z < run.z - 0.4)
    for (const g of prizes.values()) g.update(dt, g.rule.tier >= run.tier, g.rule.z - run.z)
    for (const d of digits) {
      d.age += dt
      const o = d.word.object
      if (!(o.visible = d.age < 1)) continue
      d.v.y -= 17 * dt
      o.position.addScaledVector(d.v, dt)
      if (o.position.y < 0.3) {
        o.position.y = 0.3
        d.v.set(d.v.x * 0.6, Math.abs(d.v.y) * 0.4, d.v.z * 0.6)
        d.turn.multiplyScalar(0.5)
      }
      o.rotation.set(o.rotation.x + d.turn.x * dt, o.rotation.y + d.turn.y * dt, o.rotation.z + d.turn.z * dt)
    }
    for (const w of words) {
      if (w.age >= w.life) continue
      w.age += dt
      const u = w.age / w.life, held = w.life > 5
      w.word.object.visible = u < 1
      w.word.object.position.set(w.at.x, w.at.y + (held ? 0 : (w.ride ? 0.5 : 0.9) * ease.outCubic(u)), w.at.z)
      if (w.ride) w.word.object.position.add(p)
      w.word.object.scale.setScalar(w.size * (held ? 1 + 0.04 * Math.sin(t * 7) : u > 0.75 ? (1 - u) * 4 : 1))
      w.word.face(rig.camera, 0.1)
      inside(w.word.object)
    }
    if (thrown) {
      // Off his feet and away down the lane.
      thrown.t += dt
      const o = duke.object, u = thrown.t
      o.position.z = thrown.z - 9 * u
      o.position.y = Math.max(0, 6.5 * u - 6 * u * u)
      o.rotation.set(-1.1 * ease.outCubic(clamp(u, 0, 1)), 0, 0.5 * u)
    }
    if (beat === 'win') milo.object.rotation.y = damp(milo.object.rotation.y, turn, 9, dt)
    if (beat === 'win' && flight) {
      flight.t += dt
      const u = clamp(flight.t / 1.0, 0, 1), o = pup.object
      o.position.set(lerp(flight.from.x, p.x + 0.7, u), lerp(flight.from.y, 1.3, u) + 2.2 * 4 * u * (1 - u) * 0.6, lerp(flight.from.z, p.z - 0.3, u))
      o.rotation.set(0.2, 0, 0.5 * Math.sin(flight.t * 7))
      pup.headAt(v).setY(v.y - 0.25).sub(rig.camera.position).multiplyScalar(1.14).add(rig.camera.position)
      fx.star(v.x, v.y, v.z, 1.15, '#ffd23f')
    }
    if ((beat === 'loss' && t > 0.45) || (beat === 'floor' && dropped?.hit)) stars()
    if (beat === 'floor') floor(run, dt)
  }

  /** A number worth shouting is worth reading: back from the edge of the picture, all of it. */
  const near = new THREE.Vector3(), wide = new THREE.Vector3(), box = new THREE.Box3()
  function inside(o: THREE.Object3D): void {
    o.updateWorldMatrix(true, true)
    box.setFromObject(o)
    if (box.isEmpty()) return
    const cam = rig.camera
    near.copy(o.position).project(cam)
    const half = Math.abs(wide.copy(o.position).addScaledVector(side.setFromMatrixColumn(cam.matrixWorld, 0), (box.max.x - box.min.x) / 2).project(cam).x - near.x)
    const room = Math.max(0, 0.94 - half), x = clamp(near.x, -room, room)
    if (x === near.x || near.z > 1) return
    near.x = x
    o.position.copy(near.unproject(cam))
  }
  const side = new THREE.Vector3()

  let kick = 0, stumble = 0
  /** A block going by takes up room: it shoulders him aside, and he sends it over. */
  function dodge(run: Run, dt: number): number {
    let to = 0
    for (const c of crates.values()) {
      const b = c.rule, dz = b.z + DEEP / 2 - run.z, dx = (run.x - b.x) * WIDE
      if (b.ladder !== undefined || b.hp <= 0 || dz > 1.1 || dz < -1.5 || Math.abs(dx) > 1.5) continue
      // Dead ahead is no near miss: that one stays put, and hurts.
      if (b.z > run.z && Math.abs(dx) < 0.95) continue
      const way = dx < 0 ? -1 : 1
      to = way * (1.5 - Math.abs(dx))
      if (dz < 0.7) c.shove(-way)
    }
    return (shove = damp(shove, to, to ? 24 : 7, dt))
  }

  /** What Milo makes of it. We are behind him, so he tells us over his shoulder. */
  function act(run: Run): void {
    if (beat === 'hook' || beat === 'demo') return void milo.look(beat === 'demo' ? duke.object : null)
    const ahead = [...crates.values()].filter((c) => c.rule.ladder === undefined && Math.abs(c.rule.x - run.x) < 0.33 && c.rule.z > run.z).sort((a, b) => a.rule.z - b.rule.z)[0]
    const gap = ahead ? ahead.rule.z - run.z : 99
    if (ahead && gap < 7 && ahead.rule.hp > power(run.tier) * (gap / run.speed) * 0.8 && nerves <= 0) {
      milo.feel('scream')
      nerves = 0.35
      face.mood('bad')
    } else if (nerves <= 0) {
      nerves = 0.3
      // Not one face for the whole road.
      const mood = Math.floor(st.time / 1.7) % 4
      milo.feel(mood === 1 ? 'joy' : mood === 3 ? 'want' : 'grit')
      face.mood('calm')
    }
    // Close enough to feel the draught.
    for (const c of crates.values()) if (c.rule.ladder === undefined && c.rule.z <= run.z && c.rule.z > passed) {
      passed = c.rule.z
      if (Math.abs(c.rule.x - run.x) > 0.47) continue
      shout('TOO <b class="bad">CLOSE!</b>', 0.9, 3)
      slow(0.3, 0.4)
      rig.punch(0.7)
      rig.shake(0.35)
      fx.wreck([c.rule.x * WIDE, 0.7, at(c.rule.z)], { count: 2, speed: 4, size: 0.13 })
      milo.feel('panic').bump(0.4)
      fx.burst([milo.object.position.x, 1.6, milo.object.position.z], { count: 8, color: '#8fe0ff', size: 0.06, speed: 3 })
      face.mood('bad')
      nerves = 0.9
    }
    // The trick of the game, said once, when there is something to do it to.
    if (!taught && beat === 'run' && [...prizes.values()].some((g) => g.rule.z - run.z < 9 && g.rule.z > run.z + 3)) {
      taught = true
      shout('SHOOT IT <b class="good">FIRST!</b>', 1.3)
    }
    for (const c of crates.values()) c.tough(c.rule.hp > power(run.tier) * (c.rule.hp < c.rule.max ? TOUGH * 0.6 : TOUGH))
    for (const c of crates.values()) if (c.rule.ladder !== undefined) c.clearOf(milo.object.position.x)
    const prize = [...prizes.values()].find((g) => g.rule.tier > run.tier && g.rule.z > run.z && g.rule.z < run.z + 12)
    if (beat === 'upgrade') milo.look(rig.camera)
    else if (prize && beat === 'run') {
      eye.position.set(prize.stand.object.position.x + 0.5, 1.2, prize.stand.object.position.z)
      milo.look(eye)
    } else milo.look(null)
  }

  /** The Duke, ahead of everything, dropping it. */
  function lead(run: Run, dt: number): void {
    const o = duke.object
    const wall = run.blocks.find((b) => b.ladder !== undefined && b.hp > 0)
    if (beat === 'hook') {
      o.position.set(-1.05, 0, -chase)
      o.rotation.y = 0
      place()
      return
    }
    let want = LEAD, big = 1.35, to = 1.1 * Math.sin(st.time * 0.8)
    if (run.z >= run.length - 9) {
      // Backs to the wall: he stands behind the second one, and hops back as they go.
      const z = wall ? Math.min(wall.z + 3.5, run.length + 8 + 8 * 3.5) + 3.1 : run.z + 9
      want = Math.min(LEAD, z - run.z)
      big = 1.15
      to = 0.1
    }
    chase = damp(chase, want, beat === 'demo' ? 5 : run.z >= run.length ? 7 : 3, dt)
    dukeX = damp(dukeX, to, 3, dt)
    o.position.set(dukeX, 0, at(run.z) - chase)
    // He runs from Milo, looking back over his shoulder; now and then he turns to enjoy it.
    stumble *= Math.exp(-dt * 2.6)
    if (beat === 'run' || beat === 'upgrade' || beat === 'demo') {
      const at = Math.floor(st.time / 1.5) % 6, taunt = at === 1 ? 'laugh' : at === 3 ? 'loom' : at === 5 ? 'point' : null
      if (duke.playing !== 'hit' && duke.playing !== (taunt ?? 'run')) duke.play(taunt ?? 'run').feel(at === 3 ? 'rage' : 'evil')
      o.rotation.y = damp(o.rotation.y, taunt ? 0 : -0.45, 7, dt)
    } else o.rotation.y = damp(o.rotation.y, 0.12 * Math.sin(st.time * 1.3), 7, dt)
    duke.look(milo.object)
    o.rotation.z = 0.22 * stumble * Math.sin(st.time * 13)
    // A light of their own, so that a small picture still finds them.
    fx.glow(o.position.x, 2.9 * o.scale.x, o.position.z - 1.6, 4.2 * o.scale.x, '#fff2c8', beat === 'upgrade' ? 0.08 : 0.24)
    o.scale.setScalar(damp(o.scale.x, big, 4, dt))
    if (sulk <= 0 && sulk > -0.1) {
      sulk = -1
      duke.feel(beat === 'ladder' ? 'rage' : 'evil')
      pup.feel('heartbreak')
    }
    place()
  }
  function place(): void {
    const o = duke.object.position, tight = beat === 'hook' ? 1 : 1.25
    for (const [i, b] of guards.entries()) {
      if (b.mood !== 'charge') continue
      const s = i % 2 ? 1 : -1
      b.x = o.x * 0.5 + s * tight * (1.35 + Math.floor(i / 2) * 0.62)
      b.z = o.z + (beat === 'hook' ? 1.6 : 0.4) - (i % 3) * 0.8
    }
  }

  function nappers(run: Run, dt: number): void {
    const p = milo.object.position
    for (const b of mob.bodies) {
      if (b.mood !== 'charge' || guards.includes(b)) continue
      const near = p.z - b.z
      if (beat !== 'demo') b.z += 1.9 * dt
      // Close enough: with a big gun coming they think again; otherwise they go for him.
      if (near > -0.4 && near < 5.5 && beat !== 'demo') {
        const s = b.x > p.x ? 1 : -1
        if (run.tier >= 5 && Math.sin(b.phase * 7) > 0) {
          mob.launch(b, s * 3.5, 6, -7)
          continue
        }
        b.yaw = damp(b.yaw, Math.atan2(p.x - b.x, Math.max(0.6, near)), 9, dt)
        if (near < 3.2) {
          // Head first, and short.
          fx.burst([b.x, 0.15, b.z], { count: 3, color: '#e6d2ff', size: 0.04, speed: 2 })
          mob.launch(b, -s * Math.min(4.5, Math.max(1, Math.abs(b.x - p.x) - 0.9) * 2.4), 4.2, -run.speed * 0.45)
          continue
        }
      }
      if (b.z > p.z + 6) b.mood = 'gone'
      else if (Math.abs(b.x - p.x) < 0.75 && Math.abs(b.z - p.z) < 0.8) {
        // Bowled over.
        mob.launch(b, (b.x > p.x ? 1 : -1) * 6, 6, -11)
        rig.shake(0.2)
      } else for (const s of run.bullets) if (Math.abs(s.x * WIDE - b.x) < 0.5 && Math.abs(at(s.z) - b.z) < 0.5) {
        if (Math.sin(b.phase * 9) > 0) mob.splat(b, fx)
        else mob.launch(b, (b.x > 0 ? 1 : -1) * (3 + Math.abs(Math.sin(b.phase * 5)) * 3), 6 + Math.abs(Math.sin(b.phase * 3)) * 3, -12)
        break
      }
    }
  }

  function shots(run: Run): void {
    if (run.phase !== 'running') return
    for (const [i, b] of run.bullets.entries()) {
      const look = lookOf(b.tier), u = clamp((b.z - b.from - 0.3) / 5, 0, 1)
      fx.ball(lerp(muzzle.x + (b.x - x) * WIDE * 0.5, b.x * WIDE, u), lerp(muzzle.y, 0.8, u), Math.min(at(b.z) - 0.5, muzzle.z), look.ball, look.colors[(Math.floor(b.from * 7) + i) % look.colors.length]!)
    }
  }

  function stars(): void {
    const h = milo.headAt(v)
    for (let i = 0; i < 5; i++) {
      const a = t * 4 + (i * PI * 2) / 5
      fx.star(h.x + Math.cos(a) * 0.75, h.y + 0.55 + 0.1 * Math.sin(a * 2), h.z + Math.sin(a) * 0.45, 0.13)
    }
  }

  function floor(run: Run, dt: number): void {
    const p = milo.object.position
    if (puff <= 0) {
      puff = 0.14
      fx.tears(milo.headAt(v), 1, 0.3)
    }
    if (!dropped) return
    dropped.t += dt
    if (dropped.t > 0 && !tail) {
      const n = Number(dropped.word)
      tail = new Crate(kit, st, { id: -1, x: 0, z: 0, w: 1, hp: n, max: Math.max(n, 1) * 1.6 }, true)
      crates.set(-1, tail)
      tail.hit(0)
    }
    if (tail) {
      const o = tail.thing.object.position
      o.x = p.x + 0.8
      o.z = p.z - 1.2
      if (tail.down) o.y = 0.62
      if (tail.down && !dropped.hit) {
        dropped.hit = true
        milo.feel('dizzy').bump(0.9)
        rig.shake(0.7)
        fx.impact([p.x, 1.3, p.z - 0.3], 0.7, ['#ffe23d', '#ffffff'])
        mutter('ow.', 1.2)
      }
    }
    void run
  }

  return {
    reset(run, again) {
      dropped = tail = null
      delete el.dataset.gun
      reset(run, again)
    },
    begin,
    events,
    frame,
  }
}
