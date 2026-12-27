// Pin Panic, the rules: no picture, no clock, and no chance outside the level's own number. Dinner, lava
// and water are a few hundred small round bodies that fall, pile up and run (positions first, speeds
// after: it never blows up). Pulling a pin slides it out of the rock. The same pulls at the same steps
// give the same bits everywhere, so this file and field.ts use only + - * / and square roots.

import { rng } from '../rng.ts'
import { carve, type Field, HALF, inside, probe, type Pt, type Spot } from './field.ts'

export const STEP = 1 / 60
const SUBS = 3, H = STEP / SUBS, TURNS = 3
const GRAVITY = 17, FASTEST = 11

/** What a body is. Dinner that lava has touched is `CHAR`; water on lava leaves `STONE`. */
export const FOOD = 0, LAVA = 1, WATER = 2, STONE = 3, CHAR = 4, GONE = -1
export type Kind = typeof FOOD | typeof LAVA | typeof WATER | typeof STONE | typeof CHAR | typeof GONE
const SIZE = [0.25, 0.115, 0.115, 0.125, 0.2]
/** How easily each is pushed: dinner floats, stone does not. */
const GIVE = [1.1, 1, 1, 0.4, 1.4]
const solid = (k: number): boolean => k === FOOD || k === STONE || k === CHAR

/** One drop of water turns this many of lava: what it touches, and what that touches. */
const CHILL = 2, CREEP = 4
/** Steps until a drop of lava that has strayed from the rest is a pebble. */
const ALONE = 22
/** Steps until burnt dinner has burnt away. */
const ASHES = 40
/** This many drops of lava are too many for Milo. A Napper is made of jam: this many steps with one on him do it. */
export const SCALD = 4
const PIN = 0.12
/** How far Milo reaches for dinner. */
const REACH = 0.22
/** Milo: a pill this wide, this high, on his own two feet. */
export const MILO = { r: 0.5, low: 0.5, high: 1.5 } as const
export const NAPPER = 0.46

export interface PinDef {
  id: string
  /** Where its ring is, over the rock, and where its point is. It leaves the way of the ring. */
  ring: Pt
  tip: Pt
}
export interface Fill {
  kind: typeof FOOD | typeof LAVA | typeof WATER
  /** Poured in from the bottom of this shape, as far as it goes. */
  into: readonly Pt[]
  n: number
}
/** Pull this pin, once everything is still, or this many seconds after the last one. */
export type Pull = readonly [pin: string, after?: number]
export interface Level {
  /** What it teaches or mixes, for whoever reads the list. */
  idea: string
  rooms: readonly (readonly Pt[])[]
  rocks?: readonly (readonly Pt[])[]
  pins: readonly PinDef[]
  fills: readonly Fill[]
  /** Nappers, asleep where they stand, until something lands on them or they do. */
  nappers?: readonly Pt[]
  /** Where Milo's feet are. */
  milo: Pt
  /** How much of dinner is a dinner, 0 to 1. */
  need?: number
  solve: readonly Pull[]
  /** The other orders that work, if everything is let settle in between. There are no more than these. */
  also?: readonly (readonly string[])[]
  /** How many pieces of dinner `solve` gets him: near that is three stars. */
  par: number
  /** What the Hand pulls. */
  wrong: readonly string[]
}

export interface Pin extends PinDef {
  /** Its length, and which way it leaves. */
  length: number
  ux: number
  uy: number
  /** How far it is out, and how fast. */
  out: number
  speed: number
  state: 'in' | 'moving' | 'gone'
}
export interface Napper {
  x: number
  y: number
  px: number
  py: number
  vx: number
  vy: number
  state: 'asleep' | 'awake' | 'gone'
  ate: number
  burnt: number
  /** Something holds him up. */
  stands: boolean
}
export type Why = 'lava' | 'napper' | 'burnt' | 'eaten' | 'stuck'
export type PinEvent =
  | { t: 'pull' | 'out'; pin: string }
  | { t: 'bite'; i: number; x: number; y: number }
  | { t: 'hiss' | 'char'; i: number; x: number; y: number }
  | { t: 'ouch'; x: number; y: number; n: number }
  | { t: 'wake' | 'pop'; who: number; x: number; y: number }
  | { t: 'steal'; who: number; i: number; x: number; y: number }
  | { t: 'enough' }
  | { t: 'won'; stars: 1 | 2 | 3 }
  | { t: 'lost'; why: Why }

