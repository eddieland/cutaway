// The sets the ads are shot on. One stretch of street that repeats, near and far, and a backdrop
// that follows. `bills` is the street where everything costs money: pawn shops, piggy banks, paper
// on a line, and the bank at the end of it. `snow` is the street Milo has just been thrown out on:
// warm windows, none of them his, his furniture on the kerb, and the Duke's own tower block.

import * as THREE from 'three'

import { rng } from '../../games/rng.ts'
import type { Bundle } from '../format.ts'
import { STRETCH } from '../world.ts'
import { merge, put, rbox, skin, sweep, turn, type Place } from './geo.ts'
import { ball, blend, both, CANDY, egg, fade, GOLD, LACQUER, limb, MATTE, sculpt, VINYL, type Mat, type Sdf, type V3 } from './sdf.ts'
import { thin } from './thin.ts'

const { PI, sin, cos } = Math
type Geo = THREE.BufferGeometry

/** What makes one street not the other. Everything in it stands on y = 0. */
interface Theme {
  tiles: readonly [readonly [string, string], readonly [string, string]]
  kerbs: readonly [readonly [string, string], readonly [string, string]]
  /** The arrows down the lane, and the spots between them. */
  marks: readonly [string, string]
  lawn: readonly [string, string]
  shade: string
  homes: readonly Geo[]
  trees: readonly Geo[]
  bushes: readonly Geo[]
  lamp: Geo
  /** On the kerb where the lamps are not, one after the other. */
  clutter: readonly Geo[]
  /** Small round things along the kerb. */
  treats: readonly Geo[]
  tufts: readonly Geo[]
  /** One thing on the line over the lane. */
  hung: (i: number) => Geo
  /** Bits on the lane: an empty foreground is a dull one. */
  litter: (i: number, r: () => number) => Geo
  back: () => Geo[]
}

const glow: Mat = [0.2, 0, 0.3, 0.45]
const windowAt = (x: number, y: number, z: number, sill: string, w = 0.68, h = 0.78): Geo => merge(
  put(rbox(w + 0.24, h + 0.24, 0.2, 0.1, '#ffffff', LACQUER, 1), { p: [x, y, z] }),
  put(rbox(w, h, 0.2, 0.09, fade('#ffb03a', '#fff2a0', y - 0.4, y + 0.4), glow, 2), { p: [x, y, z + 0.04] }),
  put(rbox(0.08, h, 0.1, 0.03, '#ffffff', LACQUER, 1), { p: [x, y, z + 0.14] }),
  put(rbox(w + 0.37, 0.16, 0.36, 0.07, sill, LACQUER, 2), { p: [x, y - h / 2 - 0.17, z + 0.08] }),
)
const door = (a: string, b: string): Geo => merge(
  put(rbox(0.95, 1.6, 0.3, 0.3, fade(a, b, 0, 1.6), LACQUER, 3), { p: [0, 0.72, 1.46] }),
  skin(new THREE.SphereGeometry(0.08, 10, 8).translate(0.28, 0.75, 1.66), '#ffd23f', GOLD),
)

function tree(seed: number, a: string, b: string): THREE.BufferGeometry {
  const r = rng(seed)
  const f: Sdf[] = [ball([0, 2.2, 0], 0.95)]
  for (let i = 0; i < 8; i++) { const t = i * 2.4; f.push(ball([cos(t) * 0.75, 1.9 + r() * 1.0, sin(t) * 0.75], 0.5 + r() * 0.25)) }
  return merge(
    sculpt(blend(0.14, ...f), [-1.8, 0.6, -1.8], [1.8, 3.8, 1.8], { cell: 0.215, paint: fade(b, a, 1.1, 3.1), mat: LACQUER, ao: 0.5 }),
    sweep([[0, -0.1, 0], [0.05, 0.6, 0], [0, 1.6, 0]], (u) => 0.24 - 0.08 * u, fade('#8a3a6e', '#d9739a', 0, 1.4), LACQUER, 6, 10),
  )
}

function bush(a: string, b: string): THREE.BufferGeometry {
  return sculpt(both(0.05, blend(0.12, ball([0, 0.35, 0], 0.55), ball([0.55, 0.25, 0.1], 0.42), ball([-0.55, 0.28, -0.05], 0.45), ball([0.15, 0.3, 0.4], 0.38)), (_x, y) => -0.1 - y), [-1.1, -0.2, -0.8], [1.1, 1, 0.9], { cell: 0.175, paint: fade(b, a, -0.1, 0.8), mat: LACQUER, ao: 0.35 })
}

