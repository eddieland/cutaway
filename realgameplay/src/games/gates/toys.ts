// What Gate Rush adds to the kit's toy box, in the kit's vinyl: the Errands (the set's runners, in
// caps, who help Milo), gates with eyes that watch who is coming, and somebody's carpet, rolling.

import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

import { Crowd } from '../../kit/crowd.ts'
import type { Body, Kit, Stage, Word } from '../../kit/index.ts'
import type { Fx } from '../../kit/fx.ts'
import { keep, toyMaterial } from '../../kit/material.ts'
import { GLOW, GOLD, INK, LACQUER, type Mat, VINYL, type V3 } from '../../kit/surface.ts'
import { clamp, damp, spring } from '../juice.ts'
import { hang, scale, TALL, UP } from './signs.ts'
import { GATE, type Gate, good, type Hazard } from './sim.ts'

type Paint = string | ((p: THREE.Vector3, out: THREE.Color) => void)
const c = new THREE.Color(), p = new THREE.Vector3(), PI = Math.PI

/** Any shape, placed, painted and polished. */
function part(g: THREE.BufferGeometry, paint: Paint, at: V3 = [0, 0, 0], size: number | V3 = 1, turn: V3 = [0, 0, 0], mat: Mat = LACQUER): THREE.BufferGeometry {
  g.deleteAttribute('uv')
  const P = g.getAttribute('position'), C = new Float32Array(P.count * 3), M = new Float32Array(P.count * 4)
  for (let i = 0; i < P.count; i++) {
    if (typeof paint === 'string') c.set(paint)
    else paint(p.fromBufferAttribute(P, i), c)
    c.toArray(C, i * 3)
    M.set(mat, i * 4)
  }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3))
  g.setAttribute('aMat', new THREE.BufferAttribute(M, 4))
  const s = typeof size === 'number' ? ([size, size, size] as const) : size
  return g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...s)))
}
const join = (list: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)))
const ball = (k = 1): THREE.BufferGeometry => new THREE.SphereGeometry(1, Math.round(16 * k), Math.round(12 * k))
/** Low to high, one colour into another. */
const fade = (low: string, high: string, a = -1, b = 1): Paint => {
  const A = new THREE.Color(low), B = new THREE.Color(high)
  return (q, out) => void out.copy(A).lerp(B, clamp((q.y - a) / (b - a), 0, 1))
}

let vinyl: THREE.Material | undefined, glass: THREE.Material | undefined
const mesh = (g: THREE.BufferGeometry, shadow = true): THREE.Mesh => {
  const m = new THREE.Mesh(g, (vinyl ??= keep(toyMaterial({ side: THREE.DoubleSide }, { key: 'gates' }))))
  m.castShadow = shadow
  m.receiveShadow = true
  return m
}