export interface Run {
  readonly level: Level
  readonly field: Field
  readonly pins: Pin[]
  readonly nappers: Napper[]
  /** Bodies, by number. Those that are `GONE` keep their place in the list. */
  n: number
  readonly kind: Int8Array
  readonly x: Float64Array
  readonly y: Float64Array
  readonly vx: Float64Array
  readonly vy: Float64Array
  readonly r: Float64Array
  /** For stone: how much more it can turn. */
  readonly chill: Int8Array
  /** Steps since it became what it is. */
  readonly age: Int32Array
  /** For lava: steps since it touched other lava. */
  readonly alone: Int32Array
  readonly px: Float64Array
  readonly py: Float64Array
  steps: number
  phase: 'running' | 'won' | 'lost'
  /** Pieces of dinner: there were, he needs, and he has had. */
  dinner: number
  need: number
  eaten: number
  scalds: number
  /** Pins pulled so far, in order. */
  pulled: string[]
  /** One was pulled before the last one had settled, so what comes of it is anybody's guess. */
  hasty: boolean
  /** Steps for which nothing much has moved. */
  still: number
  sinceBite: number
  /** The step at which he had enough, or -1. */
  enough: number
  pairs: Int32Array
}

/** The rooms of a level, measured once: every try is in the same cave. */
const caves = new WeakMap<Level, Field>()
export function cave(level: Level): Field {
  let f = caves.get(level)
  if (!f) caves.set(level, (f = carve(level.rooms, level.rocks)))
  return f
}

const spot: Spot = { d: 0, nx: 0, ny: 1 }

export function newRun(level: Level): Run {
  const field = cave(level), max = level.fills.reduce((n, f) => n + f.n, 0), rnd = rng(level.fills.length * 977 + max)
  const run: Run = {
    level, field,
    pins: level.pins.map((p) => {
      const dx = p.ring[0] - p.tip[0], dy = p.ring[1] - p.tip[1], length = Math.sqrt(dx * dx + dy * dy)
      return { ...p, length, ux: dx / length, uy: dy / length, out: 0, speed: 0, state: 'in' }
    }),
    nappers: (level.nappers ?? []).map(([x, y]) => ({ x, y: y + NAPPER, px: x, py: y + NAPPER, vx: 0, vy: 0, state: 'asleep', ate: 0, burnt: 0, stands: true })),
    n: 0,
    kind: new Int8Array(max), x: new Float64Array(max), y: new Float64Array(max), vx: new Float64Array(max), vy: new Float64Array(max),
    r: new Float64Array(max), chill: new Int8Array(max), age: new Int32Array(max), alone: new Int32Array(max), px: new Float64Array(max), py: new Float64Array(max),
    steps: 0, phase: 'running', dinner: 0, need: 0, eaten: 0, scalds: 0, pulled: [], hasty: false, still: 0, sinceBite: 0, enough: -1,
    pairs: new Int32Array(max * 24),
  }
  for (const f of level.fills) {
    const size = SIZE[f.kind]!, gap = size * 2.06, xs = f.into.map((p) => p[0]), ys = f.into.map((p) => p[1])
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    // From the wall inwards, so that a level in a mirror is filled in a mirror.
    const from = x0 + x1 < 0 ? x0 : x1, way = from === x0 ? 1 : -1
    let left = f.n
    for (let row = 0; left > 0 && y0 + size + row * gap * 0.87 < y1; row++) for (let q = 0; left > 0; q++) {
      const x = from + way * (size + q * gap + (row % 2) * size), y = y0 + size + row * gap * 0.87
      if (x < x0 + size * 0.5 || x > x1 - size * 0.5) break
      const r = size * (0.92 + 0.16 * rnd())
      if (inside(f.into, x, y) < size * 0.5 || probe(field, x, y, spot).d < r) continue
      if (run.pins.some((p) => toPin(p, x, y, spot) < r)) continue
      const i = run.n++
      run.kind[i] = f.kind
      run.x[i] = x + (rnd() - 0.5) * 0.02
      run.y[i] = y
      run.r[i] = r
      left--
      if (f.kind === FOOD) run.dinner++
    }
    if (left > 0) throw new Error(`"${level.idea}": no room for ${left} of ${f.n} bodies of kind ${f.kind}`)
  }
  run.need = Math.ceil(run.dinner * (level.need ?? 0.6))
  // Everything comes to rest before anybody looks.
  for (let i = 0; i < 100; i++) move(run)
  run.steps = run.still = 0
  run.age.fill(0)
  return run
}

