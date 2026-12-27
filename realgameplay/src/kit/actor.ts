// A character you can direct: `play` an action, `feel` something, `look` at someone, and call
// `update` every frame. Actions blend into each other, faces blend apart from them, and hair, head
// and belly follow on springs, so nothing ever stops dead.

import * as THREE from 'three'

import { clamp, spring, type Spring } from '../games/juice.ts'
import { rng } from '../games/rng.ts'
import { actOf, type ActName } from './acts.ts'
import type { PetSpec, ToySpec } from './cast.ts'
import { Face, FEEL, headMaterial, mixExpr, type Expr, type Feeling } from './face.ts'
import type { Bundle, Model } from './format.ts'
import type { Gun } from './guns.ts'
import { keep, toyMaterial } from './material.ts'
import { mixPose, stand, type HandShape, type Pose } from './pose.ts'
import { smooth } from './smooth.ts'
import { shade, step, type V3 } from './surface.ts'

const TOY = keep(toyMaterial())
/** What lava leaves of hair and clothes. */
const CRISP = keep(toyMaterial({ color: '#5b4656' }))
const part = (g: THREE.BufferGeometry, cast: boolean, m: THREE.Material = TOY): THREE.Mesh => {
  const o = new THREE.Mesh(g, m)
  o.castShadow = cast
  o.receiveShadow = true
  return o
}

export interface PlayOptions {
  /** Seconds to blend in from whatever it was doing. */
  fade?: number
  speed?: number
  /** Start this far into the action (a crowd that does not move as one). */
  from?: number
}

let count = 0

export abstract class Actor {
  /** Place, turn (`rotation.y`; 0 faces the camera side, +z) and scale it freely. */
  readonly object = new THREE.Group()
  readonly face: Face
  readonly spec: ToySpec | PetSpec
  /** Radius of the soft shadow under it. */
  readonly shadow: number
  /** The highest it may jump, in its own scale: for a low ceiling. */
  leap = Infinity
  protected readonly pivot = new THREE.Group()
  protected abstract readonly head: THREE.Object3D
  protected readonly flop: Spring = spring(0, 140, 7)
  protected readonly flopSide: Spring = spring(0, 140, 7)
  protected readonly nod: Spring = spring(0, 240, 12)
  protected readonly squish: Spring = spring(0, 320, 11)
  protected kick = 0
  private act: ActName = 'idle'
  private base: ActName = 'idle'
  private baseSpeed = 1
  private speed = 1
  private t = 0
  private from: Pose = stand()
  private fade = 0
  private fadeT = 1
  private pose: Pose = stand()
  private asked: Expr | null = null
  private now: Expr = FEEL.calm
  private was: Expr = FEEL.calm
  private feelFor = 0.12
  private feelT = 1
  private target: THREE.Object3D | THREE.Vector3 | null = null
  private gaze = new THREE.Vector2()
  private blinkIn: number
  private readonly random: () => number
  private readonly last = new THREE.Vector3()
  private readonly speedWas = new THREE.Vector3()
  private fresh = true

  protected constructor(spec: ToySpec | PetSpec, bundle: Bundle) {
    this.spec = spec
    this.shadow = spec.shadow
    this.random = rng(++count * 7919)
    this.blinkIn = 0.8 + this.random() * 2
    this.face = new Face(spec.face, bundle.grids.heights!)
    this.object.add(this.pivot)
    this.pivot.scale.setScalar(spec.scale)
    this.object.name = spec.name
  }

  /** Do something. A one-shot (jump, hit) falls back to the last thing that loops; `fall` stays down. */
  play(name: ActName, o: PlayOptions = {}): this {
    const act = actOf(name, this.spec.kind === 'pet')
    if (name === this.act && !act.length) {
      this.speed = o.speed ?? 1
      return this
    }
    this.from = this.pose
    this.fade = o.fade ?? (act.length ? 0.06 : 0.16)
    this.fadeT = 0
    this.act = name
    this.t = o.from ?? 0
    this.speed = o.speed ?? 1
    if (!act.length || act.stays) {
      this.base = name
      this.baseSpeed = this.speed
    }
    this.asked = null
    this.turnFace(act.feel ? FEEL[act.feel] : FEEL.calm, 0.1)
    return this
  }
  get playing(): ActName {
    return this.act
  }