function cloud(seed: number, low: string, high: string): THREE.BufferGeometry {
  const r = rng(seed)
  const f: Sdf[] = []
  for (let i = 0; i < 7; i++) f.push(ball([(i - 3) * 0.75, (1 - Math.abs(i - 3) / 3.4) * 0.8 * (0.6 + r() * 0.5), (r() - 0.5) * 0.6], 0.62 + 0.45 * (1 - Math.abs(i - 3) / 3.2)))
  return sculpt(blend(0.25, ...f), [-3.6, -1.4, -1.8], [3.6, 2.8, 1.8], { cell: 0.24, paint: fade(low, high, -0.8, 0.5), mat: [0.8, 0, 0.5, 0.18], ao: 0.5 })
}

// The street of bills.

const coinAt = (r: number, d: number): Geo => put(turn([[0, -d], [r * 0.72, -d], [r * 0.8, -d * 1.5], [r * 0.95, -d * 1.3], [r, 0], [r * 0.95, d * 1.3], [r * 0.8, d * 1.5], [r * 0.72, d], [0, d]], '#ffb800', GOLD, 26, 1), { r: [PI / 2, 0, 0] })

/** A shop with a striped awning. Every other one is a pawn shop, by its three gold balls. */
function shop(wall: string, wallB: string, stripe: string, h: number, pawn: boolean): Geo {
  const awning = Array.from({ length: 7 }, (_, i) => put(rbox(0.49, 0.16, 1.15, 0.07, i % 2 ? '#ffffff' : stripe, LACQUER, 1), { p: [(i - 3) * 0.47, 2.05, 1.95], r: [0.5, 0, 0] }))
  const sign: Geo[] = pawn
    ? [sweep([[0, h - 0.5, 1.4], [0, h - 0.4, 2.1], [0, h - 0.75, 2.4]], () => 0.07, '#4a1ec9', LACQUER, 8, 6), ...([[-0.42, 0], [0.42, 0], [0, -0.6]] as const).map(([x, y]) => skin(new THREE.SphereGeometry(0.36, 16, 12).translate(x, h - 1.0 + y, 2.45), '#ffc21f', GOLD))]
    : [put(coinAt(1.0, 0.12), { p: [0, h + 0.95, 0.9] }), put(rbox(0.3, 0.6, 0.3, 0.08, '#ffffff', LACQUER, 1), { p: [0, h + 0.05, 0.9] })]
  return merge(
    put(rbox(3.3, h, 3, 0.25, fade(wallB, wall, 0, h), LACQUER, 3), { p: [0, h / 2, 0] }),
    put(rbox(3.7, 0.5, 3.4, 0.18, stripe, LACQUER, 2), { p: [0, h, 0] }),
    ...awning, ...sign,
    windowAt(-1.02, 1.05, 1.5, stripe, 0.6, 0.9), windowAt(1.02, 1.05, 1.5, stripe, 0.6, 0.9),
    ...(pawn ? [] : [windowAt(-0.75, h - 0.95, 1.5, stripe), windowAt(0.75, h - 0.95, 1.5, stripe)]),
    door('#4a1ec9', '#8a4dff'),
  )
}