/** From a pin's edge to a place; the way out of it goes to `out`. */
function toPin(p: Pin, x: number, y: number, out: Spot): number {
  if (p.state === 'gone') return FAR_OUT
  const off = (x - p.tip[0]) * p.uy - (y - p.tip[1]) * p.ux
  if (off > 1 || off < -1) return FAR_OUT
  const ax = p.tip[0] + p.ux * p.out, ay = p.tip[1] + p.uy * p.out
  const t = Math.max(0, Math.min(p.length, (x - ax) * p.ux + (y - ay) * p.uy))
  const dx = x - ax - p.ux * t, dy = y - ay - p.uy * t, d = Math.sqrt(dx * dx + dy * dy)
  if (d > 1e-9) {
    out.nx = dx / d
    out.ny = dy / d
  } else {
    out.nx = 0
    out.ny = 1
  }
  return d - PIN
}
const FAR_OUT = 99

/** Start a pin on its way out. False if it is not there to be pulled. */
export function pull(run: Run, id: string): boolean {
  const p = run.pins.find((q) => q.id === id)
  if (!p || p.state !== 'in' || run.phase !== 'running') return false
  p.state = 'moving'
  if (run.pulled.length && !quiet(run)) run.hasty = true
  run.pulled.push(id)
  run.still = 0
  return true
}

const CELLS = 0.56, GW = Math.ceil((HALF * 2) / CELLS) + 2, GH = 22
const head = new Int32Array(GW * GH), next = new Int32Array(4096)
const cellOf = (x: number, y: number): number =>
  Math.max(0, Math.min(GW - 1, Math.floor((x + HALF) / CELLS) + 1)) + GW * Math.max(0, Math.min(GH - 1, Math.floor(y / CELLS) + 1))

