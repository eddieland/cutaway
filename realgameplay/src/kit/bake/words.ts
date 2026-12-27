// The display face, inflated: a fat front and the ink behind it. They travel as light and shade
// (red), height for the gradient (green) and ink or not (blue); words.ts paints them.

import * as THREE from 'three'

import type { Bundle } from '../format.ts'
import { merge } from './geo.ts'
import { openFont } from './glyph.ts'
import { LACQUER, sculpt, type Sdf, type V3 } from './sdf.ts'
import { thin } from './thin.ts'

/** What a 3D word can say. Captions are type on the page, and can say anything. */
export const LETTERS = '0123456789+-×÷=%!?.,$KMBXHP'

const { max, min, hypot, abs } = Math

export function glyphs(): Bundle {
  const font = openFont()
  const nodes: Record<string, THREE.BufferGeometry> = {}
  const widths: number[] = []
  for (const ch of LETTERS) {
    const g = font(ch)
    const flat = (x: number, y: number): number => g.d(x, y + 0.36)
    const puffy = (T: number, r: number, d0: number, z0: number): Sdf => (x, y, z) => {
      const qx = flat(x, y) - d0 + r, qz = abs(z - z0) - T + r
      return hypot(max(qx, 0), max(qz, 0)) + min(max(qx, qz), 0) - r
    }
    const lo: V3 = [-0.2, -0.72, -0.26], hi: V3 = [g.w + 0.2, 0.62, 0.28]
    const ink = (on: number) => (p: THREE.Vector3, _n: THREE.Vector3, out: THREE.Color) => out.setRGB(1, max(0, min(1, (p.y + 0.36) / 0.72)), on)
    nodes[ch] = thin(merge(
      sculpt(puffy(0.12, 0.085, 0.012, 0.06), lo, hi, { cell: 0.03, paint: ink(0), mat: LACQUER, ao: 0.1, aoPower: 0 }),
      sculpt(puffy(0.09, 0.05, 0.095, -0.06), lo, hi, { cell: 0.036, paint: ink(1), mat: [0.3, 0, 0.5, 0], ao: 0.1, aoPower: 0 }),
    ), 760, 0.016)
    widths.push(g.w)
  }
  return { nodes, grids: { widths: new Float32Array(widths) } }
}
