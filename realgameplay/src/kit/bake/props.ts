// Things with weight: the guns, from sad to glorious, number blocks, coins, splats, the cursor.

import * as THREE from 'three'

import { rng } from '../../games/rng.ts'
import type { Bundle } from '../format.ts'
import { merge, put, rbox, round, skin, sweep, turn } from './geo.ts'
import { blend, both, box, carve, union, ball, CANDY, CHROME, egg, fade, GLOW, GOLD, INK, LACQUER, limb, ring, sculpt, VINYL, type Mat, type Paint, type Sdf, type V3 } from './sdf.ts'
import { thin } from './thin.ts'

const { PI, max, min, hypot, abs, sin } = Math

/** Guns point along +z. Where the hands go, and where the shot comes out, is in ../guns.ts. */
const along = (g: THREE.BufferGeometry): THREE.BufferGeometry => put(g, { r: [PI / 2, 0, 0] })

/** THE GOBSTOPPER: a gold trumpet with a globe of gumballs on top, and a star on the breech, so it
 *  reads from behind, where a runner sees it. */
function gobstopper(): { solid: THREE.BufferGeometry; glass: THREE.BufferGeometry } {
  const gold = fade('#ff9d00', '#ffe23d', -0.25, 0.25)
  const lo: V3 = [-0.4, -0.75, -1], hi: V3 = [0.4, 0.5, 0.7]
  const parts = [
    // The horn, from the breech to a rolled lip, and the dark inside.
    along(turn([[0.13, -0.05], [0.19, 0], [0.185, 0.12], [0.16, 0.25], [0.165, 0.42], [0.2, 0.56], [0.29, 0.7], [0.36, 0.76], [0.375, 0.8], [0.35, 0.83], [0.3, 0.81]], '#ffb51a', GOLD, 36, 4)),
    along(turn([[0.31, 0.815], [0.24, 0.7], [0.15, 0.5], [0.1, 0.3], [0, 0.28]], fade('#4a0a5e', '#ff5fb4', 0.35, 0.8), VINYL, 30, 2)),
    along(turn([[0.19, 0.06], [0.235, 0.07], [0.25, 0.11], [0.235, 0.15], [0.19, 0.16]], '#ff2f78', LACQUER, 30, 3)),
    along(turn([[0.17, 0.3], [0.21, 0.31], [0.225, 0.345], [0.21, 0.38], [0.17, 0.39]], '#ffffff', LACQUER, 30, 3)),
    along(turn([[0.17, 0.41], [0.215, 0.42], [0.23, 0.455], [0.215, 0.49], [0.17, 0.5]], '#ff2f78', LACQUER, 30, 3)),
    // Receiver, stock, grip and fore-grip.
    sculpt(blend(0.05, box([0, 0, -0.2], [0.17, 0.19, 0.27], 0.12), egg([0, 0.03, -0.02], [0.2, 0.2, 0.14])), lo, hi, { cell: 0.026, paint: gold, mat: GOLD }),
    along(turn([[0, -0.6], [0.2, -0.59], [0.25, -0.55], [0.26, -0.5], [0.2, -0.44], [0.15, -0.42]], '#ff2f78', LACQUER, 30, 3)),
    along(turn([[0.2, -0.6], [0.23, -0.625], [0.27, -0.6], [0.285, -0.55], [0.27, -0.5], [0.23, -0.49]], '#ffb51a', GOLD, 30, 3)),
    put(star3(0.15, 0.07, '#fff3b0', GOLD), { p: [0, 0, -0.62], r: [0, PI, 0] }),
    sculpt((x: number, y: number, zz: number) => limb([0, -0.12, -0.28], [0, -0.42, -0.38], 0.085, 0.095)(x, y, zz) + 0.008 * sin(y * 70), lo, hi, { cell: 0.022, paint: fade('#4a14c4', '#8a3dff', -0.5, -0.1), mat: LACQUER, ao: 0.04 }),
    sculpt(blend(0.04, limb([0, -0.16, 0.24], [0, -0.32, 0.24], 0.075, 0.085)), lo, hi, { cell: 0.026, paint: fade('#4a14c4', '#8a3dff', -0.4, -0.1), mat: LACQUER }),
    put(skin(new THREE.TorusGeometry(0.095, 0.022, 8, 20), '#ffb51a', GOLD), { p: [0, -0.235, -0.155], r: [0, PI / 2, 0] }),
    sweep([[0, -0.16, -0.15], [0, -0.22, -0.13], [0, -0.27, -0.16]], round(0.024), '#ff2f78', LACQUER, 8, 8),
    // Side medals and a glowing gauge.
    ...[1, -1].map((s) => put(turn([[0.12, 0], [0.13, 0.02], [0.12, 0.045], [0.095, 0.05], [0.09, 0.03], [0, 0.03]], '#ff2f78', LACQUER, 26, 2), { p: [s * 0.16, 0.01, -0.2], r: [0, 0, -s * PI / 2] })),
    ...[1, -1].map((s) => put(star3(0.075, 0.03, '#fff3b0', GOLD), { p: [s * 0.2, 0.01, -0.2], r: [0, s * PI / 2, 0] })),
    // Globe collar and cap.
    turn([[0.13, 0.12], [0.17, 0.14], [0.175, 0.19], [0.15, 0.22], [0.12, 0.23]], '#ffffff', CHROME, 26, 3).translate(0, 0, -0.16),
    turn([[0.13, 0.6], [0.145, 0.625], [0.13, 0.66], [0.08, 0.69], [0, 0.7]], '#ff2f78', LACQUER, 26, 3).translate(0, 0, -0.16),
    skin(new THREE.SphereGeometry(0.045, 14, 10).translate(0, 0.73, -0.16), '#ffb51a', GOLD),
  ]
  const rnd = rng(4)
  for (let i = 0; i < 46; i++) {
    const y = -0.17 + (i / 46) * 0.27, R = Math.sqrt(max(0, 0.205 ** 2 - y * y)) - 0.045
    const a = i * 2.4, r = max(0, R) * (i % 3 === 0 ? 0.45 : 1)
    parts.push(skin(new THREE.SphereGeometry(0.056, 10, 8).translate(Math.cos(a) * r, 0.42 + y, -0.16 + sin(a) * r), CANDY[Math.floor(rnd() * 6)]!, LACQUER))
  }
  return { solid: merge(...parts), glass: skin(new THREE.SphereGeometry(0.235, 32, 24).translate(0, 0.42, -0.16), '#dff4ff', [0.04, 0, 1, 0]) }
}

