// Loadout Lane's rules, with no DOM and no clock: a run advances only through `step`, so tests can
// play it and the same level is the same every time.
//
// The road runs along z, 1 unit wide each side of x = 0. You run forward on your own and fire on
// your own; you choose x. Number blocks stand in three lanes: shoot one to zero to break it and
// score its number, or run into it and the run is over. Guns stand in the lanes too: shooting one
// raises its tier, running over one swaps you up if it is better than yours. After the finish line
// comes the ladder: walls across the whole road with multipliers on them. Each one you break raises
// the multiplier; the first you reach unbroken ends the run, and your score is multiplied.

import { rng, shuffle } from '../rng.ts'

export const LANES = [-0.6, 0, 0.6] as const
export const EDGE = 0.85 // how far from the middle you can go
export const PLAYER_W = 0.24
export const BLOCK_W = 0.5
export const GUN_W = 0.42
/** How far off centre a bullet still hits. A block you run into is one your bullets reach too:
 * the player is wider than the line of fire, so only a block that overlaps it by more than this
 * ends the run (a graze is forgiven, as in the ads). */
export const BULLET_R = 0.06
export const SPEED = 7
/** Later levels come at you faster, without end but ever more gently. */
export const speedOf = (level: number): number => SPEED + 4 * (1 - 1 / (1 + Math.max(0, level - 2) / 14))
/** From this level some blocks slide from lane to lane, and from that one some rows have no way round. */
export const SLIDE_FROM = 6, SHUT_FROM = 8
export const LADDER_SPEED = 3.5
export const STEER = 4.5 // units a second, side to side
export const BULLET_SPEED = 30
export const RANGE = 24 // how far a bullet goes
export const LADDER_STEPS = 9 // ×2 to ×10
export const LADDER_GAP = 3.5
export const STEP = 1 / 60

export interface Weapon {
  name: string
  damage: number
  /** Shots a second. */
  rate: number
  /** Bullets a shot, side by side. */
  barrels: number
  color: string
}

/** Tier n is WEAPONS[n - 1]. */
export const WEAPONS: readonly Weapon[] = [
  { name: 'Popgun', damage: 5, rate: 4, barrels: 1, color: '#c9c3da' },
  { name: 'Fizzer', damage: 10, rate: 4.5, barrels: 1, color: '#36d96b' },
  { name: 'Twin Fizzer', damage: 10, rate: 5, barrels: 2, color: '#3aa0ff' },
  { name: 'Gobstopper', damage: 15, rate: 8, barrels: 1, color: '#a05cff' },
  { name: 'Triple Gob', damage: 15, rate: 7, barrels: 3, color: '#ff8a2a' },
  { name: 'Big Gobstopper', damage: 35, rate: 5, barrels: 2, color: '#ff4d5e' },
  { name: 'Gob Storm', damage: 30, rate: 10, barrels: 3, color: '#ff5fc8' },
  { name: 'Gold Gob', damage: 60, rate: 10, barrels: 3, color: '#ffd23f' },
]
export const MAX_TIER = WEAPONS.length

export const weapon = (tier: number): Weapon => WEAPONS[Math.min(Math.max(tier, 1), MAX_TIER) - 1]!

/** Damage a gun of this tier must take to go up one: each tier costs more than the last. */
export const upgradeCost = (tier: number): number => Math.round(25 * 1.85 ** (tier - 1))

/** Damage a second of a gun of this tier. */
export const power = (tier: number): number => {
  const w = weapon(tier)
  return w.damage * w.rate * w.barrels
}

const BARRELS: Record<number, number[]> = { 1: [0], 2: [-0.06, 0.06], 3: [-0.11, 0, 0.11] }

export interface Block {
  id: number
  x: number
  z: number
  w: number
  hp: number
  max: number
  /** On the ladder: its step, 0 first. Breaking step i makes the multiplier i + 2. */
  ladder?: number
  /** It slides between two lanes: from `a` to `b` and back, `rate` radians a second. */
  slide?: { a: number; b: number; rate: number; phase: number }
}

export interface Gun {
  id: number
  x: number
  z: number
  tier: number
  /** Damage taken toward the next tier. */
  charge: number
  taken: boolean
}

export interface Bullet {
  x: number
  z: number
  from: number
  damage: number
  tier: number
}

export type Phase = 'ready' | 'running' | 'won' | 'lost'

export type RunEvent =
  | { t: 'shot' }
  | { t: 'hit'; id: number }
  | { t: 'break'; id: number; value: number; x: number; z: number; ladder?: number }
  | { t: 'gun-up'; id: number; tier: number }
  | { t: 'equip'; tier: number }
  /** Ran over a gun no better than his own: it pays its power instead. */
  | { t: 'spare'; id: number; value: number }
  | { t: 'finish' }
  | { t: 'won'; score: number; mult: number; total: number }
  | { t: 'lost'; x: number; z: number }

