// `pnpm tsx src/games/gates/make.ts`: work out every level again and write roads.ts. Several minutes.
// Run it after any change to the rules or the players that the tests do not forgive.

import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { choose } from './players.ts'

const LEVELS = 60
const rows: string[] = []
for (let level = 1; level <= LEVELS; level++) {
  const [road, foes] = choose(level)
  rows.push(`  [${road}, ${foes}],`)
  console.log(level, road, foes)
}
writeFileSync(join(import.meta.dirname, 'roads.ts'), `// Written by make.ts, not by hand. For every level, from 1: which of its roads it has, and how many
// Nappers the Duke has at the end of it.

export const ROADS: readonly (readonly [road: number, foes: number])[] = [
${rows.join('\n')}
]
`)