/** One step of falling, bumping and running, with no regard for what anything is. */
function move(run: Run): void {
  const { kind, x, y, vx, vy, r, px, py, pins, nappers } = run
  for (const p of pins) {
    if (p.state !== 'moving') continue
    // It sticks for a moment, then comes with weight.
    p.speed = Math.min(15, p.speed + (p.out < 0.12 ? 5 : 46) * STEP)
    p.out += p.speed * STEP
    if (p.out > p.length + 1.2) p.state = 'gone'
  }
  for (let s = 0; s < SUBS; s++) {
    for (let i = 0; i < run.n; i++) {
      if (kind[i] === GONE) continue
      vy[i]! -= GRAVITY * H
      const v2 = vx[i]! * vx[i]! + vy[i]! * vy[i]!
      if (v2 > FASTEST * FASTEST) {
        const k = FASTEST / Math.sqrt(v2)
        vx[i]! *= k
        vy[i]! *= k
      }
      px[i] = x[i]!
      py[i] = y[i]!
      x[i]! += vx[i]! * H
      y[i]! += vy[i]! * H
    }
    for (const b of nappers) {
      if (b.state === 'gone') continue
      b.vy = Math.max(-FASTEST, b.vy - GRAVITY * H)
      b.px = b.x
      b.py = b.y
      b.x += b.vx * H
      b.y += b.vy * H
      b.stands = false
    }
    const count = neighbours(run)
    for (let turn = 0; turn < TURNS; turn++) {
      for (let q = 0; q < count; q += 2) {
        const i = run.pairs[q]!, j = run.pairs[q + 1]!, dx = x[j]! - x[i]!, dy = y[j]! - y[i]!, want = r[i]! + r[j]!, d2 = dx * dx + dy * dy
        if (d2 >= want * want || d2 < 1e-12) continue
        const d = Math.sqrt(d2), a = GIVE[kind[i]!]!, b = GIVE[kind[j]!]!, k = (want - d) / (d * (a + b))
        x[i]! -= dx * k * a
        y[i]! -= dy * k * a
        x[j]! += dx * k * b
        y[j]! += dy * k * b
      }
      for (const b of nappers) if (b.state !== 'gone') shove(run, b)
      for (let i = 0; i < run.n; i++) if (kind[i] !== GONE) contain(run, i)
    }
    for (let i = 0; i < run.n; i++) {
      if (kind[i] === GONE) continue
      vx[i] = (x[i]! - px[i]!) / H
      vy[i] = (y[i]! - py[i]!) / H
      if (!solid(kind[i]!)) continue
      // What is solid rubs, and comes to rest.
      const rub = kind[i] === STONE ? 0.94 : 0.9985
      vx[i]! *= rub
      if (vy[i]! > 0) vy[i]! *= 0.9
    }
    // Stones hold on to each other.
    for (let q = 0; q < count; q += 2) {
      const i = run.pairs[q]!, j = run.pairs[q + 1]!
      if (kind[i] !== STONE || kind[j] !== STONE) continue
      const dx = x[j]! - x[i]!, dy = y[j]! - y[i]!, want = (r[i]! + r[j]!) * 1.04
      if (dx * dx + dy * dy > want * want) continue
      const mx = (vx[i]! + vx[j]!) / 2, my = (vy[i]! + vy[j]!) / 2
      vx[i]! += (mx - vx[i]!) * 0.5
      vx[j]! += (mx - vx[j]!) * 0.5
      vy[i]! += (my - vy[i]!) * 0.5
      vy[j]! += (my - vy[j]!) * 0.5
    }
    for (const b of nappers) {
      if (b.state === 'gone') continue
      b.vx = ((b.x - b.px) / H) * (b.stands ? 0.9 : 0.999)
      b.vy = (b.y - b.py) / H
    }
  }
}

/** Every two bodies that may touch this step, once each and always in the same order. */
function neighbours(run: Run): number {
  const { kind, x, y, r } = run
  head.fill(-1)
  let m = 0
  for (let i = 0; i < run.n; i++) {
    if (kind[i] === GONE) continue
    const c = cellOf(x[i]!, y[i]!)
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const at = c + a + b * GW
      if (at < 0 || at >= head.length) continue
      for (let j = head[at]!; j >= 0; j = next[j]!) {
        const dx = x[i]! - x[j]!, dy = y[i]! - y[j]!, near = r[i]! + r[j]! + 0.04
        if (dx * dx + dy * dy < near * near && m < run.pairs.length) {
          run.pairs[m++] = j
          run.pairs[m++] = i
        }
      }
    }
    next[i] = head[c]!
    head[c] = i
  }
  return m
}

/** Out of the rock, off the pins, off Milo. */
function contain(run: Run, i: number): void {
  const { pins } = run, size = run.r[i]!, k = run.kind[i]!, rough = k === STONE ? 0.05 : solid(k) ? 0.003 : 0
  for (let q = 0; q < pins.length; q++) {
    const d = toPin(pins[q]!, run.x[i]!, run.y[i]!, spot)
    if (d < size) out(run, i, size - d, rough)
  }
  if (run.y[i]! < run.level.milo[1] + MILO.high + MILO.r + size) {
    const m = toMilo(run, run.x[i]!, run.y[i]!)
    if (m < size) out(run, i, size - m, rough)
  }
  if (probe(run.field, run.x[i]!, run.y[i]!, spot).d < size) out(run, i, size - spot.d, rough)
}

