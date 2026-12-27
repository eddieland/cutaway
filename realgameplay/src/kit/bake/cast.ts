// The cast, sculpted. Every one of them is ours. The numbers that are not shape (where the eyes sit,
// how long an arm is) are in ../cast.ts.

import * as THREE from 'three'

import { NAPPER_FACE } from '../cast.ts'
import { Face, FEEL, GRID, SPAN, type Expr, type FaceSpec } from '../face.ts'
import type { Bundle, Model } from '../format.ts'
import { bands, merge, put, round, skin, sweep, turn } from './geo.ts'
import {
  ball, blend, both, box, carve, egg, fade, GLOW, GOLD, grow, LACQUER, limb, lock, mirror, ring, sculpt, shell, SKIN, smin, union, VINYL,
  type Paint, type Sdf, type V3,
} from './sdf.ts'
import { thin } from './thin.ts'

const { exp, max, min, sin, cos, hypot, abs } = Math

/** The front of a head as a map, marched once, for the face to slide on. */
export function heights(head: Sdf): Float32Array {
  const z = new Float32Array(GRID * GRID)
  for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
    const x = (i / (GRID - 1) - 0.5) * 2 * SPAN, y = (j / (GRID - 1) - 0.5) * 2 * SPAN
    let at = 1.6
    for (let s = 0; s < 40; s++) {
      const d = head(x, y, at)
      if (d < 0.002 || at < -0.4) break
      at -= max(d * 0.9, 0.002)
    }
    z[j * GRID + i] = max(at, -0.4)
  }
  return z
}

/** Skin: a warm gradient with flushed cheeks, nose and ears. */
function complexion(base: string, light: string, flush: string, spots: readonly (readonly [number, number, number, number, number])[]): Paint {
  const a = new THREE.Color(base), b = new THREE.Color(light), f = new THREE.Color(flush)
  return (p, _n, out) => {
    out.copy(a).lerp(b, max(0, min(1, (p.y + 0.45) / 0.8)))
    for (const [x, y, z, r, k] of spots) {
      const dx = abs(p.x) - x, dy = p.y - y, dz = p.z - z
      out.lerp(f, k * exp(-(dx * dx + dy * dy + dz * dz) / (r * r)))
    }
  }
}

function sneaker(upper: Paint, sole: string, cap: string, lace: string): THREE.BufferGeometry {
  const last = blend(0.12, egg([0, 0.1, 0.15], [0.145, 0.115, 0.17]), egg([0, 0.12, -0.05], [0.12, 0.13, 0.13]))
  const cut = (y0: number, y1: number): Sdf => (_x, y) => max(y0 - y, y - y1)
  const lo: V3 = [-0.24, -0.03, -0.26], hi: V3 = [0.24, 0.32, 0.4]
  const o = { cell: 0.021, ao: 0.06 }
  return merge(
    sculpt(both(0.03, last, cut(0.045, 1)), lo, hi, { ...o, paint: upper, mat: LACQUER }),
    sculpt(both(0.035, grow(last, 0.028), cut(0, 0.085)), lo, hi, { ...o, paint: sole, mat: VINYL }),
    sculpt(both(0.02, grow(last, 0.018), (_x, y, z) => 0.2 - z + max(0, 0.05 - y)), lo, hi, { ...o, paint: cap, mat: LACQUER }),
    sweep([[-0.07, 0.2, 0.09], [0, 0.235, 0.085], [0.07, 0.2, 0.09]], round(0.018), lace, VINYL, 8, 6),
    sweep([[-0.075, 0.175, 0.15], [0, 0.21, 0.145], [0.075, 0.175, 0.15]], round(0.018), lace, VINYL, 8, 6),
    turn([[0.1, 0.17], [0.135, 0.19], [0.14, 0.22], [0.11, 0.24], [0.07, 0.23]], cap, VINYL, 18, 2).translate(0, 0, -0.05),
  )
}

