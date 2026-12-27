// Who plays Gate Rush when nobody is looking: simulated players of every kind, and the choice of a
// road and a Duke for each level by how they do on it. The tests use it, and `make.ts`, which writes
// roads.ts; the game only reads the answers.

import { rng } from '../rng.ts'
import { bot, type Gate, lay, type Run, SIDE, STEP, step } from './sim.ts'

export type Hands = (run: Run) => number

/** The share of ordinary players who should beat the Duke. */
export const mercy = (level: number): number => 0.42 + 0.5 * Math.exp(-(level - 1) / 16)
/** Someone who only ever reads the signs gets through these, and through none after. */
export const PLAIN = 7
/** Someone who goes by one rule, red if it is smaller than the crowd or else the better sign, gets through these. */
export const TAUGHT = 10
/** Here the rule is not enough: some row wants a daring red, a sum done, or a gate seen moving. */
export const tricky = (level: number): boolean => level > 12 && level % 3 === 0
/** Seconds that a slow player takes over every row, and still has room. */
export const SLOW = 0.5

const next = (run: Run) => run.rows.find((q) => !q.done && q.z > run.z)
const says = (run: Run, g: Gate): number => (g.op === '×' ? run.n * (g.value - 1) : g.value)

const dodge = (x: number): number => (x > 0 ? -2.4 : 2.4)
/** Goes for the gate worth the most to them, and round anything that is not worth it. */
const picks = (worth: (run: Run, g: Gate) => number): Hands => (run) => {
  const row = next(run)
  if (!row) return 0
  if (row.hazard) return dodge(row.hazard.x)
  const best = row.gates.reduce((a, b) => (worth(run, b) > worth(run, a) ? b : a))
  return worth(run, best) < 0 && row.gates.length < 2 ? dodge(best.x) : best.x
}
/** Goes by the sign alone: the gate that says the most right now. */
export const reader = picks(says)
/** Goes by the one rule: a red one smaller than the crowd before anything, or the better sign. */
export const taught = picks((run, g) => (g.value < 0 && -g.value < run.n ? 1e6 : says(run, g)))
/** Always takes the gate whose sign says the least. */
export function worst(run: Run): number {
  const row = next(run)
  if (!row) return 0
  return row.hazard ? row.hazard.x : row.gates.reduce((a, b) => (says(run, b) < says(run, a) ? b : a)).x
}
/** Never moves. */
export const parked: readonly Hands[] = [-SIDE, 0, SIDE].map((x) => () => x)
/** The same hands, but at every new row they stay where they are for `wait` seconds first. */
export function late(hands: Hands, wait: () => number = () => SLOW): Hands {
  let row: number | undefined, from = 0, to = 0
  return (run) => {
    const z = next(run)?.z
    if (z !== row) {
      row = z
      from = run.time + wait()
    }
    return run.time < from ? to : (to = hands(run))
  }
}
/** An ordinary player: a third to two thirds of a second late, now and then on the wrong side for no
 *  reason, often going by the sign alone, and sometimes thinking about it. */
export function casual(seed: number): Hands {
  const r = rng(seed * 101 + 7), does = new Map<number, Hands>()
  return late((run) => {
    const row = next(run)
    if (!row) return 0
    let pick = does.get(row.z)
    if (!pick) {
      const u = r(), wrong = r() < 0.5 ? -SIDE : SIDE
      does.set(row.z, (pick = u < 0.2 ? () => wrong : u < 0.5 ? reader : bot))
    }
    return pick(run)
  }, () => 0.3 + 0.3 * r())
}

/** Play a copy to the end of the road with somebody's hands on it, deciding six times a second: how
 *  many get there. */
export function arrive(run: Run, hands: Hands): number {
  const c = structuredClone(run)
  c.phase = 'running'
  for (let i = 0, to = 0; c.phase === 'running'; i++) {
    if (i % 10 === 0) to = hands(c)
    step(c, STEP, to)
  }
  return c.n
}

/** About how many the Duke should have, so that levels also look bigger. */
const crowd = (level: number): number => 60 * level ** 0.85

/** The road for a level and the Duke at the end of it, out of `tries`: the right share of ordinary
 *  players beats him, a good player has room and a slow one still makes it, and no parking, no bad
 *  taste, and only so much reading of signs gets anyone past. */
export function choose(level: number, tries = 200): [road: number, foes: number] {
  /** Everything but how many ordinary players win: what the Duke must be more and less than. */
  const bounds = (run: Run): [number, number] => {
    const best = arrive(run, bot), signs = arrive(run, reader), poor = Math.max(...[...parked, worst].map((h) => arrive(run, h)))
    let low = poor * 1.1 + 1, high = Math.min(best / 1.3, arrive(run, late(bot)) * 0.92)
    if (level <= TAUGHT) high = Math.min(high, arrive(run, late(taught)) * 0.92)
    if (level <= PLAIN) high = Math.min(high, signs * 0.92)
    else low = Math.max(low, signs * 1.05)
    if (tricky(level)) low = Math.max(low, arrive(run, taught) * 1.05)
    return [low, high]
  }
  /** The Duke this road should have, and how far that is from right: first of all for ordinary players. */
  const duke = (run: Run, [low, high]: [number, number], players: number, first: number): { foes: number; off: number } => {
    const ends = Array.from({ length: players }, (_, i) => arrive(run, casual(first + i))).sort((a, b) => b - a)
    const foes = Math.round(Math.min(high, Math.max(low, ends[Math.round(mercy(level) * (players - 1))]!)))
    // Right for a Duke a little smaller or bigger too, or it is only right for these very players.
    const wrong = [0.94, 1, 1.06].map((k) => Math.abs(ends.filter((n) => n > foes * k).length / players - mercy(level)))
    return { foes, off: 12 * Math.max(...wrong) + Math.abs(Math.log(foes / crowd(level))) }
  }
  const found: { road: number; run: Run; limits: [number, number]; off: number }[] = []
  for (let road = 0; road < tries; road++) {
    const run = lay(level, road), limits = bounds(run)
    if (limits[0] < limits[1]) found.push({ road, run, limits, off: duke(run, limits, 40, 0).off })
  }
  // The best few again, by many more players and not the same ones, or it is luck that wins.
  const last = found.sort((a, b) => a.off - b.off).slice(0, 14).map(({ road, run, limits }) => ({ road, ...duke(run, limits, 400, 1000) }))
  if (!last.length) throw new Error(`no road for level ${level}`)
  const { road, foes } = last.sort((a, b) => a.off - b.off)[0]!
  return [road, foes]
}
