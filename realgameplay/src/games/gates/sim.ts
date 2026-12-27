// Gate Rush, the rules: no picture, no clock, no chance outside the seed. A blob of helpers runs down
// a road (metres, z grows ahead), throwing snowballs as it goes. A gate that is hit climbs, and a red one
// climbs four times as fast: one that asks for less than the crowd is the best gate on the road for
// whoever lines up early, and a disaster for whoever comes late. Whoever is in a gate when it passes gets its sum, so a
// wide blob can take two at once, and a wide blob cannot step round everything.

import { rng, type Rng } from '../rng.ts'
import { ROADS } from './roads.ts'

export const STEP = 1 / 60
export const SPEED = 6.4
/** Half the road, less the kerb. */
export const ROAD = 3.3
/** Half a gate, and where the two of a pair stand. */
export const GATE = 1.55, SIDE = 1.65
const STRAFE = 11, RANGE = 13, BALL = 24, RATE = 7
/** Hits that take a multiplier one up. */
const CLIMB = 12, TOP = 5
/** A pair trades places when the crowd is this near, and takes this long about it. */
export const SWAP_AT = 7.5, SWAP_FOR = 0.42
export const START = 10
const FIRST = 17, GAP = 9.6

export interface Gate {
  id: number
  op: '×' | '+'
  /** For `+`, below zero takes away. */
  value: number
  x: number
  /** Where it stands before it moves. */
  home: number
  fed: number
  /** It began below zero, so it climbs fast. */
  red: boolean
}
export interface Hazard {
  id: number
  kind: 'mob' | 'roller'
  x: number
  /** Where it stands before it moves. */
  home: number
  /** Half its width. */
  w: number
  /** Nappers left in a mob; how much of what it touches a roller takes, in percent. */
  k: number
}
export interface Row {
  z: number
  move: 'still' | 'slide' | 'swap'
  gates: Gate[]
  hazard: Hazard | null
  /** Seconds since a swap began, or -1. */
  swapping: number
  done: boolean
}
export interface Ball { x: number; z: number; from: number }
export interface Run {
  level: number
  rows: Row[]
  length: number
  /** The Duke's crowd at the end. */
  foes: number
  foes0: number
  n: number
  x: number
  z: number
  time: number
  phase: 'ready' | 'running' | 'clash' | 'won' | 'lost'
  balls: Ball[]
  reload: number
  shot: number
  owed: number
}
export type RunEvent =
  | { t: 'throw' }
  | { t: 'fed'; id: number; x: number; z: number; turned: boolean; up: boolean }
  | { t: 'thinned'; id: number; x: number; z: number }
  | { t: 'swap'; z: number }
  | { t: 'gate'; ids: number[]; before: number; after: number; z: number }
  | { t: 'hurt'; id: number; kind: Hazard['kind']; lost: number; x: number; z: number }
  | { t: 'finish' }
  | { t: 'clash'; k: number }
  | { t: 'won'; left: number; stars: 1 | 2 | 3 }
  | { t: 'lost'; short: number; early: boolean }

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
/** How wide a crowd this big stands: half of it. */
export const radius = (n: number): number => Math.min(2.25, 0.28 + 0.2 * Math.sqrt(Math.max(0, n)))
/** What one snowball from a crowd of `n` puts on a gate, or takes off a mob. */
export const feed = (n: number, red = false): number => Math.max(1, Math.round((red ? 4 : 1) * (0.35 + n / 16)))
export const good = (g: Gate): boolean => g.op === '×' || g.value > 0

/** The share of a round crowd at `x` that stands between `a` and `b`. */
export function share(x: number, r: number, a: number, b: number): number {
  const cum = (v: number) => {
    const u = clamp((v - x) / r, -1, 1)
    return 0.5 + (u * Math.sqrt(1 - u * u) + Math.asin(u)) / Math.PI
  }
  return Math.max(0, cum(b) - cum(a))
}

/** What a crowd of `n` at `x` comes out of a row's gates as. */
export function through(gates: readonly Gate[], n: number, x: number): number {
  const r = radius(n)
  let out = n
  for (const g of gates) {
    const f = share(x, r, g.x - GATE, g.x + GATE)
    out += g.op === '×' ? n * f * (g.value - 1) : g.value * f
  }
  return Math.max(0, Math.round(out))
}
export function hurt(h: Hazard, n: number, x: number): number {
  const r = radius(n)
  if (h.kind === 'roller') return Math.round(n * share(x, r, h.x - h.w, h.x + h.w) * (h.k / 100))
  // A mob comes at whoever is near: it only misses a crowd that is clear of it.
  const over = clamp((Math.min(x + r, h.x + h.w) - Math.max(x - r, h.x - h.w)) / 0.9, 0, 1)
  return Math.min(n, Math.round(h.k * over))
}