/** MILO PLUME: a courier with a breaking wave for hair and a jacket like a stack of tyres. */
export function milo(): Bundle {
  const socket = mirror(egg([0.185, 0.045, 0.47], [0.17, 0.2, 0.1]))
  const head = blend(0.035,
    carve(0.09,
      blend(0.16, egg([0, 0.1, -0.01], [0.465, 0.42, 0.43]), egg([0, -0.17, 0.05], [0.455, 0.3, 0.385]), egg([0, -0.36, 0.2], [0.15, 0.1, 0.13])),
      socket),
    egg([0, -0.08, 0.455], [0.088, 0.062, 0.085]),
    carve(0.03, mirror(egg([0.475, -0.03, -0.02], [0.075, 0.135, 0.1], [0, 0.35, -0.12])), mirror(egg([0.535, -0.03, 0.03], [0.05, 0.08, 0.055], [0, 0.35, -0.12]))),
  )
  const skinTone = complexion('#b4552f', '#ec9a62', '#ff3f3f', [[0.3, -0.13, 0.36, 0.13, 0.6], [0, -0.075, 0.55, 0.08, 0.5], [0.54, -0.03, 0.02, 0.09, 0.55]])
  // The wave: fat locks rolling up from the brow and over the crown into one crest that curls.
  const roll = (z: number, h: number, r: number): Sdf => {
    const zz = (t: number): number => (z * (1 - t) + (0.06 + z * 0.13) * t)
    return lock([
      [-0.42, 0.14, zz(0) * 0.7 - 0.08], [-0.4, 0.4, zz(0.05) * 0.95], [-0.2, 0.6 + h, zz(0.15)], [0.1, 0.68 + h, zz(0.3)], [0.4, 0.62 + h * 0.8, zz(0.6)], [0.62, 0.7 + h * 0.4, zz(0.85)], [0.68, 0.88 + h * 0.3, zz(0.95)], [0.55, 0.99 + h * 0.2, zz(1)], [0.45, 0.92 + h * 0.2, zz(1)],
    ], (u) => r * (1 - 0.88 * max(0, (u - 0.3) / 0.7) ** 1.35) * (0.12 + 0.88 * min(1, u * 3.6)), 30)
  }
  const cap = carve(0.04, egg([0, 0.15, -0.055], [0.5, 0.45, 0.465]), egg([0, -0.14, 0.46], [0.56, 0.52, 0.42]), mirror(egg([0.5, -0.08, 0.05], [0.14, 0.17, 0.15])), (_x, y) => y + 0.1)
  // Back of the head: one mass combed around the skull and up into the wave, cropped short enough
  // to show his ears and his neck. Nothing back there hangs or points down.
  const back = (from: number, to: number, r: number): Sdf => {
    const at = (az: number, el: number): V3 => {
      const e = el * Math.PI / 180, a = az * Math.PI / 180
      return [sin(a) * cos(e) * 0.475, 0.15 + sin(e) * 0.43, -0.055 - cos(a) * cos(e) * 0.44]
    }
    return lock([0, 0.25, 0.5, 0.75, 1].map((u) => at(-72 + 144 * u, from + (to - from) * u ** 1.4)), (u) => r * round(1, 0.3)(u), 22)
  }
  const hairF = blend(0.032, cap,
    roll(0.36, -0.08, 0.13), roll(0.21, 0.02, 0.16), roll(0.02, 0.08, 0.18), roll(-0.18, 0.02, 0.17), roll(-0.33, -0.1, 0.14),
    egg([-0.03, 0.46, 0], [0.33, 0.2, 0.34]),
    back(-14, 2, 0.1), back(6, 32, 0.12), back(28, 58, 0.13))
  const deep = new THREE.Color('#1b1fc4'), mid = new THREE.Color('#2f6bff'), foam = new THREE.Color('#5fe6ff')
  const hair = sculpt(hairF, [-0.74, -0.6, -0.86], [0.9, 1.2, 0.62], {
    cell: 0.0265, mat: LACQUER, ao: 0.12,
    paint: (p, _n, out) => {
      const t = max(0, min(1, (p.y + 0.35) / 1.0))
      out.copy(deep).lerp(mid, t)
      out.lerp(foam, max(0, min(1, (p.y - 0.42 + p.x * 0.45) / 0.55)) ** 1.4)
    },
  })
  const puff = (y: number, rx: number, rz: number): Sdf => egg([0, y, 0], [rx, 0.105, rz])
  const jacketF = blend(0.03, puff(0.05, 0.265, 0.235), puff(0.19, 0.285, 0.25), puff(0.33, 0.255, 0.225), egg([0, 0.2, 0], [0.22, 0.24, 0.19]), mirror(egg([0.215, 0.355, 0], [0.125, 0.115, 0.125])))
  const lo: V3 = [-0.45, -0.25, -0.5], hi: V3 = [0.45, 0.62, 0.45]
  const body = merge(
    sculpt(jacketF, lo, hi, { cell: 0.024, paint: fade('#ffa800', '#ffe81f', -0.02, 0.3), mat: LACQUER, ao: 0.1 }),
    sculpt(ring([0, 0.445, 0], 0.15, 0.075, undefined, 1.1, 1), lo, hi, { cell: 0.024, paint: fade('#e6005c', '#ff4f8f', 0.38, 0.5), mat: LACQUER, ao: 0.1 }),
    sculpt(blend(0.05, egg([0, -0.09, 0], [0.225, 0.12, 0.2]), mirror(egg([0.12, -0.14, 0], [0.12, 0.1, 0.13]))), lo, hi, { cell: 0.024, paint: fade('#241a78', '#4a34d6', -0.2, 0), mat: VINYL }),
    sculpt(ring([0, -0.035, 0], 0.205, 0.042, undefined, 1.1, 0.98), lo, hi, { cell: 0.022, paint: '#ff2f78', mat: VINYL }),
    // Zip and a pull.
    sweep([[0, 0.4, 0.225], [0, 0.33, 0.232], [0, 0.19, 0.256], [0, 0.05, 0.24], [0, -0.01, 0.215]], round(0.017), '#ffd23f', GOLD, 16, 8),
    turn([[0, -0.05], [0.028, -0.04], [0.03, 0], [0.015, 0.03], [0, 0.035]], '#ffd23f', GOLD, 12, 2).translate(0, 0.33, 0.262),
    // The courier pack: mint, with a flap, a clasp and straps.
    sculpt(box([0, 0.19, -0.31], [0.2, 0.21, 0.115], 0.09), lo, hi, { cell: 0.024, paint: fade('#00a88f', '#35f0c0', 0, 0.4), mat: LACQUER, ao: 0.1 }),
    sculpt(blend(0.01, box([0, 0.31, -0.325], [0.215, 0.115, 0.13], 0.075), box([0, 0.2, -0.43], [0.075, 0.075, 0.03], 0.028)), [-0.45, -0.1, -0.6], hi, { cell: 0.022, paint: fade('#0fbf9f', '#8dffdf', 0.15, 0.42), mat: LACQUER, ao: 0.08 }),
    put(turn([[0, -0.02], [0.05, -0.012], [0.052, 0.01], [0.035, 0.026], [0, 0.03]], '#ffd23f', GOLD, 18, 2), { p: [0, 0.17, -0.465], r: [-Math.PI / 2, 0, 0] }),
    ...[1, -1].map((s) => sweep([[s * 0.15, 0.38, -0.22], [s * 0.17, 0.47, -0.06], [s * 0.165, 0.42, 0.14], [s * 0.18, 0.25, 0.235], [s * 0.25, 0.12, 0.13], [s * 0.2, 0.08, -0.26]], () => 0.032, '#0b8f86', VINYL, 24, 8)),
  )
  return {
    nodes: {
      head: thin(sculpt(head, [-0.66, -0.62, -0.56], [0.66, 0.64, 0.66], { cell: 0.027, paint: skinTone, mat: SKIN, ao: 0.1 }), 5200, 0.003),
      hair: thin(hair, 5600, 0.008),
      body: thin(body, 4600, 0.008),
      foot: thin(sneaker(fade('#00a08c', '#2fe6bd', 0.05, 0.24), '#ffd84a', '#ffe98a', '#fff6d0'), 900, 0.008),
    },
    grids: { heights: heights(head) },
  }
}