export interface Run {
  level: number
  speed: number
  /** Where the finish line is. The ladder starts after it. */
  length: number
  phase: Phase
  time: number
  x: number
  z: number
  tier: number
  cooldown: number
  blocks: Block[]
  guns: Gun[]
  bullets: Bullet[]
  score: number
  /** 1 until the first ladder wall breaks. */
  mult: number
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Where a block is, this many seconds into the run. */
export const blockX = (b: Block, time: number): number => (b.slide ? b.slide.a + (b.slide.b - b.slide.a) * (0.5 + 0.5 * Math.sin(time * b.slide.rate + b.slide.phase)) : b.x)

/** Lines someone could hold from end to end: the lanes, between them, and the two edges of the road. */
export const HELD = [-EDGE, LANES[0], -0.3, LANES[1], 0.3, LANES[2], EDGE] as const

let built: Run | undefined
/** The level's road: the same blocks and guns for the same level, every time. No line is safe from
 *  end to end: whoever picks one and stays there meets a block half way that is too much for him.
 *  Making sure of that plays the level many times over, so the last one is kept for the next try. */
export function newRun(level: number): Run {
  if (built?.level !== Math.max(1, Math.floor(level))) built = check(lay(level))
  return structuredClone(built)
}
function check(run: Run): Run {
  for (const held of HELD) for (let i = 0; i < 24; i++) {
    const l = Math.round(clamp(held, LANES[0], LANES[2]) / 0.6) + 1, lane = LANES[l]!
    const { phase, guns } = hold(run, held)
    if (phase === 'lost') break
    const mid = run.length * (0.4 + 0.1 * l)
    const wall = run.blocks.filter((b) => b.ladder === undefined && !b.slide && b.x === lane && !shut(run, b)).sort((a, b) => Math.abs(a.z - mid) - Math.abs(b.z - mid))[0]
    if (!wall) break
    wall.hp = wall.max = Math.round(wall.max * 1.5 + guns)
  }
  return run
}
const shut = (run: Run, b: Block): boolean => run.blocks.filter((c) => c.z === b.z).length >= LANES.length
/** How it ends for someone who never moves again. */
function hold(from: Run, lane: number): { phase: Phase; guns: number } {
  const run: Run = { ...from, phase: 'running', blocks: from.blocks.map((b) => ({ ...b })), guns: from.guns.map((g) => ({ ...g })), bullets: [] }
  while (run.phase === 'running' && run.z < run.length) step(run, STEP, lane)
  return { phase: run.phase, guns: run.tier }
}

function lay(level: number): Run {
  const r = rng(level * 7919 + 17)
  const lv = Math.max(1, Math.floor(level))
  const length = 110 + 12 * Math.min(lv, 20)
  const blocks: Block[] = []
  const guns: Gun[] = []
  let id = 1
  let row = 0
  const speed = speedOf(lv)
  let best = 1
  for (let z = 16; z < length - 6; z += 10 + r() * 3, row++) {
    // No way round, but one of the three is thin: get in front of it, with a gun worth having.
    if (lv >= SHUT_FROM && row > 3 && row % 6 === 5) {
      z += 6
      const thin = Math.floor(r() * 3)
      const hp = Math.round(power(best) * 0.55)
      for (const [i, x] of LANES.entries()) {
        const n = i === thin ? hp : hp * 12
        blocks.push({ id: id++, x, z, w: BLOCK_W, hp: n, max: n })
      }
      z += 2
      continue
    }
    const p = z / length
    const base = 5 * (3 + lv * 1.5 + p * (6 + lv * 3))
    // One block or two; the middle is blocked more often than not, so standing still fails.
    const count = r() < 0.4 ? 2 : 1
    const lanes = count === 1 && r() < 0.5 ? [1, ...shuffle([0, 2], r)] : shuffle([0, 1, 2], r)
    for (let i = 0; i < count; i++) {
      const hp = Math.max(1, Math.round(base * (0.7 + r() * 0.6)))
      const b: Block = { id: id++, x: LANES[lanes[i]!]!, z, w: BLOCK_W, hp, max: hp }
      // On its own and with no gun to spoil, it may slide into the next lane and back.
      if (lv >= SLIDE_FROM && count === 1 && row % 2 === 1 && r() < 0.75) b.slide = { a: b.x, b: b.x === 0 ? (r() < 0.5 ? LANES[0] : LANES[2]) : 0, rate: 1.6 + r() * 0.8, phase: r() * 6 }
      blocks.push(b)
    }
    // Every other row, a gun a few steps before it, in a lane that is open.
    if (row % 2 === 0) {
      const tier = clamp(1 + Math.floor(p * 2.5) + Math.floor(lv / 4), 1, MAX_TIER - 2)
      guns.push({ id: id++, x: LANES[lanes[count]!]!, z: z - 5, tier, charge: 0, taken: false })
      best = Math.max(best, tier)
    }
  }
  const ladderBase = 5 * (8 + Math.min(lv, 24) * 4)
  for (let i = 0; i < LADDER_STEPS; i++) {
    const hp = Math.round(ladderBase * 1.7 ** i)
    blocks.push({ id: id++, x: 0, z: length + 8 + i * LADDER_GAP, w: 2, hp, max: hp, ladder: i })
  }
  return { level: lv, speed, length, phase: 'ready', time: 0, x: 0, z: 0, tier: 1, cooldown: 0.2, blocks, guns, bullets: [], score: 0, mult: 1 }
}

export function start(run: Run): void {
  if (run.phase === 'ready') run.phase = 'running'
}

/** The end of the road: past the last ladder wall. */
export const roadEnd = (run: Run): number => run.length + 8 + (LADDER_STEPS - 1) * LADDER_GAP + 2

function finish(run: Run, events: RunEvent[]): void {
  run.phase = 'won'
  run.bullets = []
  events.push({ t: 'won', score: run.score, mult: run.mult, total: run.score * run.mult })
}

/** Advance the run by `dt` seconds, steering toward `targetX`. Returns what happened. */
export function step(run: Run, dt: number, targetX: number): RunEvent[] {
  const events: RunEvent[] = []
  if (run.phase !== 'running') return events
  run.time += dt
  for (const k of run.blocks) if (k.slide && k.hp > 0) k.x = blockX(k, run.time)

  const reach = STEER * dt
  run.x += clamp(clamp(targetX, -EDGE, EDGE) - run.x, -reach, reach)

  const z0 = run.z
  const onLadder = run.z >= run.length
  run.z += (onLadder ? LADDER_SPEED : run.speed) * dt
  if (!onLadder && run.z >= run.length) events.push({ t: 'finish' })

  // Fire.
  const w = weapon(run.tier)
  run.cooldown -= dt
  while (run.cooldown <= 0) {
    run.cooldown += 1 / w.rate
    for (const o of BARRELS[w.barrels]!) run.bullets.push({ x: run.x + o, z: run.z + 0.3, from: run.z, damage: w.damage, tier: run.tier })
    events.push({ t: 'shot' })
  }

  // Bullets: each stops at the first thing it reaches.
  const kept: Bullet[] = []
  for (const b of run.bullets) {
    const bz0 = b.z
    b.z += BULLET_SPEED * dt
    let hitBlock: Block | null = null
    let hitGun: Gun | null = null
    let nearest = Infinity
    for (const k of run.blocks) {
      if (k.hp > 0 && k.z > bz0 && k.z <= b.z && Math.abs(b.x - k.x) < k.w / 2 + BULLET_R && k.z < nearest) {
        nearest = k.z
        hitBlock = k
      }
    }
    for (const g of run.guns) {
      if (!g.taken && g.z > bz0 && g.z <= b.z && Math.abs(b.x - g.x) < GUN_W / 2 + BULLET_R && g.z < nearest) {
        nearest = g.z
        hitGun = g
        hitBlock = null
      }
    }
    if (hitBlock) {
      hitBlock.hp = Math.max(0, hitBlock.hp - b.damage)
      events.push({ t: 'hit', id: hitBlock.id })
      if (hitBlock.hp === 0) {
        if (hitBlock.ladder !== undefined) run.mult = hitBlock.ladder + 2
        else run.score += hitBlock.max
        events.push({ t: 'break', id: hitBlock.id, value: hitBlock.max, x: hitBlock.x, z: hitBlock.z, ladder: hitBlock.ladder })
      }
    } else if (hitGun) {
      if (hitGun.tier < MAX_TIER) {
        hitGun.charge += b.damage
        if (hitGun.charge >= upgradeCost(hitGun.tier)) {
          hitGun.charge = 0
          hitGun.tier++
          events.push({ t: 'gun-up', id: hitGun.id, tier: hitGun.tier })
        }
      }
    } else if (b.z - b.from < RANGE) {
      kept.push(b)
    }
  }
  run.bullets = kept

  // You, against what you ran into.
  const front0 = z0 + 0.15
  const front = run.z + 0.15
  for (const g of run.guns) {
    if (!g.taken && g.z > front0 && g.z <= front && Math.abs(run.x - g.x) < GUN_W / 2 + PLAYER_W / 2) {
      g.taken = true
      if (g.tier > run.tier) {
        run.tier = g.tier
        events.push({ t: 'equip', tier: g.tier })
      } else {
        const value = Math.round(power(g.tier))
        run.score += value
        events.push({ t: 'spare', id: g.id, value })
      }
    }
  }
  for (const k of run.blocks) {
    if (k.hp > 0 && k.z > front0 && k.z <= front && Math.abs(run.x - k.x) < k.w / 2 + BULLET_R) {
      run.z = k.z - 0.15
      if (k.ladder !== undefined) finish(run, events)
      else {
        run.phase = 'lost'
        run.bullets = []
        events.push({ t: 'lost', x: run.x, z: run.z })
      }
      return events
    }
  }
  if (run.z >= roadEnd(run)) finish(run, events)
  return events
}

/** What the card calls a loss, by how far down the road it came. */
export const verdict = (run: Run): string => {
  return run.z / run.length < 0.6 ? 'Just like the ad!' : 'Almost beat the ad!'
}

/** How far along the road you are, 0 to 1, the ladder included. */
export const progress = (run: Run): number => clamp(run.z / roadEnd(run), 0, 1)
