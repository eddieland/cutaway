// The eight guns as things to look at: which of the kit's toys each tier is, how big, what it fires,
// and the gold one. The numbers that matter are in sim.ts.

import * as THREE from 'three'

import { CANDY, type Gun, type GunName, type Kit } from '../../kit/index.ts'
import { MAX_TIER } from './sim.ts'

interface Look {
  gun: GunName
  /** Bigger than life: he is seen from behind. */
  scale: number
  /** What flies out. */
  ball: number
  colors: readonly string[]
}
const FIZZ = ['#ffd23f', '#ff9a2f', '#ffef9a'], GOLDEN = ['#ffe23d', '#ffb51a', '#fff6c0']
const LOOKS: readonly Look[] = [
  { gun: 'popgun', scale: 2.3, ball: 0.1, colors: ['#e08a4a'] },
  { gun: 'fizzer', scale: 1.2, ball: 0.17, colors: FIZZ },
  { gun: 'fizzer', scale: 1.75, ball: 0.2, colors: ['#25c8ff', '#8fefff', '#ffffff'] },
  { gun: 'gobstopper', scale: 1.05, ball: 0.25, colors: CANDY },
  { gun: 'gobstopper', scale: 1.2, ball: 0.25, colors: CANDY },
  { gun: 'gobstopper', scale: 1.34, ball: 0.33, colors: CANDY },
  { gun: 'gobstopper', scale: 1.46, ball: 0.29, colors: CANDY },
  { gun: 'gobstopper', scale: 1.56, ball: 0.33, colors: GOLDEN },
]
export const lookOf = (tier: number): Look => LOOKS[Math.min(Math.max(tier, 1), MAX_TIER) - 1]!

let gold: THREE.BufferGeometry | undefined
/** The same toy, in gold from end to end. */
function gild(gun: Gun): void {
  const body = gun.object.children[0]
  if (!(body instanceof THREE.Mesh)) return
  const from = body.geometry as THREE.BufferGeometry
  if (!gold) {
    gold = new THREE.BufferGeometry()
    for (const k of ['position', 'normal']) gold.setAttribute(k, from.getAttribute(k))
    gold.setIndex(from.index)
    const C = from.getAttribute('color'), n = C.count, out = new Float32Array(n * 3), mat = new Float32Array(n * 4)
    const low = new THREE.Color('#ff8a00'), high = new THREE.Color('#fff27a'), c = new THREE.Color()
    for (let i = 0; i < n; i++) {
      c.copy(low).lerp(high, Math.min(1, C.getX(i) * 0.5 + C.getY(i) * 0.8)).toArray(out, i * 3)
      mat.set([0.16, 1, 0.6, 0.05], i * 4)
    }
    gold.setAttribute('color', new THREE.BufferAttribute(out, 3))
    gold.setAttribute('aMat', new THREE.BufferAttribute(mat, 4))
  }
  body.geometry = gold
}

/** Dress a gun as its tier. */
export function dress(gun: Gun, tier: number, more = 1): Gun {
  const scale = lookOf(tier).scale * more
  // Its own numbers, not the ones every gun of the kind shares.
  ;(gun as { spec: Gun['spec'] }).spec = { ...gun.spec, scale }
  gun.object.scale.setScalar(scale)
  if (tier >= MAX_TIER) gild(gun)
  return gun
}
export const gunOf = (kit: Kit, tier: number): Gun => dress(kit.gun(lookOf(tier).gun), tier)
