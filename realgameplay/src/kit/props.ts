// Things a game puts in the lane: number blocks, the stand a gun waits on, and the ad's fake cursor.

import * as THREE from 'three'

import { spring } from '../games/juice.ts'
import type { Bundle, Model } from './format.ts'
import type { Fx } from './fx.ts'
import type { Gun } from './guns.ts'
import { keep, toyMaterial } from './material.ts'
import { INK } from './surface.ts'
import { Word } from './words.ts'

let vinyl: THREE.Material | undefined
/** A baked shape as it is, in the kit's vinyl. */
export const solid = (g: THREE.BufferGeometry): THREE.Mesh => {
  const m = new THREE.Mesh(g, (vinyl ??= keep(toyMaterial())))
  m.castShadow = m.receiveShadow = true
  return m
}

const BLOCKS = {
  blue: { node: 'blockBlue', bits: ['#6fe9ff', '#1f7bff', '#ffffff'] },
  red: { node: 'blockRed', bits: ['#ffb14a', '#ff3a4e', '#ffffff'] },
  gold: { node: 'blockGold', bits: ['#fff27a', '#ff9d00', '#ff2f78'] },
} as const
export type BlockColor = keyof typeof BLOCKS

/** A fat crate with its number on the front: about 2.2 wide, 1.7 tall, 1.2 deep, standing on y = 0. */
export class NumberBlock {
  readonly object = new THREE.Group()
  readonly word: Word
  private color: BlockColor
  private readonly mesh: THREE.Mesh
  private readonly props: Model
  private readonly squish = spring(0, 420, 13)
  private readonly body: THREE.Group = new THREE.Group()
  private n: number

  constructor(props: Model, glyphs: Bundle, n: number, color: BlockColor = 'blue') {
    this.n = n
    this.color = color
    this.props = props
    this.mesh = solid(props[BLOCKS[color].node]!)
    this.word = new Word(glyphs, String(n), { size: 0.92, max: 5 })
    this.word.object.position.set(0, 0.86, 0.72)
    this.body.add(this.mesh, this.word.object)
    this.object.add(this.body)
    this.fit()
  }
  get value(): number {
    return this.n
  }
  set(n: number): void {
    if (n === this.n) return
    this.n = n
    this.word.set(String(Math.max(0, Math.ceil(n))))
    this.fit()
  }
  /** The same block in another colour. */
  paint(color: BlockColor): void {
    if (color === this.color) return
    this.color = color
    this.mesh.geometry = this.props[BLOCKS[color].node]!
  }
  /** Take one: the block flinches. */
  hit(k = 1): void {
    this.squish.kick(-5 * k)
  }
  /** To bits, with a ring. Take it out of the stage afterwards. */
  smash(fx: Fx): void {
    const p = this.object.getWorldPosition(new THREE.Vector3())
    fx.chunks([p.x, 0.9, p.z + 0.4], { color: BLOCKS[this.color].bits, count: 20, speed: 8, size: 0.24 })
    fx.ring([p.x, 0.06, p.z], 2.6)
    fx.impact([p.x, 0.95, p.z + 0.8], 0.9, BLOCKS[this.color].bits)
  }
  private fit(): void {
    this.word.object.scale.setScalar(Math.min(1, 3 / Math.max(1, this.word.text.length)))
  }
  update(dt: number): void {
    this.squish.update(dt)
    const s = 1 + THREE.MathUtils.clamp(this.squish.value, -0.35, 0.35), w = 1 / Math.sqrt(s)
    this.body.scale.set(w, s, w)
    this.body.position.z = -Math.abs(this.squish.value) * 0.4
    this.word.update(dt)
  }
  dispose(): void {
    this.word.dispose()
  }
}

/** A gun on its stand, turning in its own light: the thing to want. */
export class Pedestal {
  readonly object = new THREE.Group()
  readonly gun: Gun
  private t = 0
  private readonly fx: Fx
  constructor(props: Model, gun: Gun, fx: Fx) {
    this.gun = gun
    this.fx = fx
    const stand = solid(props.plinth!)
    stand.scale.setScalar(0.8)
    this.object.add(stand, gun.object)
    gun.object.scale.multiplyScalar(1.35)
  }
  update(dt: number): void {
    this.t += dt
    const t = this.t, g = this.gun.object
    g.position.set(0, 1.25 + 0.1 * Math.sin(t * 4), 0)
    g.rotation.set(-0.3, Math.PI / 2 + 0.55 + Math.sin(t * 2.2) * 0.4, 0, 'YXZ')
    if (!this.object.visible) return
    const p = this.object.getWorldPosition(tmp)
    this.fx.shade(p.x, p.z, 1.35)
    this.fx.glow(p.x, 1.35, p.z - 0.7, 1.3, '#ffae2a', 0.16)
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4 + t * 1.4
      this.fx.star(p.x + Math.cos(a) * 1.1, 1.3 + Math.sin(a * 1.3) * 0.9, p.z + 0.5 * Math.sin(a), 0.04 + 0.09 * (0.5 + 0.5 * Math.sin(t * 9 + i * 1.7)), '#fff3a0')
    }
  }
}