  /** Wear a face over the action's own, until the next `play`. A name, or a name with changes. */
  feel(f: Feeling | Partial<Expr>, more: Partial<Expr> = {}, fade = 0.12): this {
    const e = typeof f === 'string' ? { ...FEEL[f], ...more } : { ...this.want(), ...f }
    this.asked = e
    this.turnFace(e, fade)
    return this
  }
  /** Eyes first, then the head, on something in the world; `null` lets go. */
  look(at: THREE.Object3D | THREE.Vector3 | null): this {
    this.target = at
    return this
  }
  /** Squash now, by about this much (0.3 is a lot), and wobble back. */
  bump(amount = 0.2): this {
    this.squish.kick(-amount * 18)
    return this
  }
  /** Where its head is in the world. */
  headAt(out = new THREE.Vector3()): THREE.Vector3 {
    this.head.updateWorldMatrix(true, false)
    return out.setFromMatrixPosition(this.head.matrixWorld)
  }

  update(dt: number): void {
    const pet = this.spec.kind === 'pet'
    let act = actOf(this.act, pet)
    this.t += dt * this.speed
    if (act.length && !act.stays && this.t >= act.length) {
      const back = this.asked
      this.play(this.base, { fade: 0.14, speed: this.baseSpeed })
      if (back) this.feel(back)
      act = actOf(this.act, pet)
    }
    this.fadeT += dt
    const f = this.fade > 0 ? clamp(this.fadeT / this.fade, 0, 1) : 1
    this.pose = mixPose(this.from, act.at(this.t), f * f * (3 - 2 * f))

    // Springs: what trails behind is pushed by how the body speeds up, in its own frame.
    const { position: p, rotation } = this.object
    if (this.fresh) {
      this.last.copy(p)
      this.fresh = false
    }
    if (dt > 0) {
      const vx = (p.x - this.last.x) / dt, vy = (p.y - this.last.y) / dt, vz = (p.z - this.last.z) / dt
      const c = Math.cos(rotation.y), s = Math.sin(rotation.y)
      const ax = clamp((vx - this.speedWas.x) / dt, -60, 60), ay = clamp((vy - this.speedWas.y) / dt, -60, 60), az = clamp((vz - this.speedWas.z) / dt, -60, 60)
      this.flop.kick((-(ax * s + az * c) * 0.05 - ay * 0.03) * dt * 10)
      this.flopSide.kick((ax * c - az * s) * 0.05 * dt * 10)
      this.nod.kick(-ay * 0.02 * dt * 10)
      this.speedWas.set(vx, vy, vz)
      this.last.copy(p)
      for (const q of [this.flop, this.flopSide, this.nod, this.squish]) q.update(dt)
      this.kick *= Math.exp(-dt * 14)
    }
    this.feelT += dt
    this.blinkIn -= dt
    if (this.blinkIn < -0.13) this.blinkIn = 1.4 + this.random() * 3
    this.aim(dt)
    this.shape(this.pose, this.expression())
  }

  /** This frame's face: what it feels, where it looks, and a blink. */
  private expression(): Expr {
    const f = clamp(this.feelT / this.feelFor, 0, 1)
    const e = { ...mixExpr(this.was, this.now, f) }
    if (this.target && e.mode !== 1) {
      e.gx = this.gaze.x
      e.gy = this.gaze.y
    }
    if (this.blinkIn < 0 && e.mode === 0 && e.lid > 0.3) e.lid *= 1 - 0.95 * Math.sin((clamp(-this.blinkIn / 0.13, 0, 1)) * Math.PI)
    return e
  }
  private want(): Expr {
    const own = actOf(this.act, this.spec.kind === 'pet').feel
    return this.asked ?? (own ? FEEL[own] : FEEL.calm)
  }
  private turnFace(e: Expr, fade: number): void {
    this.was = mixExpr(this.was, this.now, clamp(this.feelT / this.feelFor, 0, 1))
    this.now = e
    this.feelFor = Math.max(fade, 0.001)
    this.feelT = 0
  }