/** What someone who lines up early gets into a gate. */
const HITS = 9
/** From here on a level may open with any row, and with a crowd of another size. */
const OPEN = 4
/** From here on a red gate that asks for a little more than the crowd can still be worth it, for whoever is there first. */
const DARE = 8
/** One row, for a crowd of `n`. `left` is the side the better gate is on; `off` says which rows are hazards. */
function layRow(r: Rng, level: number, i: number, off: number, z: number, id: () => number, n: number, left: number, last: Row['move']): Row {
  const some = (lo: number, hi: number) => Math.max(3, Math.round(n * (lo + r() * (hi - lo))))
  const gate = (op: Gate['op'], value: number, side: number): Gate => ({ id: id(), op, value, x: side * SIDE, home: side * SIDE, fed: 0, red: value < 0 })
  const row: Row = { z, move: 'still', gates: [], hazard: null, swapping: -1, done: false }
  // The first two levels say it plainly: a trap, a red one worth feeding, and a trap on the other side.
  const plain = level < 3 && i < 3, roll = plain ? (i === 1 ? 0 : 1) : r(), any = i > 0 || level >= OPEN
  if (level >= 3 && i % 3 === off) {
    // Something in the way, on one side of the road.
    const roller = level >= 5 && r() < 0.5
    row.hazard = roller ? { id: id(), kind: 'roller', x: left * 1.85, home: left * 1.85, w: 1.35, k: 60 } : { id: id(), kind: 'mob', x: left * 1.75, home: left * 1.75, w: 1.2, k: some(0.6, 0.95) }
    // Later on a rolled-up carpet has somewhere to be.
    if (roller && level >= 12 && r() < 0.6) row.move = 'slide'
    return row
  }
  // It asks for less than we are: fed from far out it beats the safe one.
  if (any && roll < 0.34) {
    const dare = level >= DARE && r() < 0.35
    row.gates = [gate('+', dare ? -some(1.1, 1.35) : -some(0.8, 0.96), left), gate('+', some(0.12, 0.3), -left)]
    // Later on some will not stand still for it, and there is no safe one.
    if (!dare && i > 0 && level >= 12 && last === 'still' && r() < 0.4) {
      row.move = 'slide'
      row.gates = [row.gates[0]!]
    }
    return row
  }
  // Two good ones, near enough to need the sum done.
  if (any && roll < 0.54) {
    const sum = Math.max(3, Math.round(n * (r() < 0.5 ? 0.62 + r() * 0.16 : 1.25 + r() * 0.2) - HITS * feed(n)))
    const more = sum + HITS * feed(n) > n
    row.gates = [gate('×', 2, more ? -left : left), gate('+', sum, more ? left : -left)]
  } else {
    // It asks for more than we are: nobody can feed it enough.
    const deep = -Math.round((i ? HITS + 1 : HITS + 5) * feed(n, true) * (1 + r() * 0.3))
    row.gates = [any && r() < 0.5 ? gate('×', 2, left) : gate('+', some(0.45, 0.8), left), gate('+', deep, -left)]
  }
  if (level >= 4 && i > 1 && (last === 'still' || level >= 20) && r() < Math.min(0.9, 0.3 + level * 0.04)) {
    row.move = level >= 6 && r() < 0.55 ? 'swap' : 'slide'
    if (row.move === 'slide') row.gates = [row.gates[0]!]
  }
  return row
}

const blank = (level: number, length: number): Run => ({ level, rows: [], length, foes: 1, foes0: 1, n: START, x: 0, z: 0, time: 0, phase: 'ready', balls: [], reload: 0, shot: 0, owed: 0 })
/** Lay the road just ahead of a good player, so every number is about the size of the crowd that meets it. */
export function lay(level: number, road: number): Run {
  const r = rng((level + road * 1009) * 7919 + level * 31), count = Math.min(8, 3 + Math.ceil(level / 2)), rows: Row[] = []
  const run = blank(level, FIRST + count * GAP + 3), off = level < OPEN ? 2 : [2, 2, 1, 0][Math.floor(r() * 4)]!
  if (level >= OPEN) run.n = 8 + Math.floor(r() * 8)
  const scout = structuredClone(run)
  scout.phase = 'running'
  let ids = 0, last: Row['move'] = 'still', side = r() < 0.5 ? -1 : 1
  for (let i = 0; i < count; i++) {
    const row = layRow(r, level, i, off, FIRST + i * GAP, () => ids++, scout.n, side, last)
    rows.push(structuredClone(row))
    scout.rows.push(row)
    for (let k = 0, to = 0; !row.done && scout.phase === 'running'; k++) {
      if (k % 10 === 0) to = bot(scout)
      step(scout, STEP, to)
    }
    if (scout.phase !== 'running') scout.phase = 'running'
    scout.n = Math.max(START, scout.n)
    last = row.move
    // Nobody gets to stay where they are for long.
    if (level < 3 && i < 2 ? i === 0 : r() < 0.75) side = -side
  }
  run.rows = rows
  return run
}