/** DUKE GRUMBO: up past his bedtime, in a quilted robe, sleep mask pushed up between his horns. */
export function grumbo(): Bundle {
  const head = blend(0.03,
    blend(0.2, egg([0, 0.24, -0.04], [0.37, 0.35, 0.34]), egg([0, -0.17, 0.05], [0.56, 0.33, 0.44]), egg([0, -0.38, 0.24], [0.22, 0.1, 0.16])),
    carve(0.03, blend(0.06, egg([0, 0.005, 0.46], [0.1, 0.085, 0.11]), mirror(egg([0.09, -0.02, 0.43], [0.075, 0.065, 0.09]))), mirror(ball([0.065, -0.05, 0.535], 0.026))),
    mirror(carve(0.03, lock([[0.3, 0.12, -0.05], [0.5, 0.2, -0.08], [0.7, 0.36, -0.14]], (u) => 0.13 * (1 - 0.85 * u), 8), lock([[0.44, 0.18, 0.05], [0.6, 0.28, -0.02]], (u) => 0.05 * (1 - 0.7 * u), 4))),
  )
  const tone = complexion('#b8003c', '#ff2f45', '#ff8a4a', [[0.36, -0.08, 0.36, 0.13, 0.45], [0, 0.0, 0.56, 0.1, 0.5], [0.6, 0.27, 0, 0.12, 0.4]])
  const lo: V3 = [-0.8, -0.62, -0.6], hi: V3 = [0.8, 0.72, 0.72]
  // Sleep mask, cut out of a shell around the skull so it fits.
  const eyeShape = (x: number, y: number): number => smin(hypot((abs(x) - 0.13) / 1.15, y - 0.425) - 0.1, max(abs(x) - 0.12, abs(y - 0.45) - 0.05), 0.05)
  const off = (d: number, t: number): Sdf => shell(grow(egg([0, 0.24, -0.04], [0.37, 0.35, 0.34]), d), t)
  const lashes = (x: number, y: number): number => {
    const ax = abs(x) - 0.135, r = hypot(ax, y - 0.45)
    const a = Math.atan2(ax, -(y - 0.45))
    const arc = max(abs(r - 0.055) - 0.011, abs(a) - 1.15)
    const k = Math.round(max(-2, min(2, a / 0.5))) * 0.5
    const lx = ax * cos(k) + (y - 0.45) * sin(k), ly = -ax * sin(k) + (y - 0.45) * cos(k)
    return min(arc, max(abs(lx) - 0.009, abs(ly + 0.075) - 0.018))
  }
  const horn = (s: number): THREE.BufferGeometry => sweep(
    [[s * 0.25, 0.42, -0.02], [s * 0.42, 0.58, -0.02], [s * 0.53, 0.8, 0.04], [s * 0.47, 1.0, 0.14], [s * 0.36, 1.06, 0.2]],
    (u) => (0.105 * (1 - 0.88 * u ** 1.3) + 0.009 * sin(u * 46) * (1 - u)) * round(1, 0.05)(u),
    fade('#ff8a1e', '#ffe9b0', 0.45, 0.85), LACQUER, 60, 16)
  const tusk = (s: number): THREE.BufferGeometry => sweep(
    [[s * 0.25, -0.33, 0.4], [s * 0.275, -0.22, 0.5], [s * 0.31, -0.09, 0.53], [s * 0.32, 0.03, 0.5]],
    (u) => 0.058 * (1 - 0.85 * u ** 1.4) * round(1, 0.12)(u), fade('#ffd98a', '#fffbe8', -0.3, -0.05), LACQUER, 20, 14)
  const gear = merge(
    horn(1), horn(-1), tusk(1), tusk(-1),
    sculpt(both(0.03, off(0.035, 0.03), (x, y, z) => max(eyeShape(x, y), -z)), lo, hi, { cell: 0.02, paint: fade('#3a1ec9', '#7a4dff', 0.3, 0.5), mat: LACQUER, ao: 0.06 }),
    sculpt(both(0.015, off(0.062, 0.012), (x, y, z) => max(lashes(x, y), -z)), [-0.32, 0.3, 0], [0.32, 0.62, 0.45], { cell: 0.0085, paint: '#ffe23d', mat: VINYL, ao: 0.02 }),
    sculpt(both(0.015, off(0.016, 0.018), (_x, y) => abs(y - 0.43) - 0.032), lo, hi, { cell: 0.022, paint: '#ff5fb4', mat: VINYL, ao: 0.05 }),
  )
  const flesh = blend(0.2, egg([0, 0.22, 0.04], [0.47, 0.4, 0.4]), egg([0, 0.56, -0.02], [0.41, 0.24, 0.3]))
  const quilt = (x: number, y: number, z: number): number => {
    const a = (Math.atan2(x, z) / Math.PI) * 6, b = y * 4.4
    const f = (t: number): number => abs(t - Math.round(t))
    const g = min(f(a + b), f(a - b))
    return 0.03 * exp(-((g / 0.14) ** 2)) - 0.03 * min(0.5, g)
  }
  const robeForm = blend(0.12, grow(flesh, 0.035), egg([0, -0.08, 0.0], [0.53, 0.34, 0.45]))
  const opening: Sdf = (x, y, z) => max(abs(x + 0.02) - 0.3 * max(0, y - 0.2) ** 0.75, 0.16 - y, -z)
  const robe = both(0.03, carve(0.03, (x, y, z) => robeForm(x, y, z) + quilt(x, y, z), opening), (_x, y) => -0.3 - y)
  const bl: V3 = [-0.75, -0.42, -0.62], bh: V3 = [0.75, 0.95, 0.7]
  const front = (x: number, y: number): number => { let z = 0.9; for (let i = 0; i < 30; i++) z -= max(0.002, robeForm(x, y, z)) * 0.9; return z }
  const collar = (s: number): THREE.BufferGeometry => sweep(
    [[0, 0.8, -0.24], [s * 0.25, 0.8, -0.12], [s * 0.33, 0.7, front(0.33, 0.7) + 0.02], [s * 0.24, 0.5, front(0.24, 0.5) + 0.02], [s * 0.12, 0.31, front(0.12, 0.31) + 0.02], [s * -0.03, 0.15, front(0, 0.15) + 0.02]],
    (u) => (0.082 + 0.007 * sin(u * 70)) * (1 - 0.3 * u) * round(1, 0.05)(u), fade('#ffd3ea', '#fffaf2', 0.1, 0.7), VINYL, 72, 14)
  const rope: Paint = (p, _n, o) => o.set(sin((p.x + p.y + p.z) * 60) > 0 ? '#ffd21f' : '#ff9a00')
  const body = merge(
    sculpt(flesh, bl, bh, { cell: 0.045, paint: fade('#ff5a4e', '#ff9a6a', 0.1, 0.6), mat: SKIN }),
    sculpt(robe, bl, bh, { cell: 0.03, paint: fade('#4a12c8', '#a63dff', -0.25, 0.7), mat: [0.42, 0, 1, 0], ao: 0.1 }),
    collar(1), collar(-1),
    sculpt(both(0.03, shell(grow(robeForm, 0.02), 0.035), (_x, y) => abs(y - 0.13) - 0.045), bl, bh, { cell: 0.028, paint: '#ffc21a', mat: LACQUER }),
    sculpt(egg([-0.02, 0.14, front(0, 0.14) + 0.06], [0.085, 0.07, 0.06]), bl, [0.75, 0.95, 0.8], { cell: 0.02, paint: '#ffc21a', mat: LACQUER }),
    ...[1, -1].map((s) => sweep([[0, 0.12, front(0, 0.12) + 0.07], [s * 0.1, 0.04, front(0.1, 0.04) + 0.07], [s * 0.13, -0.12, front(0.1, -0.1) + 0.05], [s * 0.12, -0.2, front(0.1, -0.15) + 0.05]], (u) => (u > 0.82 ? 0.045 : 0.03) * round(1, 0.08)(u), rope, LACQUER, 40, 10)),
  )
  const slip = blend(0.06, egg([0, 0.11, 0.1], [0.2, 0.13, 0.25]), egg([0, 0.1, -0.08], [0.16, 0.12, 0.16]))
  const foot = merge(
    sculpt(slip, [-0.3, -0.05, -0.3], [0.3, 0.34, 0.45], { cell: 0.03, paint: fade('#ff3f9e', '#ff9bd0', 0, 0.22), mat: VINYL }),
    sculpt(both(0.03, grow(slip, 0.02), (_x, y) => y - 0.05), [-0.3, -0.05, -0.3], [0.3, 0.34, 0.45], { cell: 0.03, paint: '#fff3f8', mat: VINYL }),
    ...[1, -1].map((s) => sweep([[s * 0.07, 0.2, 0.1], [s * 0.1, 0.36, 0.07], [s * 0.16, 0.42, -0.02], [s * 0.2, 0.36, -0.08]], (u) => 0.05 * round(1, 0.25)(u), '#ff9bd0', VINYL, 16, 10)),
    ...[1, -1].map((s) => put(turn([[0, -0.02], [0.02, -0.012], [0.022, 0.004], [0.012, 0.016], [0, 0.02]], '#24063a', LACQUER, 12, 2), { p: [s * 0.075, 0.175, 0.29], r: [1.0, 0, 0] })),
    put(turn([[0, -0.02], [0.03, -0.012], [0.034, 0.004], [0.02, 0.016], [0, 0.02]], '#ff2f6d', LACQUER, 12, 2), { p: [0, 0.14, 0.345], r: [1.3, 0, 0] }),
  )
  return {
    nodes: {
      head: thin(sculpt(head, lo, hi, { cell: 0.028, paint: tone, mat: SKIN, ao: 0.12 }), 5600, 0.003),
      gear: thin(gear, 4600, 0.006),
      body: thin(body, 8400, 0.009),
      foot: thin(foot, 800, 0.01),
    },
    grids: { heights: heights(head) },
  }
}

