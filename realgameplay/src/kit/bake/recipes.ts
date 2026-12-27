// Every file the kit's page side loads, and how it is made.

import { deflateRawSync } from 'node:zlib'

import { pack, type Bundle } from '../format.ts'
import { dumpling, grumbo, milo, nappers } from './cast.ts'
import { hands } from './hands.ts'
import { kitchen } from './kitchen.ts'
import { guns, props } from './props.ts'
import { glyphs } from './words.ts'
import { billsStreet, snowStreet } from './world.ts'

export const RECIPES = { milo, grumbo, dumpling, nappers, hands, words: glyphs, guns, props, bills: billsStreet, snow: snowStreet, kitchen } satisfies Record<string, () => Bundle>
export type AssetName = keyof typeof RECIPES

/** Sculpted, packed and squeezed. The same bytes every time. */
export function make(name: AssetName): Uint8Array {
  const { nodes, grids } = RECIPES[name]()
  return deflateRawSync(pack(nodes, grids), { level: 9 })
}