/** Push a body out along `spot`, and rub what it slid along it. */
function out(run: Run, i: number, by: number, rough: number): void {
  const { x, y } = run
  x[i]! += spot.nx * by
  y[i]! += spot.ny * by
  if (!rough) return
  const tx = -spot.ny, ty = spot.nx, slip = (x[i]! - run.px[i]!) * tx + (y[i]! - run.py[i]!) * ty
  x[i]! -= slip * tx * rough
  y[i]! -= slip * ty * rough
}

function toMilo(run: Run, x: number, y: number): number {
  const [mx, floor] = run.level.milo, dx = x - mx, up = Math.max(floor + MILO.low, Math.min(floor + MILO.high, y)), dy = y - up, d = Math.sqrt(dx * dx + dy * dy)
  if (d > 1e-9) {
    spot.nx = dx / d
    spot.ny = dy / d
  } else {
    spot.nx = 0
    spot.ny = 1
  }
  return d - MILO.r
}

/** A Napper among the rest: he is heavy, so mostly it is they who move. */
function shove(run: Run, b: Napper): void {
  const { kind, x, y, r } = run
  for (let i = 0; i < run.n; i++) {
    if (kind[i] === GONE) continue
    const dx = x[i]! - b.x, dy = y[i]! - b.y, want = NAPPER + r[i]!, d2 = dx * dx + dy * dy
    if (d2 >= want * want || d2 < 1e-12) continue
    const d = Math.sqrt(d2), k = (want - d) / d, he = kind[i] === STONE ? 0.3 : 0.04
    x[i]! += dx * k * (1 - he)
    y[i]! += dy * k * (1 - he)
    b.x -= dx * k * he
    b.y -= dy * k * he
    if (dy < -0.3 * want && kind[i] === STONE) b.stands = true
  }
  const away = (d: number): void => {
    if (d >= NAPPER) return
    b.x += spot.nx * (NAPPER - d)
    b.y += spot.ny * (NAPPER - d)
    if (spot.ny > 0.5) b.stands = true
  }
  for (const p of run.pins) away(toPin(p, b.x, b.y, spot))
  away(probe(run.field, b.x, b.y, spot).d)
}

/** One step of the whole game: everything moves, then what touches what matters. */
export function step(run: Run): PinEvent[] {
  const events: PinEvent[] = []
  if (run.phase !== 'running') {
    move(run)
    run.steps++
    return events
  }
  const { kind, x, y, r, age } = run, before = run.pins.map((p) => p.state)
  for (const p of run.pins) if (p.state === 'moving' && p.out === 0) events.push({ t: 'pull', pin: p.id })
  move(run)
  run.steps++
  run.sinceBite++
  for (const [i, p] of run.pins.entries()) if (p.state === 'gone' && before[i] !== 'gone') events.push({ t: 'out', pin: p.id })
  for (let i = 0; i < run.n; i++) age[i]!++
  touch(run, events)
  nap(run, events)
  milo(run, events)
  settle(run)
  judge(run, events)
  return events
}

const turnTo = (run: Run, i: number, to: Kind): void => {
  run.kind[i] = to
  run.age[i] = 0
  if (to !== GONE) run.r[i] = SIZE[to]! * (run.r[i]! / SIZE[to === CHAR ? FOOD : LAVA]!)
}