/** A face that never moves again: for instanced crowds. The eyes are painted along their own latitude lines. */
function bakeFace(spec: FaceSpec, head: Sdf, e: Expr, irisLight: string): { skin: THREE.BufferGeometry; eyes: THREE.BufferGeometry } {
  const f = new Face(spec, heights(head), 0.5, true)
  f.update(e)
  const parts: THREE.BufferGeometry[] = []
  for (const s of [-1, 1]) {
    const { eye } = spec
    const iris = Math.asin(min(0.98, (spec.irisR * e.iris) / eye.r[0])), pupil = iris * spec.pupilR * e.pupil
    const layer = (r: number, a: number, b: number, n: number, c: string, glow = 0): THREE.BufferGeometry =>
      put(skin(new THREE.SphereGeometry(r, 16, n, 0, Math.PI * 2, a, b - a), c, [0.12, 0, 0.1, glow]), { r: [Math.PI / 2 - e.gy * 0.45, 0, -(e.gx * 0.45 - s * e.cross * 0.4)] })
    const ballG = merge(layer(1, iris, Math.PI * 0.7, 4, '#ffffff'), layer(1, pupil, iris, 1, irisLight), layer(1, 0, pupil, 1, '#12061f'),
      put(skin(new THREE.SphereGeometry(0.2, 7, 4), '#ffffff', GLOW), { p: [-0.3, 0.38, 0.84] }))
    parts.push(put(ballG, { p: [s * eye.x, eye.y, eye.z], s: eye.r }))
  }
  return { skin: trim(f.geo), eyes: merge(...parts) }
}
function trim(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const P = g.getAttribute('position'), I = g.index!
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  const keep: number[] = []
  for (let i = 0; i < I.count; i += 3) {
    a.fromBufferAttribute(P, I.getX(i)); b.fromBufferAttribute(P, I.getX(i + 1)).sub(a); c.fromBufferAttribute(P, I.getX(i + 2)).sub(a)
    if (b.cross(c).lengthSq() > 1e-12) keep.push(I.getX(i), I.getX(i + 1), I.getX(i + 2))
  }
  const o = g.clone()
  o.setIndex(keep)
  return o
}