  protected headTurn = new THREE.Vector2()
  private aim(dt: number): void {
    let yaw = 0, pitch = 0
    if (this.target) {
      const at = this.target instanceof THREE.Vector3 ? va.copy(this.target) : this.target.getWorldPosition(va)
      at.sub(this.headAt(vb)).applyQuaternion(this.pivot.getWorldQuaternion(qa).invert())
      yaw = Math.atan2(at.x, at.z)
      pitch = Math.atan2(at.y, Math.hypot(at.x, at.z))
      if (Math.abs(yaw) > 2.4) yaw = pitch = 0
    }
    const hy = clamp(yaw * 0.65, -1.15, 1.15), hp = clamp(pitch * 0.5, -0.5, 0.5)
    const k = 1 - Math.exp(-dt * 12)
    this.headTurn.x += (hy - this.headTurn.x) * k
    this.headTurn.y += (hp - this.headTurn.y) * k
    this.gaze.set(clamp((yaw - this.headTurn.x) / 0.6, -1, 1), clamp((pitch - this.headTurn.y) / 0.6, -1, 1))
  }

  protected abstract shape(p: Pose, e: Expr): void
  /** Throw away what is only its own; the shapes it shares stay. */
  dispose(): void {
    this.object.removeFromParent()
    this.face.geo.dispose()
    this.face.eyes.geometry.dispose()
  }
}

const ROWS = 18, SEG = 12
const UP = new THREE.Vector3(0, 1, 0)

/** The hands, in this character's skin or gloves. */
function tint(g: THREE.BufferGeometry, bottom: string, top: string): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry()
  for (const n of ['position', 'normal', 'aMat']) out.setAttribute(n, g.getAttribute(n))
  out.setIndex(g.index)
  const P = g.getAttribute('position'), L = g.getAttribute('color')
  const C = new Float32Array(P.count * 3), a = new THREE.Color(bottom), b = new THREE.Color(top), c = new THREE.Color()
  for (let i = 0; i < P.count; i++) {
    c.copy(a).lerp(b, step(0, 0.36, P.getY(i)))
    shade(c, 1 - (1 - L.getX(i)) * 2)
    c.toArray(C, i * 3)
  }
  out.setAttribute('color', new THREE.BufferAttribute(C, 3))
  return out
}
const painted = new WeakMap<ToySpec, Record<HandShape, THREE.BufferGeometry>>()

/** Two arms, two legs, a head on a neck. */
export class Toy extends Actor {
  declare readonly spec: ToySpec
  protected readonly head = new THREE.Group()
  private readonly torso = new THREE.Group()
  private readonly hair = new THREE.Group()
  private hat: THREE.Object3D | null = null
  private readonly cloth: THREE.Mesh[] = []
  private readonly hands: [THREE.Mesh, THREE.Mesh]
  private readonly feet: [THREE.Mesh, THREE.Mesh]
  private readonly limbs: THREE.Mesh
  private readonly P: Float32Array
  private readonly shapes: Record<HandShape, THREE.BufferGeometry>
  private gun: Gun | null = null
  private up = 0
  private upTo = 0
  private readonly held: [THREE.Object3D | null, THREE.Object3D | null] = [null, null]

  constructor(spec: ToySpec, bundle: Bundle, hands: Model) {
    super(spec, bundle)
    const { nodes } = bundle
    this.head.add(part(nodes.head!, true, headMaterial(this.face)), this.face.mesh)
    if (nodes.gear) this.head.add(part(nodes.gear, true))
    if (nodes.hair) {
      const m = part(nodes.hair, true), v = spec.hairPivot
      m.position.set(-v[0], -v[1], -v[2])
      this.hair.position.set(...v)
      this.hair.add(m)
      this.cloth.push(m)
      this.head.add(this.hair)
    }
    let own = painted.get(spec)
    if (!own) painted.set(spec, (own = Object.fromEntries(Object.entries(hands).map(([k, g]) => [k, tint(g, spec.hand.bottom, spec.hand.top)])) as Record<HandShape, THREE.BufferGeometry>))
    this.shapes = own
    this.hands = [part(own.relax, false), part(own.relax, false)]
    this.feet = [part(nodes.foot!, false), part(nodes.foot!, false)]
    const body = part(nodes.body!, true)
    this.cloth.push(body)
    this.torso.add(body, this.head, ...this.hands)

    const n = ROWS * SEG * 4
    this.P = new Float32Array(n * 3)
    const C = new Float32Array(n * 3), M = new Float32Array(n * 4), idx: number[] = []
    const c = new THREE.Color()
    for (let k = 0; k < 4; k++) for (let i = 0; i < ROWS; i++) {
      const mat = (k < 2 ? spec.arm : spec.leg).paint(i / (ROWS - 1), c)
      for (let j = 0; j < SEG; j++) {
        const o = (k * ROWS + i) * SEG + j
        c.toArray(C, o * 3)
        M.set(mat, o * 4)
        if (i === ROWS - 1) continue
        const q = (k * ROWS + i) * SEG + ((j + 1) % SEG)
        idx.push(o, q, o + SEG, q, q + SEG, o + SEG)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3))
    g.setAttribute('color', new THREE.BufferAttribute(C, 3))
    g.setAttribute('aMat', new THREE.BufferAttribute(M, 4))
    g.setIndex(idx)
    this.limbs = part(g, true)
    this.limbs.frustumCulled = false
    this.limbs.name = 'limbs'
    this.pivot.add(this.torso, this.limbs, ...this.feet)
    this.update(0)
  }

