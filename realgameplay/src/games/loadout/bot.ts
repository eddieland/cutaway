// A fair player, for the tests and for filming the game (`pnpm frames loadout`): takes a better gun
// when its lane is open, shoots down what it can, and otherwise finds the open lane.

import { BLOCK_W, type Block, blockX, LANES, power, type Run } from './sim.ts'

/** Where to steer now. */
export function bot(run: Run): number {
  if (run.z >= run.length) return 0
  const ahead = run.blocks.filter((b) => b.ladder === undefined && b.hp > 0 && b.z > run.z + 0.2 && b.z < run.z + 14)
  const nextZ = Math.min(...ahead.map((b) => b.z))
  const row = ahead.filter((b) => b.z < nextZ + 3)
  // Where each will be by the time he gets there.
  const then = (b: Block): number => blockX(b, run.time + (b.z - run.z) / run.speed)
  const open = LANES.filter((x) => !row.some((b) => Math.abs(then(b) - x) < (b.slide ? 0.36 : 0.1)))
  const near = (a: number, b: number) => Math.abs(a - run.x) - Math.abs(b - run.x)
  const gun = run.guns.find((g) => !g.taken && g.z > run.z && g.z < run.z + 12 && open.some((x) => x === g.x))
  if (gun) return gun.x
  // Time enough to break it, with some to spare? Then it is worth its number.
  const soft = row.filter((b) => b.hp < power(run.tier) * ((b.z - run.z) / run.speed - 0.45)).sort((a, b) => (open.length ? near(a.x, b.x) : a.hp - b.hp))[0]
  if (soft) return soft.x
  // No way round: the thinnest one, and hope.
  if (row.length && !open.length) return row.sort((a, b) => a.hp - b.hp)[0]!.x
  // Already breaking one and nearly through: stay on it.
  const mine = row.find((b) => Math.abs(b.x - run.x) < BLOCK_W / 2 && b.hp < power(run.tier) * 0.15 && b.z - run.z > 2)
  return mine ? mine.x : (open.sort(near)[0] ?? run.x)
}