/** Their caps, low and high. */
const CAP = ['#00a86b', '#6dffb0'] as const
/** One Errand, about a unit tall, facing +z. `k` is the detail: from afar it is about 300 triangles. */
function errand(k: number, scared: boolean): THREE.BufferGeometry {
  const box = (w: number, h: number, d: number, r: number) => (k < 1 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 1, r))
  const list = [
    part(ball(k * 0.9), fade('#0a4dff', '#35d8ff', -0.9, 0.7), [0, 0.5, 0], [0.38, 0.43, 0.34]),
    // The cap: a dome with a stripe over it, a band, a peak and a button.
    part(new THREE.SphereGeometry(1, Math.round(14 * k), Math.round(6 * k), 0, PI * 2, 0, PI / 2), fade(...CAP, 0, 0.8), [0, 0.79, -0.02], [0.275, 0.25, 0.27], [-0.16, 0, 0]),
    part(new THREE.TorusGeometry(1, 0.2, 4, Math.round(12 * k), PI), '#ffffff', [0, 0.79, -0.02], [0.262, 0.238, 0.262], [0, PI / 2, 0.16]),
    part(ball(k * 0.45), '#ff2f78', [0, 1.04, -0.06], 0.07),
    part(new THREE.TorusGeometry(0.265, 0.04, 4, Math.round(14 * k)), '#ff2f78', [0, 0.8, -0.02], 1, [PI / 2 - 0.16, 0, 0]),
    // A parcel on the back.
    part(box(0.4, 0.32, 0.2, 0.05), '#ffb55e', [0, 0.45, -0.38], 1, [0.1, 0, 0]),
    part(box(0.09, 0.335, 0.215, 0.03), '#ff2f78', [0, 0.45, -0.38], 1, [0.1, 0, 0]),
  ]
  for (const s of [1, -1]) {
    list.push(
      part(ball(k * 0.5), '#ff8a1f', [0.17 * s, 0.07, 0.06], [0.13, 0.09, 0.17]),
      part(ball(k * 0.5), '#5fe6ff', [(scared ? 0.42 : 0.47) * s, scared ? 0.85 : 0.52, 0.06], 0.105),
    )
    if (k >= 1) list.push(
      part(ball(0.75), '#ffffff', [0.135 * s, 0.6, 0.27], scared ? [0.14, 0.17, 0.09] : [0.125, 0.15, 0.09]),
      part(ball(0.5), '#1b1038', [0.12 * s, 0.6, 0.35], scared ? [0.035, 0.045, 0.02] : [0.07, 0.09, 0.025]),
      part(ball(0.3), '#ffffff', [0.12 * s + 0.03, 0.64, 0.372], 0.022, [0, 0, 0], GLOW),
    )
  }
  list.push(part(new THREE.TorusGeometry(0.17, 0.05, k < 1 ? 3 : 4, k < 1 ? 5 : 8, PI), '#ffffff', [0, 0.83, 0.22], [1.2, 0.9, 1], [PI / 2 - 0.2, 0, 0]))
  if (k >= 1) list.push(
    part(ball(0.7), '#6d0838', [0, scared ? 0.33 : 0.38, 0.29], scared ? [0.12, 0.12, 0.05] : [0.13, 0.075, 0.05]),
    part(ball(0.6), '#ff7aa8', [0, scared ? 0.27 : 0.35, 0.325], [0.07, 0.035, 0.03]),
  )
  return join(list)
}

const JUICE = ['#25c8ff', '#4a8bff', '#7fe9ff']
/** The Errands move like the kit's mob, but what they leave behind is blue. */
class Errands extends Crowd {
  override splat(b: Body, fx: Fx): void {
    const color = JUICE[Math.floor(b.phase * 7) % 3]!
    if (b.phase % 1 < 0.45) fx.splat(b.x, b.z, b.scale * 1.4, color)
    fx.burst([b.x, b.y + 0.4, b.z], { color: [color, '#d8f8ff'], count: 5, speed: 4, size: 0.08 })
    fx.chunks([b.x, b.y + 0.5, b.z], { color: [CAP[1], '#ff2f78'], count: 2, speed: 4, size: 0.09 })
    b.mood = 'gone'
  }
}
const helpers = new Map<string, THREE.BufferGeometry>()
export function errands(st: Stage, max: number): Crowd {
  if (!helpers.size) for (const [name, k, scared] of [['charge', 1, false], ['chargeFar', 0.48, false], ['flee', 1, true], ['fleeFar', 0.48, true]] as const) helpers.set(name, errand(k, scared))
  return st.addCrowd(new Errands(Object.fromEntries(helpers), max, 7))
}

// The gates.