/** NAPPERS: the Duke's gumdrop henchmen, all nightcap and attitude. */
function napper(mood: 'charge' | 'flee' | 'rest'): { body: THREE.BufferGeometry; face: ReturnType<typeof bakeFace> } {
  const form = blend(0.12, egg([0, 0.5, 0], [0.37, 0.36, 0.33]), egg([0, 0.27, 0.01], [0.44, 0.24, 0.37]))
  const flee = mood === 'flee', rest = mood === 'rest'
  const arm = (s: number): Sdf => flee
    ? blend(0.04, limb([s * 0.34, 0.42, 0], [s * 0.6, 0.74, 0.05], 0.085, 0.075), egg([s * 0.64, 0.83, 0.06], [0.11, 0.12, 0.1]), limb([s * 0.6, 0.86, 0.06], [s * 0.52, 0.93, 0.08], 0.045))
    : rest ? blend(0.04, limb([s * 0.34, 0.4, 0.05], [s * 0.38, 0.26, 0.26], 0.085, 0.075), egg([s * 0.28, 0.24, 0.36], [0.115, 0.1, 0.1]))
    : blend(0.04, limb([s * 0.34, 0.4, 0.05], [s * 0.5, 0.42 + s * 0.13, 0.3], 0.085, 0.075), egg([s * 0.5, 0.46 + s * 0.15, 0.38], [0.115, 0.115, 0.115]))
  const feet = mirror(egg([0.19, 0.075, flee ? 0.02 : 0.08], [0.14, 0.085, 0.19]))
  const lo: V3 = [-0.85, -0.05, -0.5], hi: V3 = [0.85, 1.05, 0.65]
  const curve: V3[] = flee ? [[0, 0.72, -0.02], [0.02, 1.02, -0.04], [0.02, 1.3, -0.1], [-0.06, 1.55, -0.2]] : [[0, 0.72, -0.02], [0.03, 1.0, -0.03], [0.2, 1.2, -0.05], [0.47, 1.13, -0.03], [0.58, 0.95, 0]]
  const hat = bands(sweep(curve, (u) => 0.335 * (1 - 0.86 * u ** 0.8), 0, VINYL, 24, 14), 14, 4, '#5b22e0', '#ffe04a')
  const end = curve.at(-1)!
  const e = rest ? { ...FEEL.calm, lid: 0, low: 0.5, brow: 0.5, angle: -0.5, arch: 0.7, w: 0.3, up: 0.25, dn: 0.4, smile: 0, sq: 0.2 } : flee ? { ...FEEL.scream, dn: 1.2, up: 0.45, iris: 0.8, pupil: 0.8, jaw: 0, cheek: 0 } : { ...FEEL.rage, lid: 0.62, jaw: 0, cheek: 0, iris: 1, pupil: 1, dn: 0.7, up: 0.2, smile: 0.25, td: 0.7 }
  return { face: bakeFace(NAPPER_FACE, form, e, '#ffcf2e'), body: merge(
    sculpt(union(blend(0.05, form, arm(1), arm(-1)), feet), lo, hi, { cell: 0.045, paint: fade('#c4006a', '#ff4a5c', 0.05, 0.8), mat: LACQUER, ao: 0.12 }),
    hat,
    skin(new THREE.TorusGeometry(0.32, 0.075, 8, 22).rotateX(Math.PI / 2 - 0.08).translate(0, 0.745, -0.01), '#fff6ff', VINYL),
    skin(new THREE.SphereGeometry(0.12, 14, 10).translate(...end), '#fff6ff', VINYL),
  ) }
}
/** Near, and far: hundreds of them have to fit. */
export function nappers(): Bundle {
  const nodes: Model = {}
  for (const mood of ['charge', 'flee', 'rest'] as const) {
    const { body, face } = napper(mood)
    // The face is what a close-up looks at: a smooth lip, and eyes left as round as they come.
    // Asleep, it has no eyes under the lids, or they would show through.
    nodes[mood] = mood === 'rest' ? thin(merge(thin(body, 900, 0.02), thin(face.skin, 900, 0.004))) : thin(merge(thin(body, 1150, 0.015), thin(face.skin, 950, 0.004), face.eyes))
    if (mood !== 'rest') nodes[`${mood}Far`] = thin(merge(body, face.skin, face.eyes), 320, 0.12)
  }
  return { nodes, grids: {} }
}

