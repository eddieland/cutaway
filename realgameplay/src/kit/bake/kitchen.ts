// The Duke's kitchen: the wall behind his oven, the frame of the oven itself (what is inside it is the
// game's), the pins that hold it shut, and dinner. Dinner is drawn an inch high on a phone and in
// dozens, so each dish is one bold shape in its own colours: you know it before you see it.

import * as THREE from 'three'

import { rng } from '../../games/rng.ts'
import type { Bundle } from '../format.ts'
import { merge, put, rbox, round, skin, sweep, turn } from './geo.ts'
import { ball, blend, box, carve, CHROME, egg, fade, GOLD, LACQUER, limb, MATTE, ring, sculpt, SOFT, union, VINYL, type Mat, type Paint, type Sdf, type V3 } from './sdf.ts'
import { thin } from './thin.ts'

const { PI, max, min, hypot, abs, sin, cos } = Math
const pill = (w: number, h: number, d: number, r: number, paint: Paint, p: V3, mat: Mat = LACQUER, seg = 2): THREE.BufferGeometry => put(rbox(w, h, d, r, paint, mat, seg), { p })
const bead = (r: number, paint: Paint, p: V3, mat: Mat = LACQUER, n = 10): THREE.BufferGeometry => skin(new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)), paint, mat).translate(...p)

// Dinner. Everything fits a ball of radius 1 and shows its good side to +z.

function burger(): THREE.BufferGeometry {
  const seeds: THREE.BufferGeometry[] = []
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, r = 0.2 + 0.5 * ((i * 0.37) % 1)
    seeds.push(put(skin(new THREE.SphereGeometry(0.075, 6, 5).scale(0.7, 0.6, 1.2), '#fff6d8', LACQUER), { p: [cos(a) * r, 0.82 - r * r * 0.34, sin(a) * r], r: [0, a, 0] }))
  }
  const leaf: Sdf = (x, y, z) => {
    const a = Math.atan2(z, x), r = hypot(x, z)
    return max(r - 0.98 - 0.05 * sin(a * 9), abs(y + 0.02 - 0.07 * sin(a * 9) * max(0, r - 0.4)) - 0.07) * 0.7
  }
  return merge(
    turn([[0, -0.72], [0.72, -0.7], [0.88, -0.58], [0.9, -0.42], [0.8, -0.34], [0, -0.33]], fade('#d9781f', '#ffc061', -0.7, -0.3), VINYL, 24, 2),
    turn([[0.6, -0.38], [0.92, -0.36], [0.98, -0.22], [0.92, -0.08], [0.6, -0.06]], '#7a3216', SOFT, 24, 2),
    put(rbox(1.36, 0.09, 1.36, 0.04, '#ffd21f', LACQUER, 1), { p: [0, -0.03, 0], r: [0, 0.6, 0] }),
    sculpt(leaf, [-1.2, -0.25, -1.2], [1.2, 0.25, 1.2], { cell: 0.07, paint: '#5fd43a', mat: LACQUER, ao: 0.1 }),
    turn([[0.55, 0.06], [0.84, 0.06], [0.88, 0.13], [0.84, 0.18], [0.5, 0.18]], '#ff4a3a', LACQUER, 24, 1),
    turn([[0, 0.14], [0.86, 0.15], [0.95, 0.26], [0.88, 0.52], [0.6, 0.76], [0.28, 0.85], [0, 0.87]], fade('#e88a28', '#ffca70', 0.15, 0.8), LACQUER, 26, 3),
    ...seeds,
  ).rotateX(0.32)
}

function donut(): THREE.BufferGeometry {
  const bits: THREE.BufferGeometry[] = [], colors = ['#ffffff', '#ffe23d', '#4de3ff', '#7dff8a', '#8a3dff']
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4, r = 0.6 + 0.2 * (((i * 7) % 5) / 4 - 0.5) * 2
    bits.push(put(rbox(0.2, 0.075, 0.075, 0.035, colors[i % 5]!, LACQUER, 1), { p: [cos(a) * r, sin(a) * r, 0.44 - 0.5 * (r - 0.6) ** 2 * 6], r: [0, 0, a * 3.1] }))
  }
  const dough = ring([0, 0, 0], 0.62, 0.36, [PI / 2, 0, 0])
  const ice: Sdf = (x, y, z) => {
    const a = Math.atan2(y, x), r = hypot(x, y)
    return max(dough(x, y, z) - 0.055, 0.06 + 0.06 * sin(a * 6 + 1) * (r > 0.62 ? 1 : 0.4) - z)
  }
  return merge(
    sculpt(dough, [-1.1, -1.1, -0.5], [1.1, 1.1, 0.5], { cell: 0.08, paint: fade('#d8792a', '#f6b45e', -0.4, 0.2, 'z'), mat: VINYL }),
    sculpt(ice, [-1.15, -1.15, -0.2], [1.15, 1.15, 0.55], { cell: 0.06, paint: '#ff5fb0', mat: LACQUER, ao: 0.08 }), ...bits,
  )
}