/** A piggy bank as tall as a child, with a coin on its way in. */
function piggy(a: string, b: string): Geo {
  const legs = [[0.42, 0.34], [-0.42, 0.34], [0.42, -0.34], [-0.42, -0.34]] as const
  return merge(
    sculpt(blend(0.1, egg([0, 0.72, 0], [0.62, 0.55, 0.72]), egg([0, 0.82, 0.5], [0.42, 0.4, 0.4]), egg([0, 0.76, 0.86], [0.2, 0.17, 0.12]), ...legs.map(([x, z]) => limb([x * 0.8, 0.4, z], [x * 0.85, 0.1, z], 0.15, 0.14)), limb([0.24, 1.08, 0.5], [0.36, 1.34, 0.46], 0.13, 0.05), limb([-0.24, 1.08, 0.5], [-0.36, 1.34, 0.46], 0.13, 0.05)), [-0.9, -0.15, -1], [0.9, 1.6, 1.2], { cell: 0.08, paint: fade(b, a, 0, 1.2), mat: LACQUER, ao: 0.2 }),
    ...[1, -1].flatMap((s) => [skin(new THREE.SphereGeometry(0.075, 8, 6).translate(s * 0.2, 0.95, 0.83), '#1b1038', LACQUER), skin(new THREE.SphereGeometry(0.035, 6, 5).translate(s * 0.07, 0.76, 0.98), '#a3125c', LACQUER)]),
    put(coinAt(0.26, 0.04), { p: [0, 1.38, -0.12], r: [0, PI / 2, 0.15] }),
  )
}
/** Coins in a pile that leans. */
const pile = (n: number, r = 0.34): Geo => merge(...Array.from({ length: n }, (_, i) => turn([[0, 0], [r, 0], [r * 1.06, 0.06], [r, 0.12], [0, 0.12]], i % 2 ? '#ffb800' : '#ffd84a', GOLD, 16, 1).translate(0.05 * sin(i * 1.7) + 0.012 * i, i * 0.13, 0.04 * cos(i * 2.3))))
/** Post for Milo: too much of it. */
function postbox(): Geo {
  const letter = (x: number, y: number, z: number, a: number): Geo => put(paper(0.62, 0.42, 0.05), { p: [x, y, z], r: [a * 0.4, a, a * 0.7] })
  return merge(
    turn([[0.42, 0], [0.42, 0.14], [0.34, 0.2], [0.34, 1.25], [0.42, 1.3], [0.42, 1.42], [0.3, 1.58], [0, 1.64]], fade('#d80f4a', '#ff4d7a', 0, 1.6), LACQUER, 20, 1),
    put(rbox(0.46, 0.1, 0.14, 0.04, '#3a0a2a', LACQUER, 1), { p: [0, 1.12, 0.3] }),
    letter(0.05, 1.15, 0.46, 0.2), letter(-0.12, 1.24, 0.42, -0.3), letter(0.45, 0.06, 0.42, 1.2), letter(-0.42, 0.05, 0.5, -1), letter(0.1, 0.05, 0.75, 0.4),
  )
}
/** A bill, standing: white, with a red bar across the top and lines nobody reads. */
const paper = (w: number, h: number, d: number): Geo => rbox(w, h, d, Math.min(0.03, d * 0.45), (q, _n, o) => {
  const v = q.y / h + 0.5, u = q.x / w + 0.5
  o.set(v > 0.7 ? '#ff2f4e' : v < 0.52 && Math.floor(v * 9) % 2 === 0 && u > 0.14 && u < 0.8 ? '#a9b4e8' : '#ffffff')
}, VINYL, 6)

/** One seen from the road: a page, a red bar, two lines and a total. Whole shapes, so that thinning cannot smear them. */
const page = (w: number, h: number): Geo => merge(skin(new THREE.BoxGeometry(w, h, 0.04), '#ffffff', VINYL), ...([[0, 0.36, 1, 0.28, '#ff2f4e'], [-0.08, 0.06, 0.66, 0.07, '#8a94d8'], [-0.08, -0.1, 0.66, 0.07, '#8a94d8'], [0.16, -0.31, 0.5, 0.15, '#1b1038']] as const).map(([x, y, a, b, color]) => skin(new THREE.PlaneGeometry(a * w, b * h).translate(x * w, y * h, 0.032), color, VINYL)))

function streetLamp(): Geo {
  return merge(
    turn([[0.3, 0], [0.28, 0.12], [0.12, 0.2], [0.075, 0.4], [0.07, 3.0]], fade('#4a1ec9', '#8a4dff', 0, 2.6), LACQUER, 14, 2),
    turn([[0.1, 2.95], [0.3, 3.1], [0.42, 3.5], [0.4, 3.55], [0, 3.6]], '#ffe88a', [0.3, 0, 0.3, 0.75], 14, 1),
    turn([[0.5, 3.52], [0.46, 3.62], [0.2, 3.85], [0, 3.95]], '#8a4dff', LACQUER, 14, 1),
  )
}

