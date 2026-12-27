// The art kit's front door. A game asks for what it needs in its `ready`, so the shell's "Loading"
// covers it, and then opens a stage for each run. docs/art-kit.md shows how.

import type * as THREE from 'three'
import urls from 'virtual:kit'

import type { GameContext } from '../shell/types.ts'
import { Pet, Toy, type Actor } from './actor.ts'
import type { AssetName } from './bake/recipes.ts'
import { CAST, type CastName } from './cast.ts'
import { Crowd } from './crowd.ts'
import { unpack, type Bundle } from './format.ts'
import { Gun, type GunName } from './guns.ts'
import type { Piece } from './kitchen.ts'
import { Cursor, Hand, house, NumberBlock, Pedestal, solid, type BlockColor } from './props.ts'
import { Stage } from './stage.ts'
import { Word, type WordColor } from './words.ts'
import type { WorldName } from './world.ts'

export { ACTS, type ActName } from './acts.ts'
export { Actor, Pet, Toy } from './actor.ts'
export { SHOTS, type Shot } from './camera.ts'
export { CAST, type CastName } from './cast.ts'
export type { Body, Crowd } from './crowd.ts'
export { FEEL, type Feeling } from './face.ts'
export { GUNS, type Gun, type GunName } from './guns.ts'
export { DISHES, type Piece } from './kitchen.ts'
export type { Cursor, Hand, NumberBlock, Pedestal } from './props.ts'
export type { Stage } from './stage.ts'
export { CANDY, type V3 } from './surface.ts'
export type { WorldName } from './world.ts'
export type { Word, WordColor } from './words.ts'

const opened = new Map<AssetName, Promise<Bundle>>()
async function open(name: AssetName): Promise<Bundle> {
  const res = await fetch(urls[name])
  if (!res.ok || !res.body) throw new Error(`The art kit could not load ${name} (${res.status})`)
  return unpack(new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()))
}
const get = (name: AssetName): Promise<Bundle> => {
  let p = opened.get(name)
  if (!p) {
    opened.set(name, (p = open(name)))
    // A failed download may be tried again, by calling `loadKit` again.
    p.catch(() => opened.delete(name))
  }
  return p
}

export interface Kit {
  /** Open the picture for one run of a game. It leaves with `ctx.signal`. */
  stage(ctx: Pick<GameContext, 'stage' | 'signal'>, o?: { world?: WorldName | null; quality?: number }): Stage
  /** A character, on the stage, standing at (x, 0, z) and facing the viewer. */
  actor<N extends CastName>(stage: Stage, name: N, x?: number, z?: number): N extends 'dumpling' ? Pet : Toy
  /** The Duke's Nappers: room for `max` of them. */
  crowd(stage: Stage, max?: number): Crowd
  gun(name: GunName): Gun
  pedestal(stage: Stage, gun: GunName, x: number, z: number): Pedestal
  block(stage: Stage, n: number, x: number, z: number, color?: BlockColor): NumberBlock
  word(stage: Stage, text: string, o?: { size?: number; color?: WordColor; max?: number }): Word
  cursor(stage: Stage): Cursor
  /** The Hand itself, in the world, as big as a car. Its place is its fingertip. */
  hand(stage: Stage): Hand
  /** Milo's house, whole or with a bite out of it. It is on no stage until something holds it. */
  house(bitten?: boolean): THREE.Group
  /** Something from the Duke's kitchen, on no stage until something holds it. Ask for `kitchen` first. */
  piece(name: Piece): THREE.Mesh
}

export interface KitNeeds {
  cast?: readonly CastName[]
  crowd?: boolean
  worlds?: readonly WorldName[]
  /** The oven, its pins, dinner, and the cook's hat. */
  kitchen?: boolean
}

/** Fetch what the game needs; the second time it is already there. */
export async function loadKit(needs: KitNeeds): Promise<Kit> {
  const names = new Set<AssetName>(['props', 'guns', 'words', 'hands', ...(needs.cast ?? []), ...(needs.worlds ?? []), ...(needs.crowd ? (['nappers'] as const) : []), ...(needs.kitchen ? (['kitchen'] as const) : [])])
  const got = new Map(await Promise.all([...names].map(async (n) => [n, await get(n)] as const)))
  const has = (n: AssetName): Bundle => {
    const b = got.get(n)
    if (!b) throw new Error(`Ask for "${n}" in loadKit first`)
    return b
  }
  const place = (o: THREE.Object3D, x: number, z: number): void => void o.position.set(x, 0, z)
  return {
    stage: (ctx, o = {}) => {
      const world = o.world === undefined ? needs.worlds?.[0] : o.world
      const asked = new URLSearchParams(location.search).get('quality')
      return new Stage({ el: ctx.stage, signal: ctx.signal, props: has('props'), world: world ? { ...has(world), name: world } : undefined, quality: o.quality ?? (asked === null ? undefined : Number(asked)) })
    },
    actor: (stage, name, x = 0, z = 0) => {
      const spec = CAST[name]
      const a: Actor = spec.kind === 'pet' ? new Pet(spec, has(name)) : new Toy(spec, has(name), has('hands').nodes)
      place(a.object, x, z)
      return stage.add(a) as never
    },
    crowd: (stage, max) => stage.addCrowd(new Crowd(has('nappers').nodes, max)),
    gun: (name) => new Gun(name, has('guns').nodes),
    pedestal: (stage, gun, x, z) => {
      const p = new Pedestal(has('props').nodes, new Gun(gun, has('guns').nodes), stage.fx)
      place(p.object, x, z)
      return stage.add(p)
    },
    block: (stage, n, x, z, color) => {
      const b = new NumberBlock(has('props').nodes, has('words'), n, color)
      place(b.object, x, z)
      return stage.add(b)
    },
    word: (stage, text, o) => stage.add(new Word(has('words'), text, o)),
    cursor: (stage) => stage.add(new Cursor(has('props').nodes, stage.rig.camera)),
    hand: (stage) => stage.add(new Hand(has('props').nodes)),
    house: (bitten) => house(has('props').nodes, bitten),
    piece: (name) => solid(has('kitchen').nodes[name]!),
  }
}