function drumstick(): THREE.BufferGeometry {
  const meat = blend(0.18, egg([-0.24, 0.2, 0], [0.62, 0.56, 0.52], [0, 0, -0.75]), limb([-0.1, 0.06, 0], [0.42, -0.42, 0], 0.4, 0.17))
  return merge(
    sculpt(meat, [-1.1, -0.9, -0.8], [0.9, 1.1, 0.8], { cell: 0.06, paint: (p, _n, out) => void out.set('#ffa03a').lerp(new THREE.Color('#b8480f'), max(0, min(1, 0.5 + 0.8 * p.x * 0.4 - p.y * 0.55 + 0.1 * sin(p.x * 14) * sin(p.y * 13)))), mat: LACQUER, ao: 0.1 }),
    sculpt(blend(0.06, limb([0.3, -0.3, 0], [0.68, -0.68, 0], 0.1), ball([0.82, -0.66, 0], 0.15), ball([0.66, -0.82, 0], 0.15)), [0, -1.1, -0.3], [1.1, 0, 0.3], { cell: 0.05, paint: '#fff8ea', mat: LACQUER, ao: 0.05 }),
  )
}

function pizza(): THREE.BufferGeometry {
  // Its point is down, its crust up.
  const half = 0.5, wedge: Sdf = (x, y, z) => max(abs(x) * cos(half) - (y + 0.95) * sin(half), hypot(x, y + 0.95) - 1.62, abs(z) - 0.12) * 0.9
  const drip: Sdf = (x, y, z) => blend(0.05, (a, b, c) => max(wedge(a, b, c - 0.1) + 0.02, 0.0 - c), limb([-0.35, 0.05, 0.12], [-0.4, -0.28, 0.1], 0.08), limb([0.12, -0.7, 0.12], [0.1, -0.98, 0.1], 0.07))(x, y, z)
  const crust: V3[] = Array.from({ length: 7 }, (_, i) => { const a = -0.56 + (i / 6) * 1.12; return [sin(a) * 1.62, cos(a) * 1.62 - 0.95, 0] })
  const slice = (x: number, y: number): THREE.BufferGeometry => put(turn([[0.23, -0.03], [0.23, 0.03], [0.19, 0.07], [0, 0.07]], '#e8372c', LACQUER, 14, 1), { p: [x, y, 0.27], r: [PI / 2, 0, 0] })
  return merge(
    sculpt(wedge, [-1.1, -1.2, -0.3], [1.1, 0.9, 0.3], { cell: 0.07, paint: '#e39a45', mat: VINYL }),
    sculpt(drip, [-1.1, -1.2, -0.3], [1.1, 0.9, 0.45], { cell: 0.06, paint: '#ffd94a', mat: LACQUER, ao: 0.06 }),
    sweep(crust, round(0.19, 0.1), fade('#c4691f', '#f5b05a', 0.4, 0.8), VINYL, 12, 10),
    slice(-0.24, 0.3), slice(0.28, 0.18), slice(0, -0.25),
  ).scale(0.96, 0.96, 0.96)
}

function cheese(): THREE.BufferGeometry {
  const body: Sdf = (x, y, z) => max(abs(y) - 0.44, -x * 0.42 - z * 0.908 - 0.44, -x * 0.42 + z * 0.908 - 0.44, x - 0.72, hypot(x + 0.5, z) - 1.42) - 0.06
  const holes = union(ball([0.1, 0.22, 0.62], 0.2), ball([-0.42, -0.2, 0.45], 0.16), ball([0.5, -0.18, 0.8], 0.17), ball([0.75, 0.2, 0.2], 0.2), ball([0.2, 0.5, 0], 0.22), ball([-0.4, 0.5, 0.05], 0.14))
  return sculpt(carve(0.03, body, holes), [-1.4, -0.7, -1.3], [1.1, 0.7, 1.3], { cell: 0.06, paint: (_p, n, out) => void out.set(n.y > 0.8 || n.y < -0.8 ? '#ffe25a' : '#ffc21a'), mat: LACQUER, ao: 0.16 })
    .translate(0.12, 0, 0).rotateX(0.42).scale(0.92, 0.92, 0.92)
}

