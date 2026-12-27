// What stands in the lane: bills, as number blocks that crack, bulge and burst, the ladder's walls, and guns
// on their stands with their power counting up over them. The rules know where; this is how it looks.

import * as THREE from 'three'

import type { Kit, NumberBlock, Pedestal, Stage, Word } from '../../kit/index.ts'
import { clamp, ease } from '../juice.ts'
import { rng } from '../rng.ts'
import { lookOf, dress } from './arsenal.ts'
import { type Block, type Gun, power, upgradeCost } from './sim.ts'

/** The rules' road is 2 wide; this one is 6. */
export const WIDE = 3
/** A block is a point to the rules and a metre thick here: it stands this much further on. */
export const DEEP = 0.95
export const at = (z: number): number => -z

const BITS = { blue: ['#6fe9ff', '#1f7bff', '#ffffff'], red: ['#ffb14a', '#ff3a4e', '#ffffff'], gold: ['#fff27a', '#ff9d00', '#ff2f78'] } as const

export const short = (n: number): string => (n < 10000 ? String(Math.ceil(n)) : `${(n / 1000).toFixed(n < 99500 ? 1 : 0).replace('.0', '')}K`)

const ink = new THREE.MeshBasicMaterial({ color: '#2a0f52', fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })
let web: THREE.BufferGeometry | undefined
/** Cracks from the number out to the frame, nearest pieces first, so they can grow. */
function cracks(): THREE.BufferGeometry {
  if (web) return web
  const r = rng(12), list: { d: number; p: number[] }[] = []
  const line = (x: number, y: number, a: number, left: number, w: number, d: number): void => {
    if (left <= 0) return
    const l = 0.13 + r() * 0.1, b = a + (r() - 0.5) * 1.3, X = clamp(x + Math.cos(b) * l, -0.86, 0.86), Y = clamp(y + Math.sin(b) * l, 0.2, 1.5)
    const nx = -Math.sin(b), ny = Math.cos(b), v = w * 0.72
    list.push({ d, p: [x + nx * w, y + ny * w, 0, x - nx * w, y - ny * w, 0, X + nx * v, Y + ny * v, 0, X + nx * v, Y + ny * v, 0, x - nx * w, y - ny * w, 0, X - nx * v, Y - ny * v, 0] })
    line(X, Y, a, left - 1, v, d + 1)
    if (r() < 0.4) line(X, Y, a + (r() < 0.5 ? 1 : -1), left - 2, v * 0.8, d + 1.5)
  }
  for (let i = 0; i < 8; i++) {
    const a = i * 0.785 + 0.3
    line(Math.cos(a) * 0.42, 0.86 + Math.sin(a) * 0.3, a, 6, 0.045, i * 0.35)
  }
  web = new THREE.BufferGeometry()
  web.setAttribute('position', new THREE.Float32BufferAttribute(list.sort((a, b) => a.d - b.d).flatMap((x) => x.p), 3))
  return web
}

/** A number block in the lane. It drops out of the sky, takes it, takes it, and goes. */
export class Crate {
  readonly rule: Block
  readonly thing: NumberBlock
  private readonly crack: THREE.Mesh
  private readonly size: THREE.Vector3
  private readonly far: number
  private hard: boolean
  private readonly stage: Stage
  private t = 0
  private landed = false
  private shown = -1
  private stagger = 0
  private gone = 0
  private way = 0
  private over = 0