/** The bank: steps, pillars, and a pig on the roof. */
function bank(): Geo {
  const parts: Geo[] = [
    put(rbox(20, 1.2, 8, 0.3, '#d9c9ff', LACQUER, 2), { p: [0, 0.6, 1.4] }), put(rbox(18, 1.2, 7, 0.3, '#efe4ff', LACQUER, 2), { p: [0, 1.7, 0.8] }),
    put(rbox(15.5, 9, 4, 0.3, fade('#6a2ae0', '#b98aff', 2, 11), LACQUER, 2), { p: [0, 6.5, -1] }),
    put(rbox(18, 1.6, 6.4, 0.3, '#ffffff', LACQUER, 2), { p: [0, 11.6, 0] }),
  ]
  for (let i = 0; i < 6; i++) parts.push(turn([[1.15, 2.2], [1.15, 2.7], [0.8, 3], [0.72, 10], [1.1, 10.5], [1.15, 10.9]], fade('#ffc6ec', '#ffffff', 2, 10), LACQUER, 16, 1).translate(-7.5 + i * 3, 0, 2))
  const roof = new THREE.Shape([new THREE.Vector2(-9.4, 0), new THREE.Vector2(9.4, 0), new THREE.Vector2(0, 5)])
  parts.push(skin(new THREE.ExtrudeGeometry(roof, { depth: 5, bevelEnabled: true, bevelSize: 0.3, bevelThickness: 0.3, bevelSegments: 2 }).translate(0, 12.4, -2.4), fade('#ff4fa0', '#ff9ccf', 12, 17), LACQUER))
  parts.push(put(piggy('#ff9ad0', '#ff4f9a'), { p: [0, 16.6, 0], s: 4.2 }))
  for (const [x, z, n, s] of [[-13, 2, 12, 5], [-16.6, -1, 8, 5], [13, 2, 14, 5], [17, -1, 9, 5]] as const) parts.push(put(pile(n), { p: [x, 0, z], s: [s, s * 1.25, s] }))
  return merge(...parts)
}

function bills(): Theme {
  return {
    tiles: [['#b78cff', '#e3b8ff'], ['#8a66ff', '#c08cff']],
    kerbs: [['#ff5f9e', '#e0125e'], ['#ffffff', '#ffd6ee']],
    marks: ['#fff2a8', '#c9a4ff'],
    lawn: ['#2fc98a', '#8cee6a'], shade: '#1c9c7a',
    homes: [shop('#ffe07a', '#ff9d3a', '#ff2f78', 3.6, true), shop('#7fe6ff', '#2a8cff', '#ff8a1f', 4.4, false), shop('#ffa6cf', '#ff4f9a', '#5b22e0', 3.6, true), shop('#9ff5c0', '#1fbf96', '#ff2f4e', 4.4, false)].map((g) => thin(g, 900, 0.06)),
    trees: [tree(3, '#8cf06a', '#0f9f7c'), tree(8, '#5fe8b0', '#0a86a0'), tree(11, '#ffd05a', '#ff6a5a')].map((g) => thin(g, 420, 0.08)),
    bushes: [bush('#7bea6e', '#0a9a78'), bush('#5fe8b0', '#0a86a0')].map((g) => thin(g, 150, 0.06)),
    lamp: thin(streetLamp(), 260, 0.03),
    clutter: [thin(piggy('#ff9ad0', '#ff4f9a'), 620, 0.02), thin(postbox(), 420, 0.02)],
    treats: [thin(pile(6), 300, 0.004), thin(pile(3), 180, 0.004)],
    tufts: [thin(put(paper(0.5, 0.36, 0.04), { p: [0, 0.16, 0], r: [-0.5, 0, 0.2] }), 40, 0.02)],
    hung: (i) => put(page(0.6, 0.78), { p: [0, -0.4, 0], r: [0, 0, i % 2 ? 0.09 : -0.07] }),
    litter: (_i, r) => put(page(0.36, 0.48), { p: [0, 0.03, 0], r: [-PI / 2, 0, r() * 6.3], s: 0.8 + r() * 0.5 }),
    back: () => [put(bank(), { p: [0, -0.5, -98], s: 1.5 }), ...hills(['#6fe0a8', '#1a9a90'], ['#5fd0c8', '#1a7ab0'], ['#8ab4ff', '#6a6ae8'], ['#a0a8ff', '#8a5fe0']), ...clouds('#ffa6cf', '#ffffff')],
  }
}

// The street in the snow.