/** Lava with water, lava with dinner, and cold stone with more lava. */
function touch(run: Run, events: PinEvent[]): void {
  const { kind, x, y, r, chill, age, alone } = run, m = neighbours(run)
  for (let i = 0; i < run.n; i++) if (kind[i] === LAVA && ++alone[i]! > ALONE) {
    turnTo(run, i, STONE)
    chill[i] = 0
    events.push({ t: 'hiss', i, x: x[i]!, y: y[i]! })
  }
  for (let q = 0; q < m; q += 2) {
    let i = run.pairs[q]!, j = run.pairs[q + 1]!
    if (kind[i] !== LAVA && kind[j] !== LAVA) continue
    if (kind[i] === kind[j]) {
      alone[i] = alone[j] = 0
      continue
    }
    if (kind[i] !== LAVA) [i, j] = [j, i]
    const other = kind[j]!
    // What is burnt burns away: it is no bridge.
    if (other === CHAR && age[j]! > ASHES) turnTo(run, j, GONE)
    if (other !== WATER && other !== FOOD && other !== STONE) continue
    const dx = x[i]! - x[j]!, dy = y[i]! - y[j]!, reach = r[i]! + r[j]! + 0.03
    if (dx * dx + dy * dy > reach * reach) continue
    if (other === FOOD) {
      turnTo(run, j, CHAR)
      events.push({ t: 'char', i: j, x: x[j]!, y: y[j]! })
      continue
    }
    if (other === STONE && (chill[j]! <= 0 || age[j]! < CREEP)) continue
    turnTo(run, i, STONE)
    events.push({ t: 'hiss', i, x: x[i]!, y: y[i]! })
    if (other === WATER) {
      chill[i] = CHILL
      turnTo(run, j, GONE)
    } else {
      chill[j]!--
      chill[i] = 0
    }
  }
}

function nap(run: Run, events: PinEvent[]): void {
  const { kind, x, y, r } = run
  for (const [who, b] of run.nappers.entries()) {
    if (b.state === 'gone') continue
    const wake = (): void => {
      if (b.state !== 'asleep') return
      b.state = 'awake'
      events.push({ t: 'wake', who, x: b.x, y: b.y })
    }
    if (b.vy < -2.5) wake()
    for (let i = 0; i < run.n; i++) {
      const k = kind[i]!
      if (k !== FOOD && k !== LAVA) continue
      const dx = x[i]! - b.x, dy = y[i]! - b.y, reach = NAPPER + r[i]! + 0.03
      if (dx * dx + dy * dy > reach * reach) continue
      wake()
      if (k === FOOD) {
        b.ate++
        turnTo(run, i, GONE)
        events.push({ t: 'steal', who, i, x: x[i]!, y: y[i]! })
      } else if (++b.burnt >= SCALD) {
        b.state = 'gone'
        events.push({ t: 'pop', who, x: b.x, y: b.y })
        break
      }
    }
    // Awake, with his feet on something, he goes where dinner is going.
    const [mx, my] = run.level.milo
    if (b.state === 'awake' && b.stands && b.y < my + 2.4) b.vx += (b.x < mx ? 1 : -1) * 14 * STEP
  }
}

function milo(run: Run, events: PinEvent[]): void {
  const { kind, x, y, r, age } = run
  // There is a drain in his floor: neither water nor rubble stays between him and dinner.
  if (run.steps % 2 === 0) for (let i = 0; i < run.n; i++) {
    if ((kind[i] !== WATER && kind[i] !== STONE) || age[i]! < 60 || y[i]! > run.level.milo[1] + 1.2 || probe(run.field, x[i]!, y[i]!, spot).d > r[i]! + 0.03) continue
    turnTo(run, i, GONE)
    break
  }
  let mouthful = false
  for (let i = 0; i < run.n; i++) {
    const k = kind[i]!
    if (k !== FOOD && k !== LAVA) continue
    // Dinner on his floor rolls his way.
    if (k === FOOD && y[i]! < run.level.milo[1] + 1.4) run.vx[i]! += (x[i]! < run.level.milo[0] ? 5 : -5) * STEP
    if (toMilo(run, x[i]!, y[i]!) > r[i]! + (k === FOOD ? REACH : 0.04)) continue
    if (k === LAVA) {
      run.scalds++
      turnTo(run, i, GONE)
      events.push({ t: 'ouch', x: x[i]!, y: y[i]!, n: run.scalds })
    } else if (!mouthful && run.sinceBite >= 3) {
      mouthful = true
      run.eaten++
      run.sinceBite = 0
      turnTo(run, i, GONE)
      events.push({ t: 'bite', i, x: x[i]!, y: y[i]! })
    }
  }
}