/** The Hand, in the world: the same glove, as big as a car, that drags Milo about. Its place is the tip
 *  of its finger; turn and scale `object` like anything else. */
export class Hand {
  readonly object = new THREE.Group()
  private readonly body = new THREE.Group()
  private readonly down = spring(0, 300, 14)
  private readonly v = new THREE.Vector3()
  private readonly spin = new THREE.Vector3()
  private flying = false
  constructor(props: Model) {
    const glove = solid(props.hand!)
    const ink = new THREE.Mesh(props.handInk!, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide, fog: false }))
    this.body.add(glove, ink)
    this.body.position.set(0.075, -0.508, 0)
    this.object.add(this.body)
    this.object.scale.setScalar(5)
  }
  /** A finger in somebody's cheek, whichever way they face. Every frame, and it goes where they go. */
  poke(who: { headAt(out?: THREE.Vector3): THREE.Vector3 }, size = 2.3): this {
    who.headAt(tmp)
    this.object.position.set(tmp.x + 0.36, tmp.y - 0.12, tmp.z + 0.3)
    this.object.rotation.set(-0.25, -0.2, 0.5)
    this.object.scale.setScalar(size)
    return this
  }
  /** Lean on whatever is under the finger. */
  press(on: boolean): this {
    this.down.target = on ? 1 : 0
    return this
  }
  /** Off with it: it goes spinning out of the picture. */
  knock(x = 7, y = 7, z = 3): this {
    this.v.set(x, y, z)
    this.spin.set(3, 2, x > 0 ? -7 : 7)
    this.flying = true
    this.press(false)
    return this
  }
  /** On its back in the road, beaten, tipped a little towards us. The place is the middle of it; scale it first. */
  lie(x: number, z: number, turn = 0.5): this {
    const o = this.object
    this.flying = false
    this.press(false)
    o.visible = true
    o.rotation.set(-Math.PI / 2 + 0.5, 0, turn)
    o.position.set(0, 0, 0)
    o.updateWorldMatrix(true, true)
    const box = new THREE.Box3().setFromObject(this.body, true), mid = box.getCenter(tmp)
    o.position.set(x - mid.x, -box.min.y, z - mid.z)
    return this
  }
  /** Upright again and to be seen, wherever it was: put it somewhere, or `poke` someone. */
  stand(): this {
    this.flying = false
    this.object.visible = true
    this.object.rotation.set(0, 0, 0)
    return this
  }
  hide(): this {
    this.flying = false
    this.object.visible = false
    return this
  }
  update(dt: number): void {
    this.down.update(dt)
    this.body.scale.set(1 + 0.05 * this.down.value, 1 - 0.07 * this.down.value, 1)
    if (!this.flying) return
    const o = this.object
    this.v.y -= 9 * dt
    o.position.addScaledVector(this.v, dt)
    o.rotation.set(o.rotation.x + this.spin.x * dt, o.rotation.y + this.spin.y * dt, o.rotation.z + this.spin.z * dt)
    if (o.position.y < -8) this.hide()
  }
}

/** Milo's house, small enough to carry off. The Duke can take a bite out of it. */
export function house(props: Model, bitten = false): THREE.Group {
  const g = new THREE.Group()
  g.add(solid(props[bitten ? 'homeBit' : 'home']!))
  return g
}

/** The same glove as a fake cursor, playing the ad for you, badly. It lives on the glass, over everything. */
export class Cursor {
  readonly object = new THREE.Group()
  private readonly camera: THREE.PerspectiveCamera
  private readonly at = new THREE.Vector2()
  private readonly want = new THREE.Vector2()
  private readonly down = spring(0, 300, 18)
  private t = 0

  constructor(props: Model, camera: THREE.PerspectiveCamera) {
    this.camera = camera
    const front = { depthTest: true, fog: false } as const
    const hand = new THREE.Mesh(props.cursor!, toyMaterial(front, { key: 'cursor' }))
    const ink = new THREE.Mesh(props.cursorInk!, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide, fog: false }))
    this.object.add(hand, ink)
    this.object.visible = false
    camera.add(this.object)
  }
  /** Glide to a place on the stage: -1..1 across, -1..1 up. The first call just appears there. */
  to(x: number, y: number): void {
    this.want.set(x, y)
    if (!this.object.visible) this.at.copy(this.want)
    this.object.visible = true
  }
  press(on: boolean): void {
    this.down.target = on ? 1 : 0
  }
  hide(): void {
    this.object.visible = false
  }
  update(dt: number): void {
    this.t += dt
    this.down.update(dt)
    this.at.lerp(this.want, 1 - Math.exp(-dt * 9))
    const k = this.down.value, h = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2), s = 0.46 * h * (1 - 0.12 * k)
    const o = this.object
    o.scale.setScalar(s)
    o.rotation.set(-0.3 - k * 0.3, 0.25, 0.32 + 0.04 * Math.sin(this.t * 5), 'ZYX')
    tmp.set(-0.075, 0.5, 0).multiplyScalar(s).applyEuler(o.rotation)
    o.position.set(this.at.x * h * this.camera.aspect - tmp.x, this.at.y * h - tmp.y, -1 - tmp.z)
  }
}
const tmp = new THREE.Vector3()
