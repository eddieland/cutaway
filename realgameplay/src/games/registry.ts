// Every game, in the order the launcher shows them. A game is a folder here: `info.ts` first,
// then `game.ts` once it is built, and its info gains `load: () => import('./game.ts')`.
// Playable games go first; the launcher keeps this order within each group.

import type { GameInfo } from '../shell/types.ts'
import { info as fish } from './fish/info.ts'
import { info as gates } from './gates/info.ts'
import { info as loadout } from './loadout/info.ts'
import { info as merge } from './merge/info.ts'
import { info as pick } from './pick/info.ts'
import { info as pins } from './pins/info.ts'
import { info as pipes } from './pipes/info.ts'
import { info as shield } from './shield/info.ts'
import { info as tower } from './tower/info.ts'

const ALL: GameInfo[] = [loadout, gates, pins, tower, pick, merge, shield, pipes, fish]

export const GAMES: readonly GameInfo[] = [...ALL.filter((g) => g.load), ...ALL.filter((g) => !g.load)]

export function bySlug(slug: string): GameInfo | undefined {
  return GAMES.find((g) => g.slug === slug)
}