  constructor(kit: Kit, stage: Stage, rule: Block, hard: boolean) {
    this.rule = rule
    this.stage = stage
    this.hard = hard
    const wall = rule.ladder !== undefined
    this.far = at(rule.z) - DEEP
    this.thing = kit.block(stage, 1, rule.x * WIDE, this.far, wall ? 'gold' : hard ? 'red' : 'blue')
    this.size = wall ? new THREE.Vector3(2.75, 1.02, 0.95) : new THREE.Vector3(0.75, 0.86, 0.85)
    const g = cracks().clone()
    g.setDrawRange(0, 0)
    this.crack = new THREE.Mesh(g, ink)
    this.crack.position.z = 0.625
    this.thing.word.object.parent!.add(this.crack)
    this.say()
    this.thing.object.position.y = 3
    this.thing.object.scale.copy(this.size)
  }
  get down(): boolean {
    return this.landed
  }
  private say(): void {
    if (this.rule.hp === this.shown) return
    this.shown = this.rule.hp
    const w = this.thing.word, text = `$${short(this.rule.hp)}`, k = Math.min(0.9, (this.rule.ladder === undefined ? 2.25 : 3.8) / Math.max(1, text.length))
    w.set(text)
    w.object.scale.set((k * this.size.y) / this.size.x, k, k)
    const hurt = 1 - this.rule.hp / this.rule.max, all = this.crack.geometry.getAttribute('position').count
    this.crack.geometry.setDrawRange(0, Math.floor((all * clamp(hurt * 1.15, 0, 1)) / 6) * 6)
  }
  /** Red is too tough for the gun he has now, whatever he had when it landed. */
  tough(on: boolean): void {
    if (on === this.hard || this.rule.ladder !== undefined) return
    this.hard = on
    this.thing.paint(on ? 'red' : 'blue')
    if (this.landed) this.thing.hit(0.8)
  }
  /** Shoulder-charged: it rocks away from him and goes over. */
  shove(way: number): void {
    if (this.way) return
    this.way = way
    this.thing.hit(1.5)
  }
  /** A wall's number stands clear of whoever is running at it. */
  clearOf(x: number): void {
    this.thing.word.object.position.x = clamp(x + 1.25, -1.5, 1.6) / this.size.x
  }
  hit(k: number): void {
    this.thing.hit(k)
    this.stagger = 1
    this.say()
  }
  /** `behind` him it sinks away: from there on it would only be in the picture's way. */
  update(dt: number, behind = false): void {
    this.t += dt
    if (behind) this.gone = Math.min(1, this.gone + dt * 8)
    const o = this.thing.object, u = this.t / 0.34
    // It comes from no higher than the words at the top of the picture.
    const pop = this.landed ? 1 : clamp(0.3 + u, 0, 1)
    if (!this.landed) {
      o.position.y = 2.6 * (1 - ease.inQuad(clamp(u, 0, 1)))
      if (u >= 1) {
        this.landed = true
        this.thing.hit(1.6)
        this.stage.fx.ring([o.position.x, 0.05, o.position.z], this.rule.ladder === undefined ? 1.7 : 4, '#ffffff', true, 0.35)
      }
    }
    // The nearer to bursting, the fatter it gets, and the more it shakes.
    const hurt = 1 - this.rule.hp / this.rule.max
    this.stagger *= Math.exp(-dt * 9)
    const fat = 1 + 0.16 * hurt * hurt + 0.03 * hurt * Math.sin(this.t * 26)
    o.scale.set(pop * this.size.x * (this.rule.ladder === undefined ? fat : 1), pop * this.size.y * fat * (1 - 0.98 * this.gone), pop * this.size.z * fat)
    if (this.rule.slide) o.position.x = this.rule.x * WIDE
    if (this.way) {
      this.over = Math.min(1, this.over + dt * 3.2)
      o.position.x = this.rule.x * WIDE + this.way * 1.5 * ease.outCubic(this.over)
      o.position.y = 0.35 * Math.sin(this.over * Math.PI)
    }
    o.rotation.z = -this.way * 1.35 * ease.inQuad(this.over) + 0.05 * this.stagger * (0.3 + hurt) * Math.sin(this.t * 60)
    o.rotation.y = 0.04 * this.stagger * Math.sin(this.t * 47)
    if (!this.gone && o.visible) this.stage.fx.shade(o.position.x, o.position.z, this.rule.ladder === undefined ? 1.25 : 2.6)
  }
  burst(): void {
    // Away from us, not in our face: we are running into where it was.
    const o = this.thing.object.position, wall = this.rule.ladder !== undefined, bits = BITS[wall ? 'gold' : this.hard ? 'red' : 'blue'], { fx } = this.stage
    for (const dx of wall ? [-2, 0, 2] : [0]) {
      fx.wreck([o.x + dx, 1, o.z], { color: bits, frame: wall ? '#ff2f78' : '#ffffff', count: wall ? 4 : 6, speed: 4.5, push: [0, 0.6, -7] })
      fx.chunks([o.x + dx, 0.9, o.z], { color: bits, count: wall ? 4 : 6, speed: 5.5, size: 0.13, push: [0, 2.5, -9] })
      fx.impact([o.x + dx, 0.95, o.z + 0.3], 0.8, bits)
    }
    fx.ring([o.x, 0.06, o.z], wall ? 3.4 : 1.8, bits[1], true, 0.35)
    this.leave()
  }
  leave(): void {
    this.crack.geometry.dispose()
    this.stage.remove(this.thing)
  }
}