function cupcake(): THREE.BufferGeometry {
  const cup = new THREE.Color('#25c8ff'), white = new THREE.Color('#ffffff')
  return merge(
    turn([[0, -0.85], [0.5, -0.85], [0.72, -0.1], [0.66, -0.06], [0, -0.06]], (p, _n, out) => void out.copy(Math.floor((Math.atan2(p.z, p.x) / PI + 1) * 8) % 2 ? cup : white), LACQUER, 32, 1),
    turn([[0.6, -0.14], [0.84, -0.08], [0.88, 0.06], [0.7, 0.18], [0.72, 0.26], [0.7, 0.36], [0.5, 0.45], [0.5, 0.53], [0.44, 0.62], [0.2, 0.72], [0, 0.78]], fade('#ffb3dc', '#fff0fa', -0.1, 0.7), LACQUER, 24, 3),
    bead(0.2, '#ff1f4f', [0.04, 0.84, 0.05], LACQUER, 14),
  ).rotateX(0.2)
}

/** What holds a room shut. The rod is one metre along +y, to be stretched; the point ends at the origin. */
const pinRod = (): THREE.BufferGeometry => skin(new THREE.CylinderGeometry(1, 1, 1, 16, 1, true).translate(0, 0.5, 0), fade('#b9c4e8', '#ffffff', 0, 1), CHROME)
const pinTip = (): THREE.BufferGeometry => turn([[0, 0], [0.45, 0.16], [0.86, 0.75], [1, 1.5], [1, 2]], '#ffffff', CHROME, 16, 2)
/** The handle, where a finger wants to go: a fat ring on a collar. The rod comes in from below. */
const pinRing = (): THREE.BufferGeometry => merge(
  sculpt(ring([0, 0.4, 0], 0.27, 0.095, [PI / 2, 0, 0]), [-0.5, -0.1, -0.2], [0.5, 0.9, 0.2], { cell: 0.035, paint: fade('#ff9d00', '#ffe23d', 0.1, 0.7), mat: LACQUER, ao: 0.08 }),
  turn([[0, -0.16], [0.16, -0.16], [0.21, -0.12], [0.21, -0.04], [0.16, 0], [0.14, 0.05], [0.16, 0.1], [0.1, 0.16], [0, 0.17]], '#ff2f78', LACQUER, 20, 2),
)

function fork(): THREE.BufferGeometry {
  const tines = [-0.09, -0.03, 0.03, 0.09].map((x) => limb([x, 0.62, 0], [x, 0.84, 0.03], 0.017, 0.012))
  return merge(
    sculpt(blend(0.03, limb([0, 0.05, 0], [0, 0.5, 0], 0.026, 0.02), limb([-0.08, 0.61, 0], [0.08, 0.61, 0], 0.028), limb([0, 0.48, 0], [0, 0.6, 0], 0.03, 0.05), ...tines), [-0.2, -0.05, -0.12], [0.2, 0.95, 0.14], { cell: 0.018, paint: '#ffffff', mat: CHROME, ao: 0.03 }),
    turn([[0, -0.18], [0.04, -0.17], [0.05, -0.05], [0.038, 0.1], [0.026, 0.13], [0, 0.13]], fade('#e0125e', '#ff6fa8', -0.15, 0.1), LACQUER, 14, 2),
  )
}

/** A chef's hat for a head 0.8 wide, standing on the origin. */
function toque(): THREE.BufferGeometry {
  const puffs: Sdf[] = [egg([0, 0.62, 0], [0.42, 0.24, 0.4])]
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * PI * 2
    puffs.push(egg([cos(a) * 0.3, 0.6 + 0.03 * sin(i * 3), sin(a) * 0.3], [0.21, 0.22, 0.21]))
  }
  return merge(
    turn([[0.3, 0], [0.35, 0], [0.36, 0.05], [0.33, 0.44], [0.28, 0.46]], fade('#c9d4ff', '#ffffff', -0.1, 0.4), VINYL, 28, 1),
    turn([[0.345, 0.05], [0.375, 0.06], [0.375, 0.15], [0.342, 0.16]], '#ff2f78', LACQUER, 28, 1),
    sculpt(blend(0.05, ...puffs), [-0.7, 0.2, -0.7], [0.7, 1.05, 0.7], { cell: 0.045, paint: fade('#cfd8ff', '#ffffff', 0.42, 0.72), mat: VINYL, ao: 0.14 }),
  )
}