/** Two slabs of snow on a gable, over a wall that goes up to meet them. */
function chalet(wall: string, wallB: string, trim: string, h: number): Geo {
  const gable = new THREE.Shape([new THREE.Vector2(-1.5, 0), new THREE.Vector2(1.5, 0), new THREE.Vector2(0, 1.75)])
  const slab = (s: number, t: number, w: number, d: number, y: number, paint: string, mat: Mat): Geo => put(rbox(w, t, d, t * 0.46, paint, mat, 3), { p: [s * 0.95, h + 0.98 + y, 0], r: [0, 0, -s * 0.86] })
  return merge(
    put(rbox(3.1, h, 3, 0.25, fade(wallB, wall, 0, h), LACQUER, 3), { p: [0, h / 2, 0] }),
    skin(new THREE.ExtrudeGeometry(gable, { depth: 2.9, bevelEnabled: false }).translate(0, h - 0.05, -1.45), wall, LACQUER),
    ...[1, -1].flatMap((s) => [slab(s, 0.24, 2.75, 3.6, 0, trim, LACQUER), slab(s, 0.42, 2.6, 3.75, 0.26, '#f4f8ff', SNOW)]),
    put(rbox(0.6, 1.5, 0.6, 0.1, fade('#c4103c', '#ff6a5a', h, h + 2), LACQUER, 2), { p: [0.95, h + 1.7, -0.6] }), put(rbox(0.8, 0.3, 0.8, 0.14, '#f4f8ff', SNOW, 2), { p: [0.95, h + 2.5, -0.6] }),
    windowAt(-0.78, h - 0.95, 1.5, trim), windowAt(0.78, h - 0.95, 1.5, trim), door(trim, wall),
    skin(new THREE.SphereGeometry(0.34, 14, 10).scale(1, 1, 0.5).translate(0, h + 0.55, 1.45), '#fff2a0', glow),
  )
}
const SNOW: Mat = [0.7, 0, 0.7, 0.12]
/** A fir: three skirts, each with snow on it. */
function fir(a: string, b: string): Geo {
  const skirt = (y: number, r: number, h: number): Geo[] => [turn([[0, y], [r * 0.9, y], [r, y + 0.1], [r * 0.45, y + h * 0.6], [0, y + h]], fade(b, a, y, y + h), LACQUER, 14, 1), turn([[r * 0.72, y + h * 0.3], [r * 0.66, y + h * 0.42], [r * 0.4, y + h * 0.75], [0, y + h * 1.06]], '#f4f8ff', SNOW, 14, 1)]
  return merge(...skirt(0.6, 1.35, 1.5), ...skirt(1.5, 1.05, 1.4), ...skirt(2.35, 0.72, 1.4), turn([[0.24, -0.1], [0.2, 0.8]], '#8a3a6e', LACQUER, 8, 1))
}
/** Snow, heaped. */
const drift = (s: number): Geo => sculpt(both(0.05, blend(0.3, ball([0, 0.1, 0], 0.55), ball([0.55 * s, 0.02, 0.1], 0.42), ball([-0.5, 0.05, -0.05], 0.4)), (_x, y) => -0.1 - y), [-1.3, -0.3, -0.8], [1.3, 1, 0.9], { cell: 0.16, paint: fade('#a9c4ff', '#ffffff', -0.1, 0.4), mat: SNOW, ao: 0.3 })
function lantern(): Geo {
  return merge(
    turn([[0.3, 0], [0.28, 0.12], [0.12, 0.2], [0.075, 0.4], [0.07, 2.7]], fade('#14307a', '#2f6bff', 0, 2.6), LACQUER, 14, 2),
    put(rbox(0.6, 0.75, 0.6, 0.12, '#ffd46a', [0.3, 0, 0.3, 0.8], 2), { p: [0, 3.05, 0] }), put(rbox(0.74, 0.12, 0.74, 0.05, '#2f6bff', LACQUER, 1), { p: [0, 2.68, 0] }),
    turn([[0.55, 3.42], [0.5, 3.55], [0.2, 3.85], [0, 3.92]], '#f4f8ff', SNOW, 14, 1),
  )
}
/** Everything he owns, on the pavement: a sofa, a lamp, and boxes. */
function sofa(): Geo {
  const red = (w: number, h: number, d: number, p: V3): Geo => put(rbox(w, h, d, 0.13, fade('#d80f5a', '#ff6a9a', -h / 2, h / 2), VINYL, 3), { p })
  return merge(red(1.9, 0.45, 0.85, [0, 0.35, 0]), red(1.9, 0.85, 0.32, [0, 0.75, -0.38]), red(0.32, 0.7, 0.9, [0.9, 0.5, 0]), red(0.32, 0.7, 0.9, [-0.9, 0.5, 0]), put(rbox(1.7, 0.2, 0.36, 0.09, '#f4f8ff', SNOW, 2), { p: [0.05, 1.2, -0.38] }), put(rbox(0.6, 0.14, 0.5, 0.06, '#f4f8ff', SNOW, 2), { p: [-0.4, 0.62, 0.05] }))
}
function boxes(): Geo {
  const one = (s: number, p: V3, a: number): Geo => put(merge(rbox(1, 0.8, 0.9, 0.06, fade('#c97a3a', '#ffb86a', -0.4, 0.4), VINYL, 2), put(rbox(0.2, 0.82, 0.92, 0.02, '#ffe2b0', VINYL, 1), {})), { p, r: [0, a, 0], s })
  return merge(one(0.8, [0, 0.32, 0], 0.3), one(0.7, [0.8, 0.28, 0.15], -0.4), one(0.6, [0.15, 0.88, 0], 0.8), put(rbox(0.5, 0.14, 0.45, 0.06, '#f4f8ff', SNOW, 2), { p: [0.8, 0.62, 0.15] }),
    turn([[0.03, 1.1], [0.03, 1.9]], '#ffd23f', GOLD, 8, 1).translate(-0.7, -1.05, 0.2), turn([[0.4, 1.0], [0.36, 1.02], [0.2, 1.4], [0, 1.42]], '#8a4dff', LACQUER, 14, 1).translate(-0.7, -0.2, 0.2))
}
const snowball = (r: number): Geo => skin(new THREE.SphereGeometry(r, 12, 8).translate(0, r * 0.8, 0), fade('#a9c4ff', '#ffffff', 0, r), SNOW)
/** Where the rent goes: a block with horns on. */
function block(): Geo {
  const parts: Geo[] = [
    put(rbox(15, 17, 7, 0.6, fade('#3a0f9a', '#8a3df0', 0, 17), LACQUER, 2), { p: [0, 8.5, 0] }), put(rbox(16, 1.2, 8, 0.5, '#f4f8ff', SNOW, 2), { p: [0, 17.3, 0] }),
    put(rbox(8, 6, 6, 0.5, fade('#c4103c', '#ff4a5e', 17, 23), LACQUER, 2), { p: [0, 20, 0] }), put(rbox(8.8, 1, 6.8, 0.45, '#f4f8ff', SNOW, 2), { p: [0, 23.2, 0] }),
  ]
  for (let y = 0; y < 5; y++) for (let x = 0; x < 6; x++) parts.push(put(rbox(1.5, 1.9, 0.4, 0.15, (x * 7 + y * 3) % 5 ? '#ffd46a' : '#5a2ac0', (x * 7 + y * 3) % 5 ? glow : LACQUER, 1), { p: [(x - 2.5) * 2.3, 2.6 + y * 3, 3.5] }))
  for (const s of [1, -1]) {
    parts.push(sweep([[s * 3.6, 22, 0], [s * 6.4, 23.6, 0], [s * 7.4, 27, 0], [s * 6.2, 30, 0]], (u) => 1.1 * (1 - u * 0.85), fade('#ff9a45', '#ffe9b0', 22, 30), LACQUER, 14, 10))
    parts.push(put(rbox(2, 1.6, 0.5, 0.3, '#f4ff3d', glow, 2), { p: [s * 1.9, 20.6, 3], r: [0, 0, s * 0.25] }))
  }
  parts.push(put(rbox(5, 1.1, 0.5, 0.3, '#fff2c4', glow, 2), { p: [0, 18.6, 3] }))
  return merge(...parts)
}