  /** Give it a gun (or take it away). Both hands go to it whatever the legs are doing. */
  arm(gun: Gun | null): this {
    this.gun?.object.removeFromParent()
    this.gun = gun
    if (gun) this.torso.add(gun.object)
    return this
  }
  /** Hold the gun up beside the head to be admired, in one hand; or bring it back down. */
  show(on: boolean, now = false): this {
    this.upTo = on ? 1 : 0
    if (now) this.up = this.upTo
    return this
  }
  override update(dt: number): void {
    this.up += (this.upTo - this.up) * (1 - Math.exp(-dt * 16))
    super.update(dt)
  }
  /** One shot: the gun jumps, the shoulders take it. Returns where the muzzle is. */
  shoot(out = new THREE.Vector3()): THREE.Vector3 {
    if (!this.gun) return this.headAt(out)
    this.kick = Math.min(1.4, this.kick + this.gun.spec.kick)
    this.squish.kick(-0.6 * this.gun.spec.kick)
    return this.gun.muzzle(out)
  }
  /** Hair and clothes gone to a crisp; or as good as new. Never the skin: a face painted black is no joke. */
  singe(on: boolean): this {
    for (const o of this.cloth) o.material = on ? CRISP : TOY
    return this
  }
  /** Put something on its head. `at` is from the middle of the head, which is about 0.8 across, in its own scale;
   *  `null` takes it off. */
  wear(what: THREE.Object3D | null, at: V3 = [0, 0.4, 0]): this {
    this.hat?.removeFromParent()
    this.hat = what
    if (what) {
      what.position.set(...at)
      this.head.add(what)
    }
    return this
  }
  /** Carry something, or someone, on a raised hand. `at` is from the palm, in its own scale; `null`
   *  empties the hand. */
  hold(what: THREE.Object3D | null, side: 'left' | 'right' = 'left', at: V3 = [0, 0.1, 0]): this {
    const i = side === 'left' ? 0 : 1
    this.held[i]?.removeFromParent()
    this.held[i] = what
    if (what) {
      this.torso.add(what)
      what.userData.at = at
    }
    return this
  }

  override dispose(): void {
    super.dispose()
    this.limbs.geometry.dispose()
  }