/** A gun waiting on its stand. The number over it is its power, and shooting it counts it up. */
export class Prize {
  readonly rule: Gun
  stand: Pedestal
  private readonly kit: Kit
  private readonly stage: Stage
  private readonly word: Word
  private spare = false
  private readonly x: number
  private readonly z: number
  private kick = 0
  private t = 0
  private left = 0
  constructor(kit: Kit, stage: Stage, rule: Gun) {
    this.kit = kit
    this.stage = stage
    this.rule = rule
    this.x = rule.x * WIDE
    this.z = at(rule.z) - 0.25
    this.stand = this.build()
    this.word = kit.word(stage, this.text(), { size: 0.42, color: 'green', max: 6 })
  }
  show(on: boolean): void {
    this.stand.object.visible = this.word.object.visible = on
  }
  private text(): string {
    if (this.spare) return `+${short(power(this.rule.tier))}`
    const { tier, charge } = this.rule, a = power(tier), b = power(tier + 1)
    return short(a + (b - a) * clamp(charge / upgradeCost(tier), 0, 1))
  }
  private build(): Pedestal {
    const p = this.kit.pedestal(this.stage, lookOf(this.rule.tier).gun, this.x, this.z)
    p.object.scale.setScalar(0.74)
    dress(p.gun, this.rule.tier, this.rule.tier === 1 ? 1.15 : 1.3)
    return p
  }
  hit(): void {
    this.kick = Math.max(this.kick, 0.5)
    this.word.set(this.text())
  }
  /** Shot into something better. */
  better(): void {
    this.stage.remove(this.stand)
    this.stand = this.build()
    this.kick = 1
    this.word.set(this.text())
    this.word.bounce(1.6)
    this.stage.fx.ring([this.x, 1.35, this.z + 0.4], 1.25, '#ffe23d', false, 0.4)
    this.stage.fx.chunks([this.x, 1.3, this.z], { count: 10, speed: 4.5, size: 0.08, color: ['#ffe23d', '#ffffff', '#ff5fb4'] })
  }
  /** `gap` is how far ahead of him it is: the number is gone by the time it would fill the picture. */
  update(dt: number, better: boolean, gap: number): void {
    if (gap < -0.3) this.left += dt * 6
    // No better than his own: not green, not big, and worth its number in money.
    if (this.spare === better) {
      this.spare = !better
      this.word.set(this.text(), better ? 'green' : 'gold')
    }
    this.t += dt
    this.kick *= Math.exp(-dt * 7)
    const pop = Math.max(0.01, ease.outBack(clamp(this.t / 0.35, 0, 1)) * (1 - clamp(this.left, 0, 1))), k = (better ? 0.74 : 0.5) * pop * (1 + 0.28 * this.kick)
    this.stand.object.scale.set(k, k * (1 + 0.15 * this.kick), k)
    // On the road in front of it: over its head there is always some block's number behind.
    this.word.object.position.set(this.x, 0.42 + 0.12 * this.kick, this.z + 0.95)
    this.word.object.scale.setScalar(Math.max(0.01, (better ? 1 : 0.72) * pop * clamp((gap - 0.8) / 2.2, 0, 1)))
    this.word.face(this.stage.rig.camera, 0.05)
  }
  leave(): void {
    this.stage.remove(this.stand)
    this.stage.remove(this.word)
  }
}