/** What Milo starts with. It fires a cork, once, on a string. */
function popgun(): THREE.BufferGeometry {
  const string: V3[] = []
  for (let i = 0; i <= 10; i++) string.push([sin(i * 1.9) * 0.02 * i / 5, -0.02 - 0.34 * sin((i / 10) * PI * 0.55), 0.34 + 0.012 * i])
  const end = string.at(-1)!
  return merge(
    along(turn([[0, -0.2], [0.075, -0.18], [0.085, -0.1], [0.07, 0], [0.07, 0.2], [0.09, 0.22], [0.1, 0.27], [0.085, 0.31], [0.05, 0.31], [0.045, 0.25]], '#2fd6b4', LACQUER, 20, 3)),
    sculpt(limb([0, -0.05, -0.12], [0, -0.24, -0.2], 0.05, 0.06), [-0.2, -0.4, -0.4], [0.2, 0.2, 0.2], { cell: 0.02, paint: '#ff8a1f', mat: LACQUER }),
    sweep(string, () => 0.009, '#fff', VINYL, 30, 6),
    put(turn([[0, -0.06], [0.045, -0.055], [0.06, 0.05], [0.05, 0.065], [0, 0.07]], fade('#c97a3a', '#ffbf7a', -0.06, 0.06), VINYL, 14, 2), { p: [end[0], end[1] - 0.05, end[2]] }),
  )
}

function star3(r: number, t: number, paint: Paint, mat: Mat): THREE.BufferGeometry {
  const s = new THREE.Shape()
  for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2 + PI / 2, q = i % 2 ? r * 0.55 : r; if (i) s.lineTo(Math.cos(a) * q, sin(a) * q); else s.moveTo(Math.cos(a) * q, sin(a) * q) }
  const g = new THREE.ExtrudeGeometry(s, { depth: t * 0.4, bevelEnabled: true, bevelThickness: t * 0.5, bevelSize: r * 0.12, bevelSegments: 2 })
  g.translate(0, 0, -t * 0.2)
  return skin(g, paint, mat)
}