/** Count the steps in which next to nothing moved. */
function settle(run: Run): void {
  let busy = run.pins.some((p) => p.state === 'moving') || run.nappers.some((b) => b.state !== 'gone' && b.vx * b.vx + b.vy * b.vy > 0.2) ? 99 : 0
  for (let i = 0; i < run.n; i++) if (run.kind[i] !== GONE && run.vx[i]! * run.vx[i]! + run.vy[i]! * run.vy[i]! > 0.5) busy++
  run.still = busy > 3 ? 0 : run.still + 1
}
/** Everything has come to rest, and what is on Milo's floor is eaten. */
export const quiet = (run: Run): boolean => run.still > 24 && !coming(run)

/** Some dinner is still on its way, however slowly. */
function coming(run: Run): boolean {
  for (let i = 0; i < run.n; i++) if (run.kind[i] === FOOD && (run.vx[i]! * run.vx[i]! + run.vy[i]! * run.vy[i]! > 0.02 || run.y[i]! < run.level.milo[1] + 1.4)) return true
  return false
}

function judge(run: Run, events: PinEvent[]): void {
  const lose = (why: Why): void => {
    run.phase = 'lost'
    events.push({ t: 'lost', why })
  }
  if (run.scalds >= SCALD) return lose('lava')
  if (run.nappers.some((b) => b.state === 'awake' && toMilo(run, b.x, b.y) < NAPPER + 0.03)) return lose('napper')
  let left = 0, burnt = 0, hot = run.pins.some((p) => p.state === 'moving')
  for (let i = 0; i < run.n; i++) {
    const k = run.kind[i], fast = run.vx[i]! * run.vx[i]! + run.vy[i]! * run.vy[i]!
    if (k === FOOD) left++
    else if (k === CHAR) burnt++
    else if (k === LAVA && fast > 1) hot = true
  }
  if (run.eaten >= run.need) {
    if (run.enough < 0) {
      run.enough = run.steps
      events.push({ t: 'enough' })
    }
    // Let him finish what is on its way, dinner or not: nobody wins with lava coming down on him.
    if (run.steps - run.enough < 300 && (hot || (left > 0 && run.sinceBite < 50))) return
    run.phase = 'won'
    events.push({ t: 'won', stars: run.eaten >= run.level.par * 0.8 ? 3 : run.eaten >= run.level.par * 0.6 ? 2 : 1 })
    return
  }
  if (run.eaten + left < run.need) return lose(burnt > run.nappers.reduce((n, b) => n + b.ate, 0) ? 'burnt' : 'eaten')
  // Nothing moves, and nothing that is left to pull helps.
  if (run.still > 60 && quiet(run) && (run.pins.every((p) => p.state === 'gone') || (!run.hasty && !advice(run)))) lose('stuck')
}

/** The pin to pull next, if the pulls so far were right ones; `null` when they were not, or none is left. */
export function advice(run: Run): Pull | null {
  const { solve, also } = run.level, done = run.pulled.length
  for (const order of [solve, ...(also ?? []).map((o) => o.map((p) => [p] as const))]) if (done < order.length && run.pulled.every((p, i) => order[i]![0] === p)) return order[done]!
  return null
}

/** The game's own player: it pulls what the level says, when it says. */
export function bot(run: Run, sincePull: number): string | null {
  const a = advice(run)
  if (!a) return null
  return a[1] === undefined ? (quiet(run) ? a[0] : null) : sincePull >= a[1] ? a[0] : null
}

/** Play a whole level with these pulls. For tests, and for whoever draws a new one. */
export function play(run: Run, pulls: readonly Pull[], seconds = 40): Run {
  let at = 0, since = 99
  for (let i = 0; i < seconds * 60 && run.phase === 'running'; i++) {
    const p = pulls[at]
    if (p && (p[1] === undefined ? i === 0 || quiet(run) : since >= p[1])) {
      pull(run, p[0])
      at++
      since = 0
    }
    since += STEP
    step(run)
    if (at >= pulls.length && run.still > 150 && quiet(run)) break
  }
  return run
}