const COLORS = {
  good: { post: ['#1f7bff', '#ffffff'], beam: ['#1257e8', '#39c6ff'], pane: ['#1d8bff', '#8ff0ff'], word: 'white' },
  bad: { post: ['#ff2f4e', '#ffffff'], beam: ['#c4103c', '#ff6a5a'], pane: ['#ff1f4f', '#ffa06a'], word: 'white' },
} as const
type Side = keyof typeof COLORS
const frames = new Map<Side, [THREE.BufferGeometry, THREE.BufferGeometry]>()
function frame(side: Side): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const had = frames.get(side)
  if (had) return had
  const k = COLORS[side], a = new THREE.Color(k.post[0]), b = new THREE.Color(k.post[1]), list: THREE.BufferGeometry[] = []
  for (const s of [1, -1]) {
    // Barber poles: fat, striped, with a gold ball on.
    const x = s * (GATE - 0.12)
    list.push(part(new THREE.CylinderGeometry(0.15, 0.17, TALL, 14, 24), (q, out) => void out.copy(((Math.atan2(q.z, q.x) / PI + q.y * 1.5 + 20) % 1) * 2 < 1 ? a : b), [x, TALL / 2, 0]))
    list.push(part(new THREE.CylinderGeometry(0.3, 0.36, 0.16, 14), '#ffc21f', [x, 0.08, 0], 1, [0, 0, 0], GOLD))
    list.push(part(ball(0.75), '#ffc21f', [x, TALL + 0.16, 0], 0.25, [0, 0, 0], GOLD))
  }
  list.push(part(new THREE.CapsuleGeometry(0.2, GATE * 2 - 0.5, 4, 12), fade(k.beam[1], k.beam[0], -1.2, 1.2), [0, TALL, 0], 1, [0, 0, PI / 2]))
  const pane = part(new RoundedBoxGeometry(GATE * 2 - 0.5, TALL - 0.3, 0.1, 2, 0.05), fade(k.pane[0], k.pane[1], -1, 1), [0, TALL / 2, 0], 1, [0, 0, 0], [0.12, 0, 1, 0.35])
  const made: [THREE.BufferGeometry, THREE.BufferGeometry] = [join(list), pane]
  frames.set(side, made)
  return made
}
let eyeWhite: THREE.BufferGeometry | undefined, pupil: THREE.BufferGeometry | undefined, brow: THREE.BufferGeometry | undefined

export const say = (g: Gate): string => {
  const v = Math.round(g.value)
  return g.op === '×' ? `×${v}` : v < 0 ? `-${short(-v)}` : `+${short(v)}`
}
export const short = (n: number): string => (n < 1000 ? String(Math.round(n)) : `${(n / 1000).toFixed(n < 10000 ? 1 : 0)}K`)

/** A gate with a number, and opinions: its eyes follow the crowd, and a bad one scowls until you win it over. */
export class GateToy {
  readonly object = new THREE.Group()
  readonly rule: Gate
  readonly z: number
  /** It is the next row the crowd comes to. */
  next = false
  private side: Side
  private readonly body = new THREE.Group()
  private readonly post: THREE.Mesh
  private readonly pane: THREE.Mesh
  private readonly word: Word
  private readonly eyes: { ball: THREE.Mesh; pupil: THREE.Mesh; brow: THREE.Mesh }[]
  private readonly squish = spring(0, 330, 11)
  private readonly grow = spring(0, 190, 13)
  private readonly st: Stage
  private glow = 0
  private y = hang(99, false, false)
  private t: number