/** DUMPLING: Milo's pup. Pleated on top, warm in the middle. */
export function dumpling(): Bundle {
  const pleat = (x: number, y: number, z: number): number => 0.022 * cos(Math.atan2(x, z) * 9 + y * 5) * max(0, min(1, (y - 0.12) / 0.3))
  const skull = blend(0.1, egg([0, 0, 0], [0.5, 0.41, 0.44]), lock([[0, 0.34, 0], [0.02, 0.5, 0], [0.1, 0.58, 0.02], [0.17, 0.55, 0.03]], (u) => 0.12 * (1 - 0.7 * u), 8))
  const head = blend(0.06, (x: number, y: number, z: number) => skull(x, y, z) + pleat(x, y, z), egg([0, -0.115, 0.36], [0.16, 0.11, 0.13]))
  const torso = blend(0.06, egg([0, -0.5, -0.06], [0.33, 0.28, 0.33]), mirror(limb([0.2, -0.45, 0.12], [0.26, -0.62, 0.3], 0.1, 0.095)), mirror(egg([0.2, -0.76, 0.05], [0.13, 0.09, 0.17])), lock([[0, -0.52, -0.34], [0.02, -0.42, -0.52], [0.05, -0.25, -0.54], [0.03, -0.2, -0.44]], () => 0.07, 8))
  const all = union(head, torso)
  return {
    nodes: {
      head: thin(sculpt(all, [-0.65, -0.9, -0.75], [0.65, 0.78, 0.62], { cell: 0.03, paint: complexion('#ffd9a8', '#fffaf0', '#ff6f7a', [[0.34, -0.11, 0.32, 0.11, 0.65]]), mat: LACQUER, ao: 0.12 }), 5200, 0.003),
      // The left one, hanging from its root.
      ear: thin(sculpt(egg([0.04, -0.2, 0], [0.115, 0.27, 0.15], [0, 0, 0.3]), [-0.26, -0.55, -0.24], [0.36, 0.15, 0.24], { cell: 0.032, paint: fade('#ff7a2e', '#ffb45e', -0.45, 0.05), mat: LACQUER }), 260, 0.01),
      gear: thin(merge(
        put(skin(new THREE.SphereGeometry(1, 16, 12), '#3a1230', LACQUER), { p: [0, -0.055, 0.495], s: [0.062, 0.045, 0.04] }),
        skin(new THREE.TorusGeometry(0.3, 0.045, 10, 28).rotateX(Math.PI / 2 - 0.15).translate(0, -0.43, -0.02), '#1fd0c0', LACQUER),
        put(turn([[0, -0.07], [0.06, -0.05], [0.075, 0], [0.05, 0.05], [0, 0.065]], '#ffcf2e', GOLD, 16, 3), { p: [0, -0.5, 0.3] }),
      ), 700, 0.006),
    },
    grids: { heights: heights(head) },
  }
}