const coin = (): THREE.BufferGeometry => merge(
  put(turn([[0, -0.03], [0.17, -0.03], [0.185, -0.05], [0.22, -0.045], [0.235, 0], [0.22, 0.045], [0.185, 0.05], [0.17, 0.03], [0, 0.03]], '#ffb800', GOLD, 24, 1), { r: [PI / 2, 0, 0] }),
  put(star3(0.1, 0.035, '#ffe23d', GOLD), { p: [0, 0, 0.035] }), put(star3(0.1, 0.035, '#ffe23d', GOLD), { p: [0, 0, -0.035], r: [0, PI, 0] }),
)

/** A vinyl number crate: a pillow of candy in a fat frame. */
function crate(a: string, b: string, frame: string, frameB: string): THREE.BufferGeometry {
  const W = 1.12, H = 0.86, D = 0.62
  const bar = (p: V3, w: number, h: number, d: number): THREE.BufferGeometry => put(rbox(w, h, d, 0.13, fade(frame, frameB, -0.2, 0.2), LACQUER, 3), { p })
  const parts = [put(rbox(W * 2 - 0.2, H * 2 - 0.2, D * 2 - 0.2, 0.2, fade(b, a, -0.7, 0.7), LACQUER, 5), {})]
  for (const s of [1, -1]) {
    for (const q of [1, -1]) {
      parts.push(bar([0, s * (H - 0.13), q * (D - 0.13)], W * 2, 0.27, 0.27), bar([s * (W - 0.13), 0, q * (D - 0.13)], 0.27, H * 2, 0.27), bar([s * (W - 0.13), q * (H - 0.13), 0], 0.27, 0.27, D * 2))
      parts.push(put(turn([[0, -0.03], [0.09, -0.02], [0.1, 0.02], [0.06, 0.055], [0, 0.065]], '#ffd23f', GOLD, 14, 2), { p: [s * (W - 0.14), q * (H - 0.14), D], r: [PI / 2, 0, 0] }))
    }
  }
  return merge(...parts).translate(0, H, 0)
}

/** A splat of jam: a fat puddle with fingers and stray drops. */
function splat(seed: number): THREE.BufferGeometry {
  const r = rng(seed)
  const f: Sdf[] = [egg([0, 0, 0], [0.42, 0.075, 0.4])]
  const n = 9
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2 + r() * 0.5, l = 0.5 + r() * 0.42
    f.push(limb([Math.cos(a) * 0.3, 0, sin(a) * 0.3], [Math.cos(a) * l, 0, sin(a) * l], 0.055, 0.03), egg([Math.cos(a) * l, 0.01, sin(a) * l], [0.09 + r() * 0.05, 0.06, 0.09 + r() * 0.05]))
    if (r() > 0.35) f.push(egg([Math.cos(a) * (l + 0.24), 0, sin(a) * (l + 0.24)], [0.05, 0.035, 0.05]))
  }
  return sculpt(both(0.02, blend(0.09, ...f), (_x, y) => -0.01 - y), [-1.25, -0.05, -1.25], [1.25, 0.14, 1.25], { cell: 0.055, paint: '#ffffff', mat: [0.08, 0, 1, 0], ao: 0.02 })
}