function snow(): Theme {
  return {
    tiles: [['#a78cff', '#d9c8ff'], ['#8478f0', '#b6a8ff']],
    kerbs: [['#f8fbff', '#b9ccff'], ['#ff5f7e', '#e0125e']],
    marks: ['#e6f2ff', '#b9afff'],
    lawn: ['#c3d5ff', '#f6faff'], shade: '#8fa8ea',
    homes: [chalet('#ff9d5a', '#e8443a', '#5b22e0', 3.1), chalet('#5fd0ff', '#1f6cf0', '#ff2f78', 3.8), chalet('#ff8ac0', '#d42a8c', '#1f7bff', 3.1), chalet('#ffd86a', '#ff8a1f', '#0f9f7c', 3.8)].map((g) => thin(g, 900, 0.06)),
    trees: [fir('#2fd08a', '#0a6a70'), fir('#25b8a0', '#0a4a80'), fir('#5fe08a', '#0f8a6c')].map((g) => thin(g, 360, 0.05)),
    bushes: [drift(1), drift(-1)].map((g) => thin(g, 130, 0.05)),
    lamp: thin(lantern(), 300, 0.03),
    clutter: [thin(sofa(), 420, 0.02), thin(boxes(), 420, 0.02)],
    treats: [snowball(0.3), snowball(0.2)].map((g) => thin(g, 90, 0.01)),
    tufts: [thin(snowball(0.13), 40, 0.02)],
    hung: (i) => merge(turn([[0.09, 0.02], [0.09, -0.1]], '#14307a', LACQUER, 6, 1), skin(new THREE.SphereGeometry(0.2, 8, 7).scale(0.85, 1.2, 0.85).translate(0, -0.3, 0), CANDY[i % 5]!, [0.2, 0, 0.6, 0.7])),
    litter: (_i, r) => put(snowball(0.07), { p: [0, 0, 0], s: 0.8 + r() * 0.5 }),
    back: () => [put(block(), { p: [0, -0.5, -98], s: 1.35 }), ...hills(['#ffffff', '#a9c0ff'], ['#f4f8ff', '#9ab4ff'], ['#dfe6ff', '#8a9af0'], ['#e8e0ff', '#9a88ea']), ...clouds('#d8a6f0', '#ffffff')],
  }
}