  constructor(kit: Kit, st: Stage, rule: Gate, z: number) {
    this.rule = rule
    this.st = st
    this.z = z
    this.t = rule.id * 1.3
    this.side = good(rule) ? 'good' : 'bad'
    const [post, pane] = frame(this.side)
    this.post = mesh(post)
    this.pane = new THREE.Mesh(pane, (glass ??= keep(toyMaterial({ transparent: true, opacity: 0.66, depthWrite: false }, { key: 'pane' }))))
    this.word = kit.word(st, say(rule), { size: 0.98, max: 6 })
    this.eyes = [-1, 1].map((s) => {
      const white = mesh((eyeWhite ??= part(ball(), '#ffffff')), false), dot = mesh((pupil ??= part(ball(0.75), INK)), false), hair = mesh((brow ??= part(new THREE.CapsuleGeometry(0.05, 0.3, 4, 8), INK, [0, 0, 0], 1, [0, 0, PI / 2])), false)
      white.position.set(s * 0.3, TALL + 0.24, 0.1)
      white.scale.set(0.27, 0.3, 0.2)
      this.body.add(white, dot, hair)
      return { ball: white, pupil: dot, brow: hair }
    })
    this.body.add(this.post, this.pane, this.word.object)
    this.object.add(this.body)
    this.object.position.set(rule.x, 0, z)
    this.grow.target = 1
    this.body.scale.setScalar(0.01)
    st.add(this)
  }
  /** A snowball went in. */
  fed(turned: boolean): void {
    this.squish.kick(turned ? 9 : 2.6)
    this.glow = turned ? 1 : Math.max(this.glow, 0.35)
    this.word.set(say(this.rule))
    if (!turned) return
    this.side = 'good'
    ;[this.post.geometry, this.pane.geometry] = frame('good')
    const o = this.object.position
    this.st.fx.ring([o.x, 1.1, o.z + 0.5], 2.6, '#8ff0ff', false, 0.45)
    this.st.fx.chunks([o.x, 1.4, o.z + 0.4], { color: ['#ffffff', '#8ff0ff', '#1f7bff'], count: 14, speed: 6, size: 0.1 })
  }
  /** The crowd has gone by, perhaps through it: out of the picture. */
  used(through: boolean): void {
    this.squish.kick(through ? -10 : 0)
    this.glow = through ? 1 : 0
    this.grow.target = 0
  }
  update(dt: number): void {
    this.t += dt
    this.squish.update(dt)
    this.grow.update(dt)
    const o = this.object, moved = this.rule.x - o.position.x
    o.position.x = this.rule.x
    const k = Math.max(0.01, this.grow.value), s = 1 + clamp(this.squish.value, -0.4, 0.4) + 0.012 * Math.sin(this.t * 6)
    this.body.scale.set(k / Math.sqrt(s), k * s, k / Math.sqrt(s))
    this.body.rotation.z = damp(this.body.rotation.z, clamp(-moved / Math.max(dt, 0.001) / 22, -0.25, 0.25), 12, dt)
    this.glow = Math.max(0, this.glow - dt * 2.4)
    if (this.glow > 0) this.st.fx.glow(o.position.x, 1.1, o.position.z + 0.3, 2.2, this.side === 'good' ? '#6fe9ff' : '#ff7a5a', 0.4 * this.glow)
    const to = this.st.rig.anchor, near = to.z - o.position.z
    this.y = damp(this.y, hang(near, this.next, Math.abs(to.x / 0.72 - o.position.x) < GATE), 12, dt)
    this.post.castShadow = this.next
    const out = clamp((this.y - 1.2) / 0.6, 0, 1), up = this.next ? 0 : clamp((this.y - 1.6) / (UP - 1.6), 0, 1)
    // A gate stretches as it is fed. Its number does too, but no higher up: there is another behind it.
    this.word.object.position.set(0, this.y / Math.max(1, s), 0.2 + 0.25 * out)
    this.word.object.scale.setScalar(Math.min(1, 3.3 / Math.max(1, this.word.text.length)) * scale(near))
    this.show()
    const dx = clamp((to.x - o.position.x) * 0.05, -0.1, 0.1), blink = this.t % 2.7 < 0.1 ? 0.12 : 1, mad = this.side === 'bad'
    for (const [i, e] of this.eyes.entries()) {
      const side = i ? 1 : -1, b = e.ball.position
      b.y = damp(b.y, TALL + 0.24 + (UP - 1.65) * up, 12, dt)
      e.ball.scale.y = 0.3 * blink
      e.pupil.scale.set(mad ? 0.09 : 0.14, (mad ? 0.1 : 0.17) * blink, 0.06)
      e.pupil.position.set(b.x + dx - side * 0.03, b.y - 0.07, b.z + 0.17)
      e.brow.position.set(b.x, b.y + (mad ? 0.17 : 0.36 + 0.03 * Math.sin(this.t * 5)), b.z + 0.18)
      e.brow.rotation.z = side * (mad ? 0.5 : -0.25)
    }
    this.st.fx.shade(o.position.x - GATE + 0.12, o.position.z, 0.6)
    this.st.fx.shade(o.position.x + GATE - 0.12, o.position.z, 0.6)
  }
  /** The far one of a pair is half out of the picture by the time it matters, so its number moves over in
   *  its gate, and gets smaller if it must: a minus or a digit that is cut off is a lie. */
  private show(): void {
    const cam = this.st.rig.camera, w = this.word.object, o = this.object.position
    p.set(o.x, w.position.y, o.z + w.position.z).applyMatrix4(cam.matrixWorldInverse)
    const edge = -p.z * Math.tan((cam.fov * PI) / 360) * cam.aspect * 0.95, wide = this.word.text.length * 0.44 * w.scale.x
    const room = (Math.min(edge, p.x + GATE) - Math.max(-edge, p.x - GATE)) / 2, k = clamp(room / wide, 0.5, 1)
    w.scale.multiplyScalar(k)
    if (edge > wide * k) w.position.x = clamp(p.x, wide * k - edge, edge - wide * k) - p.x
  }
  leave(): void {
    this.word.dispose()
    this.st.remove(this.word)
    this.st.remove(this)
  }
}