/** The oven's frame, around a front 7.44 wide and 10.2 high: a foot of boulders, a side of cobbles left
 *  and right, and a copper hearth on top for the cook to lean on. */
function frame(): THREE.BufferGeometry {
  const r = rng(12), parts: THREE.BufferGeometry[] = []
  const stone = (w: number, h: number, d: number, p: V3): THREE.BufferGeometry => {
    const a = new THREE.Color(['#8b6bd8', '#7a59c9', '#9a7be6', '#6d4fbd'][Math.floor(r() * 4)]!)
    return put(rbox(w, h, d, min(w, h, d) * 0.34, (q, _n, out) => void out.copy(a).multiplyScalar(0.72 + 0.28 * max(0, min(1, q.y / h + 0.5))), VINYL, 3), { p, r: [0, 0, (r() - 0.5) * 0.05] })
  }
  for (const s of [1, -1]) for (let y = -0.1; y < 10; ) {
    const h = 0.62 + r() * 0.4
    parts.push(stone(0.62, h, 1.5, [s * (3.86 + r() * 0.05), y + h / 2, -0.45]))
    y += h + 0.02
  }
  for (let i = 0; i < 7; i++) parts.push(stone(1.22, 0.74, 1.9, [(i - 3) * 1.2, -0.4 + (i % 2) * 0.03, -0.3]))
  for (let i = 0; i < 6; i++) parts.push(stone(1.5, 0.6, 2.3, [(i - 2.5) * 1.5, -1.0, -0.2]))
  // The hearth.
  const long = 8.5
  const bar = (R: number, y: number, z: number, paint: Paint, mat: Mat): THREE.BufferGeometry => put(sweep([[-long / 2, 0, 0], [0, 0, 0], [long / 2, 0, 0]], round(R, 0.02), paint, mat, 24, 16), { p: [0, y, z] })
  parts.push(
    pill(long, 0.34, 2.3, 0.12, fade('#c2551c', '#ffa04a', -0.17, 0.17), [0, 10.32, -0.35], [0.24, 0.75, 0.7, 0], 3), bar(0.17, 10.46, 0.72, '#ffb566', GOLD),
    pill(long - 0.3, 0.2, 2.0, 0.08, '#5b2a9a', [0, 10.1, -0.35], LACQUER, 2),
  )
  for (let i = 0; i < 9; i++) parts.push(bead(0.085, '#ffe08a', [(i - 4) * 0.98, 10.3, 0.82], GOLD, 10))
  return merge(...parts)
}