type Two = [string, string]
const hills = (...paint: [Two, Two, Two, Two]): Geo[] => ([[-30, -94, 22], [32, -98, 26], [-52, -116, 40], [56, -121, 42]] as const).map(([x, z, r], i) => skin(new THREE.SphereGeometry(r, 30, 14, 0, PI * 2, 0, PI / 2).scale(1, 0.5, 0.6).translate(x, -1.2, z), fade(paint[i]![1], paint[i]![0], -1, r * 0.5), MATTE))
const clouds = (low: string, high: string): Geo[] => ([[-17, 17, -68, 2.4], [15, 24, -81, 3], [-26, 31, -101, 4], [30, 14, -94, 2.6], [4, 38, -116, 4.4], [-9, 26, -126, 3.4]] as const).map(([x, y, z, s], i) => put(cloud(i + 2, low, high), { p: [x, y, z], s }))

const tmp = new THREE.Color()

/** One stretch: z from 0 to -STRETCH, the lane's top at y = 0. */
function stretch(o: Theme): { street: Geo; treats: Geo } {
  const parts: Geo[] = []
  // Small round things: thinned with the rest they come out as shards.
  const treats: Geo[] = []
  const add = (g: Geo, at: Place): void => void parts.push(put(g, at))
  const tile = ([a, b]: readonly [string, string]): Geo => rbox(7.1, 0.5, 2.32, 0.12, (p, _n, c) => void c.set(a).lerp(tmp.set(b), 0.5 + 0.5 * cos(p.x * 0.7)), [0.24, 0, 0.6, 0], 1)
  const tiles = o.tiles.map(tile)
  const kerbs = o.kerbs.map(([a, b]) => rbox(0.72, 0.72, 2.3, 0.27, fade(b, a, -0.3, 0.3), LACQUER, 2))
  const chev = merge(put(rbox(1.0, 0.1, 0.3, 0.045, o.marks[0], VINYL, 1), { p: [-0.32, 0, 0], r: [0, 0.75, 0] }), put(rbox(1.0, 0.1, 0.3, 0.045, o.marks[0], VINYL, 1), { p: [0.32, 0, 0], r: [0, -0.75, 0] }))
  const stud = turn([[0.13, 0], [0.12, 0.05], [0.07, 0.075], [0, 0.08]], '#ffd23f', GOLD, 10, 1)
  const dot = turn([[0.42, 0], [0.38, 0.035], [0, 0.04]], o.marks[1], VINYL, 20, 1)
  const n = Math.round(STRETCH / 2.4)
  for (let i = 0; i < n; i++) {
    const z = -1.2 - i * 2.4
    add(tiles[i % 2]!, { p: [0, -0.25, z] })
    for (const s of [1, -1]) {
      add(kerbs[(i + (s > 0 ? 1 : 0)) % 2]!, { p: [s * 3.95, 0.02, z] })
      treats.push(put(stud, { p: [s * 3.2, 0, z + 0.85] }))
    }
    if (i % 3 === 1) add(chev, { p: [0, 0, z] })
    else if (i % 3 === 2) for (const s of [1, -1]) treats.push(put(dot, { p: [s * 1.9, -0.005, z], s: i % 2 ? 1 : 0.7 }))
  }
  // The ground either side, in soft stripes, and the shade under whatever stands on it.
  const lawn = new THREE.PlaneGeometry(170, STRETCH, 2, 30).rotateX(-PI / 2).translate(0, -0.42, -STRETCH / 2)
  parts.push(skin(lawn, (p, _n, c) => void c.set(o.lawn[0]).lerp(tmp.set(o.lawn[1]), 0.5 + 0.5 * sin((p.z / STRETCH) * PI * 10)), [0.8, 0, 0.2, 0]))
  const shadow = (x: number, z: number, r: number): void => void parts.push(skin(new THREE.CircleGeometry(r, 18).rotateX(-PI / 2).translate(x, -0.405, z), o.shade, MATTE))

  const r = rng(7)
  const step = STRETCH / 4
  for (let i = 0; i < 4; i++) for (const s of [1, -1]) {
    const z = -2.5 - i * step - (s > 0 ? 3 : 0), k = s > 0 ? 1 : 0
    const hx = s * (8.6 + (i % 2)), tx = s * (6.6 + ((i * 7) % 3) * 0.5)
    add(o.homes[(i * 3 + k) % 4]!, { p: [hx, -0.4, z], r: [0, -s * (PI / 2 - 0.45), 0], s: 1.12 })
    shadow(hx, z, 2.6)
    add(o.trees[(i + k) % 3]!, { p: [tx, -0.4, z - 4.2], r: [0, i * 1.3, 0], s: 0.95 + (i % 3) * 0.12 })
    shadow(tx, z - 4.2, 1.25)
    add(o.trees[(i + 2) % 3]!, { p: [s * 13.5, -0.4, z - 2], r: [0, i, 0], s: 1.7 })
    for (let q = 0; q < 3; q++) add(o.bushes[(i + q) % 4 === 0 ? 1 : 0]!, { p: [s * (5.5 + (q % 2) * 0.35), -0.42, z - q * 2.9 + 1.4], r: [0, q * 2 + i, 0], s: 0.85 + 0.2 * (q % 2) })
    if (i % 2 === 0) add(o.lamp, { p: [s * 4.75, -0.3, z - 6.6] })
    else treats.push(put(o.clutter[(i >> 1) + k & 1]!, { p: [s * 5.0, -0.4, z - 6.3], r: [0, -s * 0.75, 0], s: 0.95 }))
    for (let q = 0; q < 2; q++) treats.push(put(o.treats[(i + q + k) % 2]!, { p: [s * (4.62 + 0.1 * q), -0.4, z - 1.2 - q * 3.6], r: [0, s * -0.35, 0], s: 0.9 + r() * 0.35 }))
    for (let q = 0; q < 7; q++) add(o.tufts[Math.floor(r() * o.tufts.length)]!, { p: [s * (4.55 + r() * 1.4), -0.4, z - r() * step], r: [0, r() * 6, 0], s: 0.8 + r() * 0.7 })
  }
  // A line over the lane, with things on it.
  for (const z of [-9, -9 - STRETCH / 2]) {
    // High enough that it never hangs across a face at the end of the lane.
    const sag = (u: number): V3 => [(u - 0.5) * 13, 8.9 - 0.9 * sin(u * PI), z]
    parts.push(sweep([0, 0.25, 0.5, 0.75, 1].map(sag), () => 0.045, '#fff', VINYL, 12, 5))
    for (let i = 1; i < 12; i++) treats.push(put(thin(o.hung(i), 60, 0.03), { p: sag(i / 12) }))
  }
  return { street: merge(...parts), treats: thin(merge(...treats), 6000, 0.02) }
}

/** Too small to be thinned. */
function litter(o: Theme): Geo {
  const r = rng(12)
  return merge(...Array.from({ length: 34 }, (_, i) => put(o.litter(i, r), { p: [(r() - 0.5) * 6.6, 0.02, -r() * STRETCH] })))
}

const world = (theme: () => Theme) => (): Bundle => {
  const o = theme(), { street, treats } = stretch(o)
  // The backdrop is laid out around a camera at the origin looking along -z.
  return { nodes: { near: thin(merge(thin(street, 8400, 0.3), treats, litter(o))), far: thin(merge(street, treats), 5000, 0.9), back: thin(merge(...o.back()), 7000, 0.9) }, grids: {} }
}
export const billsStreet = world(bills), snowStreet = world(snow)