/** The Hand: a fat white glove with an ink line. Small, on the glass, it is the fake cursor. */
function cursor(): { hand: THREE.BufferGeometry; ink: THREE.BufferGeometry } {
  const hand = merge(
    sculpt(blend(0.022, egg([0.04, 0.09, 0], [0.155, 0.13, 0.085]), limb([-0.075, 0.15, 0], [-0.075, 0.45, 0], 0.058, 0.056), limb([0.025, 0.17, 0], [0.025, 0.245, 0.01], 0.05), limb([0.112, 0.15, 0], [0.112, 0.215, 0.01], 0.049), limb([0.185, 0.1, 0], [0.185, 0.165, 0.01], 0.045), limb([-0.07, 0.03, 0.02], [-0.205, 0.18, 0.03], 0.052, 0.05)), [-0.32, -0.08, -0.16], [0.3, 0.56, 0.16], { cell: 0.016, paint: fade('#c9d4ff', '#ffffff', 0, 0.25), mat: VINYL, ao: 0.07 }),
    sculpt(blend(0.04, ring([0.03, -0.03, 0], 0.09, 0.045), egg([0.03, -0.03, 0], [0.1, 0.05, 0.08])), [-0.2, -0.12, -0.2], [0.2, 0.1, 0.2], { cell: 0.02, paint: fade('#ff2f78', '#ff6fa8', -0.06, 0.04), mat: LACQUER }),
  )
  const ink = hand.clone()
  const P = ink.getAttribute('position').clone(), N = ink.getAttribute('normal')
  for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) + N.getX(i) * 0.022, P.getY(i) + N.getY(i) * 0.022, P.getZ(i) + N.getZ(i) * 0.022)
  ink.setAttribute('position', P)
  return { hand, ink: skin(ink, INK, [1, 0, 0, 0]) }
}

/** Milo's house: the colours of his coat and his hair. `bitten` is what the Duke leaves of it. */
function home(bitten: boolean): THREE.BufferGeometry {
  const bite = union(ball([0.62, 1.36, 0.3], 0.34), ball([0.3, 1.62, 0.1], 0.34), ball([0.78, 0.98, 0.1], 0.32), ball([0.5, 1.4, -0.3], 0.4))
  const inside = new THREE.Color('#ffe9b8')
  const piece = (f: Sdf, paint: Paint, mat: Mat = LACQUER): THREE.BufferGeometry => sculpt(bitten ? carve(0.02, f, bite) : f, [-1.2, -0.15, -0.95], [1.2, 2.15, 0.95], {
    cell: 0.045, mat, ao: 0.12,
    paint: (p, n, out) => {
      if (bitten && bite(p.x, p.y, p.z) < 0.03) out.copy(inside)
      else if (typeof paint === 'function') paint(p, n, out)
      else out.set(paint)
    },
  })
  const gable: Sdf = (x, y, z) => max(abs(x) * 0.68 + (y - 1.62) * 0.735, 0.7 - y, abs(z) - 0.5)
  const pane = (x: number): THREE.BufferGeometry[] => [put(rbox(0.36, 0.4, 0.1, 0.05, '#ffffff', LACQUER, 2), { p: [x, 0.76, 0.55] }), put(rbox(0.26, 0.3, 0.1, 0.04, '#25305e', LACQUER, 2), { p: [x, 0.76, 0.575] }), put(rbox(0.04, 0.3, 0.05, 0.015, '#ffffff', LACQUER, 1), { p: [x, 0.76, 0.62] })]
  const parts = [
    piece(union(box([0, 0.5, 0], [0.68, 0.5, 0.55], 0.06), gable), fade('#ffa800', '#ffe41a', 0, 1.2)),
    piece(union(...[1, -1].map((s) => box([s * 0.44, 1.3, 0], [0.62, 0.09, 0.74], 0.08, [0, 0, -s * 0.745]))), fade('#1f4be8', '#5fc8ff', 0.8, 1.8)),
    put(rbox(0.36, 0.62, 0.1, 0.05, fade('#e0125e', '#ff6fa8', 0, 0.6), LACQUER, 2), { p: [0, 0.32, 0.56] }), skin(new THREE.SphereGeometry(0.035, 8, 6).translate(0.11, 0.32, 0.63), '#ffd23f', GOLD),
    put(rbox(0.6, 0.1, 0.24, 0.04, '#ffffff', LACQUER, 1), { p: [0, 0.03, 0.64] }), ...pane(-0.42),
    put(rbox(0.24, 0.62, 0.24, 0.05, '#ff2f78', LACQUER, 2), { p: [-0.42, 1.66, -0.2] }), put(rbox(0.32, 0.12, 0.32, 0.05, '#ffffff', LACQUER, 1), { p: [-0.42, 1.98, -0.2] }),
  ]
  if (!bitten) parts.push(...pane(0.42), put(turn([[0.16, 0], [0.17, 0.03], [0.16, 0.06], [0, 0.06]], '#ffffff', LACQUER, 16, 1), { p: [0, 1.24, 0.5], r: [PI / 2, 0, 0] }))
  return merge(...parts)
}