/** The wall behind: tiles, a shelf, what hangs from it, and a window with the moon in it. */
function wall(): THREE.BufferGeometry {
  const r = rng(31), parts: THREE.BufferGeometry[] = []
  // Bare plaster behind the oven; tiles only where they show.
  parts.push(pill(16, 30, 0.4, 0.1, '#2c7f9a', [0, 5, -4.4], MATTE, 1))
  for (let j = 0; j < 9; j++) for (let i = -5; i <= 5; i++) {
    const c = (i + j) % 2 ? '#7be0d6' : '#e6fff4'
    parts.push(pill(0.98, 0.98, 0.16, 0.07, fade(c === '#e6fff4' ? '#b6ecdf' : '#4fc3c4', c, -0.5, 0.5), [i * 1.02, 8.9 + j * 1.02, -4.15], [0.12, 0, 1, 0], 1))
  }
  const S = 14.35
  // A rail with pans, and a string of sausages on it.
  parts.push(sweep([[-5.4, S, -3.3], [0, S, -3.3], [5.4, S, -3.3]], round(0.06, 0.02), '#ffb566', GOLD, 12, 10))
  const pan = (x: number, k: number, paint: Paint, deep: string): void => {
    const g = merge(
      put(turn([[0, -0.1], [0.42, -0.1], [0.52, 0.06], [0.56, 0.1], [0.5, 0.1], [0.4, -0.03], [0, -0.04]], paint, GOLD, 28, 2), { r: [PI / 2, 0, 0] }),
      put(turn([[0, 0], [0.4, 0]], deep, LACQUER, 24, 1), { p: [0, 0, -0.02], r: [PI / 2, 0, 0] }),
      pill(0.11, 0.8, 0.06, 0.03, '#4a2a7a', [0, 0.92, 0]), skin(new THREE.TorusGeometry(0.09, 0.03, 8, 14), '#ffb566', GOLD).translate(0, 1.38, 0),
    )
    parts.push(put(g, { p: [x, S - 1.42 * k, -3.2], r: [0, 0, (r() - 0.5) * 0.14], s: k }))
  }
  pan(-3.15, 1, fade('#c2551c', '#ffa04a', -0.5, 0.5, 'z'), '#ff9c4a')
  pan(-1.95, 0.76, '#ffd0a0', '#e07a34')
  pan(3.35, 0.92, fade('#c2551c', '#ffa04a', -0.5, 0.5, 'z'), '#ff9c4a')
  for (let i = 0; i < 6; i++) {
    const u = i / 5, x = 1.1 + u * 1.7, y = S - 0.25 - 1.0 * sin(u * PI)
    parts.push(put(sweep([[-0.2, 0.04, 0], [0, 0, 0], [0.2, 0.04, 0]], round(0.12, 0.3), fade('#a8281c', '#ff7a4f', -0.12, 0.1), LACQUER, 8, 10), { p: [x, y, -3.2], r: [0, 0, -1.25 * cos(u * PI)] }))
  }
  // The window: night, and it is long past dinner.
  const W: V3 = [-3.05, 11.4, -4]
  parts.push(
    pill(1.9, 2.1, 0.24, 0.1, '#ffffff', W), pill(1.6, 1.8, 0.2, 0.06, fade('#4a35c9', '#1b1b7a', -0.9, 0.9), [W[0], W[1], W[2] + 0.08], [0.3, 0, 0.4, 0.35]),
    put(skin(new THREE.SphereGeometry(0.36, 18, 12).scale(1, 1, 0.3), '#fff6c8', [0.5, 0, 0.2, 0.7]), { p: [W[0] + 0.25, W[1] + 0.3, W[2] + 0.2] }),
    pill(0.1, 1.9, 0.12, 0.04, '#ffffff', [W[0], W[1], W[2] + 0.2]), pill(1.7, 0.1, 0.12, 0.04, '#ffffff', [W[0], W[1], W[2] + 0.2]), pill(2.2, 0.16, 0.5, 0.06, '#ffffff', [W[0], W[1] - 1.1, W[2] + 0.2]),
  )
  // The shelf across from it.
  parts.push(pill(2.4, 0.16, 0.8, 0.06, fade('#8a4a1c', '#e09a4f', -0.08, 0.08), [3.05, 11.35, -3.7]))
  const jar = (x: number, c: string, h: number, lid: string): void => void parts.push(turn([[0, 0], [0.24, 0], [0.27, 0.06], [0.27, h - 0.1], [0.2, h], [0, h]], c, [0.08, 0, 1, 0], 18, 2).translate(x, 11.43, -3.65), turn([[0, 0], [0.22, 0], [0.23, 0.06], [0.2, 0.13], [0, 0.14]], lid, LACQUER, 18, 2).translate(x, 11.43 + h - 0.02, -3.65))
  jar(2.25, '#ff4a6e', 0.62, '#ffffff')
  jar(2.86, '#ffcf1f', 0.86, '#ff2f78')
  jar(3.46, '#6be06a', 0.56, '#ffffff')
  jar(4.0, '#b06bff', 0.76, '#ffcf1f')
  // The floor in front, for the oven to stand on.
  for (let i = 0; i < 9; i++) parts.push(pill(1.16, 0.2, 9, 0.05, ['#d98a45', '#c97a38', '#e39a55'][i % 3]!, [(i - 4) * 1.18, -1.42, 0.4], VINYL, 1))
  return merge(...parts)
}

export function kitchen(): Bundle {
  return {
    nodes: {
      burger: thin(burger(), 700, 0.05), donut: thin(donut(), 700, 0.05), drumstick: thin(drumstick(), 420, 0.02),
      pizza: thin(pizza(), 600, 0.05), cheese: thin(cheese(), 560, 0.05), cupcake: thin(cupcake(), 600, 0.05),
      pinRod: thin(pinRod()), pinTip: thin(pinTip(), 300, 0.01), pinRing: thin(pinRing(), 900, 0.006),
      fork: thin(fork(), 600, 0.004), toque: thin(toque(), 1200, 0.008),
      frame: thin(frame(), 9000, 0.02), wall: thin(wall(), 15000, 0.02),
    },
    grids: {},
  }
}