let built: Run | null = null
/** A level, to play once: every call gives a copy of its own. Which road it has and how many the Duke
 *  brings was worked out beforehand (roads.ts), so it is up at once. Past the last one, the last
 *  twenty come round again. */
export function newRun(level: number): Run {
  if (built?.level !== level) {
    const i = level <= ROADS.length ? level - 1 : ROADS.length - 20 + ((level - ROADS.length - 1) % 20), [road, foes] = ROADS[i]!
    built = { ...lay(i + 1, road), level, foes, foes0: foes }
  }
  return structuredClone(built)
}
/** The ad: fourteen helpers, a red gate they win over, and one that they do not. */
export function newAd(): Run {
  const run = blank(1, 400)
  run.n = 14
  run.rows = [{ z: 18.5, move: 'still', swapping: -1, done: false, hazard: null, gates: [{ id: 0, op: '+', value: -12, x: -SIDE, home: -SIDE, fed: 0, red: true }, { id: 1, op: '+', value: -37, x: SIDE, home: SIDE, fed: 0, red: true }] }]
  run.foes = run.foes0 = 60
  return run
}
/** Where the Hand in the ad drags the crowd, `t` seconds into a take. It has it. It has it! It does not have it. */
export function lesson(t: number): number {
  const slide = (a: number, b: number, u: number) => a + (b - a) * u * u * (3 - 2 * u)
  if (t < 0.25) return 0
  if (t < 0.65) return slide(0, -1.75, (t - 0.25) / 0.4)
  if (t < 1.85) return -1.75
  if (t < 2.25) return slide(-1.75, 1.8, (t - 1.85) / 0.4)
  return 1.8
}
export const start = (run: Run): void => {
  if (run.phase === 'ready') run.phase = 'running'
}

export function step(run: Run, dt: number, to: number): RunEvent[] {
  const out: RunEvent[] = []
  if (run.phase === 'clash') return clash(run, dt, out)
  if (run.phase !== 'running') return out
  run.time += dt
  const was = run.z, edge = Math.max(0.3, ROAD - radius(run.n) * 0.75)
  run.z += SPEED * dt
  run.x += clamp(clamp(to, -edge, edge) - run.x, -STRAFE * dt, STRAFE * dt)

  for (const row of run.rows) {
    if (row.done || row.z < run.z - 1) continue
    if (row.move === 'slide') for (const g of row.hazard ? [row.hazard] : row.gates) g.x = g.home * Math.cos(run.time * 1.7)
    if (row.move === 'swap') {
      if (row.swapping < 0 && row.z - run.z < SWAP_AT) {
        row.swapping = 0
        out.push({ t: 'swap', z: row.z })
      }
      if (row.swapping >= 0) {
        row.swapping += dt
        const u = clamp(row.swapping / SWAP_FOR, 0, 1), e = u * u * (3 - 2 * u)
        for (const g of row.gates) g.x = g.home * (1 - 2 * e)
      }
    }
  }

  // Snowballs: from anywhere in the front of the crowd, straight ahead.
  run.reload -= dt
  if (run.reload <= 0 && run.z < run.length - 2) {
    run.reload += 1 / RATE
    const k = run.shot++
    run.balls.push({ x: run.x + Math.sin(k * 2.4) * radius(run.n) * 0.45, z: run.z + 0.6, from: run.z })
    out.push({ t: 'throw' })
  }
  const worth = feed(run.n)
  run.balls = run.balls.filter((b) => {
    const from = b.z
    b.z += BALL * dt
    for (const row of run.rows) {
      if (row.done || row.z <= from || row.z > b.z) continue
      const g = row.gates.find((q) => Math.abs(q.x - b.x) < GATE)
      if (g) {
        const bad = !good(g)
        let up = true
        g.fed++
        if (g.op === '+') g.value += feed(run.n, g.red)
        else if ((up = g.fed % CLIMB === 0 && g.value < TOP)) g.value++
        out.push({ t: 'fed', id: g.id, x: b.x, z: row.z, turned: bad && good(g), up })
        return false
      }
      const h = row.hazard
      if (h && Math.abs(h.x - b.x) < h.w && h.k > 0) {
        if (h.kind === 'mob') h.k = Math.max(0, h.k - worth)
        out.push({ t: 'thinned', id: h.id, x: b.x, z: row.z })
        return false
      }
    }
    return b.z - b.from < RANGE
  })

  for (const row of run.rows) {
    if (row.done || row.z > run.z || row.z <= was - 1) continue
    row.done = true
    const before = run.n
    if (row.hazard) {
      const lost = hurt(row.hazard, run.n, run.x)
      if (!lost) continue
      run.n -= lost
      out.push({ t: 'hurt', id: row.hazard.id, kind: row.hazard.kind, lost, x: row.hazard.x, z: row.z })
    } else {
      run.n = through(row.gates, run.n, run.x)
      const r = radius(before)
      out.push({ t: 'gate', ids: row.gates.filter((g) => share(run.x, r, g.x - GATE, g.x + GATE) > 0.12).map((g) => g.id), before, after: run.n, z: row.z })
    }
    if (run.n <= 0) {
      run.phase = 'lost'
      out.push({ t: 'lost', short: run.foes, early: true })
      return out
    }
  }
  if (run.z >= run.length) {
    run.phase = 'clash'
    run.balls = []
    out.push({ t: 'finish' })
  }
  return out
}