  protected shape(p: Pose, e: Expr): void {
    const s = this.spec, k = s.reach / 0.48
    const sq = clamp(p.squash + this.squish.value * 0.06, 0.55, 1.6), inv = 1 / Math.sqrt(sq)
    this.pivot.position.y = Math.min(p.lift, this.leap) * s.scale
    this.pivot.rotation.set(p.tilt, p.yaw, p.roll, 'YXZ')
    const up = this.gun ? this.up : 0, armed = this.gun ? 1 - up : 0
    this.torso.position.set(p.hipX, s.hipY * (0.4 + 0.6 * sq) + p.hip, 0)
    this.torso.rotation.set(p.lean * (1 - 0.5 * armed) - 0.12 * this.kick, p.twist * (1 - 0.7 * armed) + 0.3 * armed, p.sway, 'YXZ')
    this.torso.scale.set(inv, sq, inv)
    this.head.position.set(s.neck[0], s.neck[1] + p.neck, s.neck[2])
    this.head.rotation.set(p.headPitch - this.headTurn.y + clamp(this.nod.value * 0.4, -0.3, 0.3), p.headYaw + this.headTurn.x - 0.3 * armed, p.headRoll, 'YXZ')
    const hs = p.headSquash - this.nod.value * 0.05, hi = 1 / Math.sqrt(hs)
    this.head.scale.set(hi / inv, hs / sq, hi / inv)
    this.hair.rotation.set(clamp(p.flop + this.flop.value * 0.5, -0.45, 0.45), 0, clamp(this.flopSide.value * 0.5 + p.sway * 0.8, -0.4, 0.4))
    if (this.gun) {
      const g = this.gun.object, spec = this.gun.spec, z = spec.scale * k * (1 - 0.2 * up)
      g.scale.setScalar(z)
      g.rotation.set(-0.06 - 0.22 * this.kick - 1.12 * up, -0.42 - 0.55 * up, 0.1 * (1 - up), 'YXZ')
      // The grip hand sits off the hip, out to the side, where a camera behind still sees the gun.
      g.position.set(-spec.grip[0], -spec.grip[1], -spec.grip[2]).multiplyScalar(z).applyEuler(g.rotation).add(va.set((-0.62 - 0.26 * up) * k, (0.26 + 0.2 * up) * k, (0.34 - 0.16 * this.kick - 0.24 * up) * k))
      g.updateMatrix()
    }
    this.torso.updateMatrix()
    for (const [i, h] of [p.l, p.r].entries()) {
      const m = this.hands[i]!, sg = i ? -1 : 1
      const A = a.set(s.shoulder[0] * sg, s.shoulder[1], s.shoulder[2])
      const B = b.set(h.p[0] * sg, h.p[1], h.p[2]).multiplyScalar(s.reach).add(A)
      let shape = h.shape, own = h.own
      const dir = t2.set(h.dir[0] * sg, h.dir[1], h.dir[2]), pal = t3.set(h.palm[0] * sg, h.palm[1], h.palm[2])
      if (this.gun && (i || up < 0.5)) {
        const { grip, fore } = this.gun.spec
        B.set(...(i ? grip : fore)).applyMatrix4(this.gun.object.matrix)
        shape = 'fist'
        own = 1
        dir.set(i ? 0.1 : -0.5, 0.45, 0.8)
        pal.set(i ? 1 : -0.3, i ? 0 : 1, 0)
        // From the wrist, not the knuckles.
        B.addScaledVector(t1.copy(dir).normalize(), -0.1 * s.hand.scale)
      }
      const load = this.held[i]
      if (load) {
        // A waiter's hand: up beside the head, palm to the sky, whatever the rest is doing.
        B.set(sg * 1.0, 0.72 + 0.35 * (h.p[1] + 0.4) * 0.3, 0.55).multiplyScalar(s.reach).add(A)
        shape = 'open'
        own = 1
        dir.set(sg * 0.45, 0.15, 1)
        pal.set(0, 1, 0)
      }
      m.geometry = this.shapes[shape]
      const len = A.distanceTo(B)
      const C = c1.copy(A).lerp(B, 0.5).addScaledVector(t4.set(h.bend[0] * sg, h.bend[1], h.bend[2]), Math.max(0.12, s.reach * 1.55 - len) * 0.9)
      const y = t1.copy(B).sub(C).normalize()
      if (own > 0) y.lerp(dir.normalize(), own).normalize()
      const z = pal.addScaledVector(y, -pal.dot(y)).normalize()
      const x = t4.crossVectors(y, z)
      const K = s.hand.scale
      m.matrixAutoUpdate = false
      m.matrix.makeBasis(x.multiplyScalar(-sg * K), t5.copy(y).multiplyScalar(K), t6.copy(z).multiplyScalar(K)).setPosition(B)
      m.matrixWorldNeedsUpdate = true
      const what = this.held[i]
      if (what) {
        const at = what.userData.at as V3
        what.position.copy(B).addScaledVector(t5, 0.2).add(t6.set(at[0] * sg, at[1], at[2]))
      }
      for (const q of [A, C, B]) q.applyMatrix4(this.torso.matrix)
      this.tube(i, A, C, B, s.arm.r)
    }
    for (const [i, f] of [p.fl, p.fr].entries()) {
      const m = this.feet[i]!, sg = i ? -1 : 1
      m.position.set((s.stance + f.p[0] * s.stride) * sg, Math.max(0, f.p[1] * s.stride), f.p[2] * s.stride)
      m.rotation.set(f.pitch, f.yaw * sg, 0, 'YXZ')
      const A = a.set(s.hip[0] * sg, s.hip[1], s.hip[2]).applyMatrix4(this.torso.matrix)
      const B = b.set(0, 0.13, 0).applyEuler(m.rotation).add(m.position)
      const C = c1.copy(A).lerp(B, 0.5).add(t2.set(sg * 0.15, 0, 0.6).multiplyScalar(Math.max(0.04, 0.45 - A.distanceTo(B)) * 0.8))
      this.tube(2 + i, A, C, B, s.leg.r)
    }
    this.limbs.geometry.getAttribute('position').needsUpdate = true
    smooth(this.limbs.geometry)
    this.face.update(e)
  }