/** Bands of a carpet nobody would miss, from one end to the other. */
const RUG = ['#ff2f78', '#ffe9f4', '#ff2f78', '#ffc21f', '#6a2ae0', '#25c8ff', '#6a2ae0', '#ffc21f', '#ff2f78', '#ffe9f4', '#ff2f78'].map((x) => new THREE.Color(x))
let carpet: THREE.BufferGeometry | undefined
/** Milo is not the only one who was evicted: a rolled-up carpet, off down the street by itself. */
export class Roller {
  readonly object = new THREE.Group()
  readonly rule: Hazard
  readonly z: number
  private readonly st: Stage
  private readonly drum: THREE.Mesh
  private y = 7
  private vy = 0
  constructor(st: Stage, rule: Hazard, z: number) {
    this.rule = rule
    this.z = z
    this.st = st
    if (!carpet) {
      const half = rule.w - 0.05, R = 0.66, list = [
        // Bands with a zigzag edge, right round it.
        part(new THREE.CylinderGeometry(R, R, half * 2, 30, 44, true), (q, out) => {
          const zig = Math.abs(((Math.atan2(q.z, q.x) / PI + 2) * 5) % 1 - 0.5) * 0.09
          out.copy(RUG[Math.min(RUG.length - 1, Math.floor(clamp((q.y + zig) / (half * 2) + 0.5, 0, 0.999) * RUG.length))]!)
        }, [0, 0, 0], 1, [0, 0, PI / 2], VINYL),
        // The edge it was rolled up from, so that it is seen to turn.
        part(new RoundedBoxGeometry(half * 2, 0.12, 0.3, 2, 0.05), '#ffe9f4', [0, R + 0.02, 0.1], 1, [0.12, 0, 0], VINYL),
      ]
      for (const s of [1, -1]) {
        list.push(part(new THREE.CircleGeometry(R, 40), '#a3125c', [s * half, 0, 0], 1, [0, (s * PI) / 2, 0], VINYL))
        // The roll, from its end.
        const roll = new THREE.CatmullRomCurve3(Array.from({ length: 34 }, (_, i) => new THREE.Vector3(s * (half + 0.01), Math.cos(i * 0.55) * (0.08 + i * 0.0165), Math.sin(i * 0.55) * (0.08 + i * 0.0165))))
        list.push(part(new THREE.TubeGeometry(roll, 80, 0.032, 5), '#ffe9f4', [0, 0, 0], 1, [0, 0, 0], VINYL))
        // And a fringe.
        for (let i = 0; i < 18; i++) list.push(part(new THREE.CapsuleGeometry(0.035, 0.16, 2, 5), '#ffc21f', [s * (half + 0.07), Math.cos(i * 0.349) * (R - 0.02), Math.sin(i * 0.349) * (R - 0.02)], 1, [0, 0, PI / 2], VINYL))
      }
      carpet = join(list)
    }
    this.drum = mesh(carpet)
    this.object.add(this.drum)
    this.object.position.set(rule.x, this.y, z)
    st.add(this)
  }
  update(dt: number): void {
    this.vy -= 30 * dt
    this.y += this.vy * dt
    if (this.y < 0.75) {
      this.y = 0.75
      this.vy = Math.abs(this.vy) > 2 ? -this.vy * 0.35 : 0
    }
    this.object.position.set(this.rule.x, this.y, this.z)
    this.drum.rotation.x += dt * 9
    // Out of the way once it has had its turn.
    if (this.z > this.st.rig.anchor.z + 1) this.object.scale.setScalar(damp(this.object.scale.x, 0.01, 9, dt))
    this.st.fx.shade(this.rule.x, this.z, 1.5)
  }
  leave(): void {
    this.st.remove(this)
  }
}