/** Crowd into crowd, one for one, until one of them is out. */
function clash(run: Run, dt: number, out: RunEvent[]): RunEvent[] {
  run.x += clamp(-run.x, -4 * dt, 4 * dt)
  const total = Math.min(run.foes0, run.foes0 - run.foes + run.n)
  run.owed += dt * Math.max(8, total / 2.2)
  const k = Math.min(Math.floor(run.owed), run.n, run.foes)
  if (k <= 0) return out
  run.owed -= k
  run.n -= k
  run.foes -= k
  out.push({ t: 'clash', k })
  if (run.foes <= 0 && run.n > 0) {
    run.phase = 'won'
    const over = run.n / run.foes0
    out.push({ t: 'won', left: run.n, stars: over >= 0.75 ? 3 : over >= 0.3 ? 2 : 1 })
  } else if (run.n <= 0) {
    run.phase = 'lost'
    out.push({ t: 'lost', short: Math.max(1, run.foes), early: false })
  }
  return out
}

/** A good player, for the tests, for filming, and to measure the Duke against: for the next row, the
 *  place that leaves the most of us, counting what the snowballs will add on the way. */
export function bot(run: Run): number {
  const row = run.rows.find((q) => !q.done && q.z > run.z)
  if (!row) return 0
  const eta = (row.z - run.z) / SPEED, late = row.move === 'swap'
  const at = (g: Gate | Hazard) => (row.move === 'slide' ? g.home * Math.cos((run.time + eta) * 1.7) : late ? -g.home : g.x)
  /** Snowballs that will hit what is `there` from `x`: at once if they are on their way already, or
   *  after getting across and the first one's flight. */
  const hits = (there: number, w: number, x: number): number => {
    const wait = Math.abs(there - run.x) < w ? 0 : Math.abs(x - run.x) / STRAFE + (row.z - run.z) / BALL
    return Math.max(0, Math.min(eta, RANGE / SPEED) - wait) * RATE * (row.move === 'still' ? 0.95 : 0.45)
  }
  const worth = feed(run.n)
  let best = -1, to = 0
  for (let i = 0; i <= 24; i++) {
    const x = -2.7 + i * 0.225
    let n = run.n
    if (row.hazard) {
      const h = { ...row.hazard, x: at(row.hazard) }, on = Math.abs(h.x - x) < h.w && h.kind === 'mob'
      n -= hurt(on ? { ...h, k: Math.max(0, h.k - worth * hits(h.x, h.w, x)) } : h, n, x)
    } else n = through(row.gates.map((g) => {
      const fed = Math.abs(at(g) - x) < GATE ? hits(at(g), GATE, x) : 0
      return { ...g, x: at(g), value: g.op === '+' ? g.value + feed(run.n, g.red) * fed : Math.min(TOP, g.value + Math.floor(((g.fed % CLIMB) + fed) / CLIMB)) }
    }), n, x)
    const score = n - Math.abs(x - run.x) * 0.02
    if (score > best) {
      best = score
      to = x
    }
  }
  return to
}