  /** A rubber hose from A to B by way of C. */
  private tube(k: number, A: THREE.Vector3, C: THREE.Vector3, B: THREE.Vector3, r: (u: number) => number): void {
    const side = t6.set(0, 0, 1)
    for (let i = 0; i < ROWS; i++) {
      const u = i / (ROWS - 1), v = 1 - u
      const px = v * v * A.x + 2 * u * v * C.x + u * u * B.x, py = v * v * A.y + 2 * u * v * C.y + u * u * B.y, pz = v * v * A.z + 2 * u * v * C.z + u * u * B.z
      const T = t1.set(v * (C.x - A.x) + u * (B.x - C.x), v * (C.y - A.y) + u * (B.y - C.y), v * (C.z - A.z) + u * (B.z - C.z)).normalize()
      if (i === 0) side.copy(Math.abs(T.y) > 0.9 ? t2.set(1, 0, 0) : UP)
      const n = t3.copy(side).addScaledVector(T, -side.dot(T)).normalize()
      side.copy(n)
      const q = t4.crossVectors(T, n), rad = r(u)
      for (let j = 0; j < SEG; j++) {
        const an = (j / SEG) * Math.PI * 2, co = Math.cos(an) * rad, si = Math.sin(an) * rad, o = ((k * ROWS + i) * SEG + j) * 3
        this.P[o] = px + n.x * co + q.x * si
        this.P[o + 1] = py + n.y * co + q.y * si
        this.P[o + 2] = pz + n.z * co + q.z * si
      }
    }
  }
}
const va = new THREE.Vector3(), vb = new THREE.Vector3(), qa = new THREE.Quaternion()
const a = new THREE.Vector3(), b = new THREE.Vector3(), c1 = new THREE.Vector3()
const t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), t3 = new THREE.Vector3(), t4 = new THREE.Vector3(), t5 = new THREE.Vector3(), t6 = new THREE.Vector3()

/** A small one, all in one piece, with ears. */
export class Pet extends Actor {
  declare readonly spec: PetSpec
  protected readonly head = new THREE.Group()
  private readonly ears: [THREE.Object3D, THREE.Object3D]

  constructor(spec: PetSpec, { nodes, grids }: Bundle) {
    super(spec, { nodes, grids })
    this.ears = [1, -1].map((sg) => {
      const g = new THREE.Group()
      g.position.set(spec.ear[0] * sg, spec.ear[1], spec.ear[2])
      const m = part(nodes.ear!, true)
      m.scale.x = sg
      g.add(m)
      return g
    }) as THREE.Object3D[] as [THREE.Object3D, THREE.Object3D]
    this.head.position.y = spec.ground
    this.head.add(part(nodes.head!, true, headMaterial(this.face)), part(nodes.gear!, false), this.face.mesh, ...this.ears)
    this.pivot.add(this.head)
    this.update(0)
  }

  protected shape(p: Pose, e: Expr): void {
    const sq = clamp(p.squash + this.squish.value * 0.06, 0.5, 1.6), inv = 1 / Math.sqrt(sq), s = this.spec.scale
    this.pivot.position.y = Math.min(p.lift, this.leap) * s
    this.pivot.scale.set(inv * s, sq * s, inv * s)
    this.pivot.rotation.set(p.tilt + p.lean, p.yaw + this.headTurn.x, p.roll + p.sway, 'YXZ')
    const flap = clamp(p.flap - this.nod.value * 0.8, -0.3, 1.9)
    this.ears.forEach((q, i) => (q.rotation.z = (flap + this.flopSide.value * 0.2) * (i ? -1 : 1)))
    this.face.update(e)
  }
}