/** THE FIZZER: two bottles of pop, shaken, on a pistol grip. The middle of the ladder. */
function fizzer(): THREE.BufferGeometry {
  const bottle = (x: number): THREE.BufferGeometry[] => [
    along(turn([[0, -0.4], [0.1, -0.39], [0.125, -0.34], [0.12, -0.2], [0.13, -0.05], [0.12, 0.08], [0.07, 0.24], [0.055, 0.34], [0.07, 0.36], [0.07, 0.4], [0.05, 0.4]], fade('#ff5a1f', '#ffd23f', -0.3, 0.3, 'z'), LACQUER, 22, 3)).translate(x, 0.05, 0.1),
    along(turn([[0.124, -0.12], [0.14, -0.1], [0.14, 0.02], [0.124, 0.04]], '#ffffff', LACQUER, 22, 2)).translate(x, 0.05, 0.1),
    put(star3(0.06, 0.03, '#ff2f78', LACQUER), { p: [x, 0.19, 0.06], r: [-PI / 2, 0, 0] }),
    along(turn([[0, -0.44], [0.08, -0.43], [0.1, -0.39], [0.09, -0.36]], '#25c8ff', LACQUER, 18, 2)).translate(x, 0.05, 0.1),
  ]
  return merge(
    ...bottle(0.135), ...bottle(-0.135),
    sculpt(blend(0.05, box([0, -0.07, 0], [0.2, 0.075, 0.24], 0.06), limb([0, -0.12, -0.14], [0, -0.34, -0.22], 0.065, 0.078)), [-0.4, -0.6, -0.5], [0.4, 0.3, 0.5], { cell: 0.022, paint: fade('#0b7f9f', '#2fe0d0', -0.4, 0), mat: LACQUER, ao: 0.05 }),
    along(turn([[0.27, 0], [0.3, 0.02], [0.3, 0.07], [0.27, 0.09]], '#ffb51a', GOLD, 30, 2)).scale(1, 0.62, 1).translate(0, 0.05, 0.18),
    skin(new THREE.TorusGeometry(0.07, 0.018, 8, 16).rotateY(PI / 2).translate(0, -0.17, -0.02), '#ffb51a', GOLD),
  )
}

/** What a gun waits on: a cake stand fit for a gun. */
const plinth = (): THREE.BufferGeometry => merge(
  turn([[0, 0], [1.0, 0], [1.02, 0.1], [0.9, 0.2], [0.82, 0.22]], '#ffd23f', GOLD, 36, 2),
  turn([[0.84, 0.18], [0.78, 0.36], [0.7, 0.42], [0, 0.44]], fade('#c8108a', '#ff6fc0', 0.15, 0.45), LACQUER, 36, 2),
)

export function guns(): Bundle {
  const g = gobstopper()
  return { nodes: { popgun: thin(popgun(), 1300, 0.006), fizzer: thin(fizzer(), 2600, 0.006), gobstopper: thin(g.solid, 6500, 0.006), glass: thin(g.glass, 700, 0.004) }, grids: {} }
}

export function props(): Bundle {
  const c = cursor()
  return {
    nodes: {
      blockBlue: thin(crate('#6fe9ff', '#1f7bff', '#ffffff', '#cfe4ff'), 1500, 0.02),
      blockRed: thin(crate('#ffb14a', '#ff3a4e', '#ffffff', '#ffe0d0'), 1500, 0.02),
      blockGold: thin(crate('#fff27a', '#ff9d00', '#ff2f78', '#ff8ab8'), 1500, 0.02),
      plinth: thin(plinth(), 900, 0.01),
      coin: thin(coin(), 420, 0.008),
      star: thin(star3(1, 0.5, '#ffffff', GLOW), 120, 0.03),
      splatA: thin(splat(5), 900, 0.02),
      splatB: thin(splat(21), 900, 0.02),
      cursor: thin(c.hand, 1600, 0.004),
      cursorInk: thin(c.ink, 1000, 0.008),
      hand: thin(c.hand, 3600, 0.002),
      handInk: thin(c.ink, 2400, 0.003),
      home: thin(home(false), 2000, 0.012),
      homeBit: thin(home(true), 2200, 0.012),
    },
    grids: {},
  }
}
