// What is loose in the oven, and what holds it: dinner in six dishes, stones that were lava a moment
// ago, steam and sparks, and the pins. Each is one draw, however many there are.

import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

import { Pool } from '../../kit/fx.ts'
import { DISHES, type Kit, type Piece, type Stage } from '../../kit/index.ts'
import { SOFT } from '../../kit/surface.ts'
import { calm, clamp } from '../juice.ts'
import { FRONT, lit, PINS } from './rock.ts'
import { CHAR, FOOD, LAVA, type Pin, type Run, STONE } from './sim.ts'

const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler(), none = new THREE.Quaternion()
const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1)
/** The same number for the same body, 0 to 1. */
const own = (i: number, k = 1): number => {
  const s = Math.sin(i * 12.9898 * k + 78.233) * 43758.5453
  return s - Math.floor(s)
}

/** A lump, not a ball. */
function lump(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 1), P = g.getAttribute('position'), n = P.count, C = new Float32Array(n * 3), M = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 0.94 + 0.16 * Math.sin(x * 3.1 + 1) * Math.cos(y * 2.7 + z * 2.3)
    P.setXYZ(i, x * k, y * k, z * k)
    C.fill(0.86 + 0.14 * y, i * 3, i * 3 + 3)
    M.set(SOFT, i * 4)
  }
  g.deleteAttribute('uv')
  g.setAttribute('color', new THREE.BufferAttribute(C, 3))
  g.setAttribute('aMat', new THREE.BufferAttribute(M, 4))
  g.computeVertexNormals()
  return g
}

/** A puff as a cartoon draws one: solid, a bunch of balls, gone by growing small. */
function cloud(): THREE.BufferGeometry {
  return mergeGeometries([[0, 0, 0, 0.72], [0.55, -0.12, 0.1, 0.48], [-0.52, -0.16, 0.12, 0.5], [0.2, 0.46, 0, 0.5], [-0.3, 0.36, 0.14, 0.42]].map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 1).translate(x!, y!, z!)))
}

/** A fat Z, one across. */
function zed(): THREE.BufferGeometry {
  const s = new THREE.Shape(([[-0.5, 0.5], [0.5, 0.5], [0.5, 0.22], [-0.02, -0.22], [0.5, -0.22], [0.5, -0.5], [-0.5, -0.5], [-0.5, -0.22], [0.02, 0.22], [-0.5, 0.22]] as const).map(([x, y]) => new THREE.Vector2(x, y)))
  return new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 1 })
}

interface Puff { x: number; y: number; z: number; vx: number; vy: number; age: number; life: number; r: number; color: string }
/** A pin that is out, on its way to the floor. */
interface Loose { x: number; y: number; vx: number; vy: number; turn: number; spin: number; length: number; age: number }

export class Props {
  private readonly dishes: Pool[]
  private readonly stones: Pool
  private readonly puffs: Pool
  private readonly sparks: Pool
  private readonly zeds: Pool
  private readonly rods: Pool
  private readonly tips: Pool
  private readonly rings: Pool
  private readonly air: Puff[] = []
  private readonly fire: Puff[] = []
  private readonly loose: Loose[] = []
  /** How far each body has rolled. */
  private turns = new Float32Array(0)
  private readonly stage: Stage
  private t = 0
  private ember = 0
  /** The pin to point out, if any. */
  glow: string | null = null

  constructor(kit: Kit, stage: Stage, light: THREE.IUniform) {
    this.stage = stage
    const pool = (name: Piece, max: number): Pool => {
      const m = kit.piece(name)
      return new Pool(m.geometry, m.material as THREE.Material, max, true)
    }
    this.dishes = DISHES.map((d) => pool(d, 40))
    this.rods = pool('pinRod', 8)
    this.tips = pool('pinTip', 8)
    this.rings = pool('pinRing', 8)
    this.stones = new Pool(lump(), lit(light, 'stone'), 160, true)
    this.puffs = new Pool(cloud(), new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#8f86e0', emissiveIntensity: 0.4, fog: false }), 90)
    this.sparks = new Pool(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, fog: false }), 60)
    this.zeds = new Pool(zed(), new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#a99cff', emissiveIntensity: 0.55, fog: false }), 12)
    for (const p of this.pools()) stage.scene.add(p.mesh)
  }
  private pools(): Pool[] {
    return [...this.dishes, this.stones, this.puffs, this.sparks, this.zeds, this.rods, this.tips, this.rings]
  }

  reset(run: Run): void {
    this.turns = new Float32Array(run.kind.length).map((_, i) => (own(i, 3) - 0.5) * 6)
    this.clear()
    this.glow = null
  }
  /** No more smoke, sparks or falling pins: the scene has changed. */
  clear(): void {
    this.air.length = this.fire.length = this.loose.length = 0
  }
  /** Which dish a piece of dinner is. */
  dish = (i: number): number => (i + Math.floor(i / DISHES.length) * 5 + Math.floor(own(Math.floor(i / 2)) * 2)) % DISHES.length

  steam(x: number, y: number, z: number, n = 2, color = '#ffffff', r = 0.2): void {
    if (calm()) n = Math.ceil(n / 2)
    for (let i = 0; i < n; i++) {
      if (this.air.length >= 90) this.air.shift()
      const a = Math.random() * 6.3
      this.air.push({ x: x + Math.cos(a) * 0.1, y: y + 0.05, z: z + 0.15, vx: Math.cos(a) * 0.55, vy: 1.1 + Math.random() * 1.2, age: 0, life: 0.6 + Math.random() * 0.6, r: r * (0.7 + Math.random() * 0.8), color })
    }
  }
  spark(x: number, y: number, z: number, n = 1): void {
    for (let i = 0; i < n && this.fire.length < 60; i++) {
      this.fire.push({ x, y, z, vx: (Math.random() - 0.5) * 1.6, vy: 1.2 + Math.random() * 1.8, age: 0, life: 0.5 + Math.random() * 0.6, r: 0.022 + Math.random() * 0.03, color: Math.random() < 0.5 ? '#ffd24a' : '#ff8a2a' })
    }
  }
  /** Out it comes, and it is heavy. */
  drop(p: Pin): void {
    this.loose.push({ x: p.tip[0] + p.ux * p.out, y: p.tip[1] + p.uy * p.out, vx: p.ux * Math.max(3, p.speed) * 0.6, vy: p.uy * 3 + 1.5, turn: 0, spin: -Math.sign(p.ux) * 2.6, length: p.length, age: 0 })
  }

  frame(run: Run, ahead: number, dt: number): void {
    this.t += dt
    const all = this.pools()
    for (const p of all) p.begin()
    let lava = 0, seen = 0
    for (let i = 0; i < run.n; i++) {
      const k = run.kind[i]!
      if (k === LAVA && Math.random() * ++seen < 1) lava = i
      if (k !== FOOD && k !== CHAR && k !== STONE) continue
      const vx = run.vx[i]!, r = run.r[i]!, x = run.x[i]! + vx * ahead, y = run.y[i]! + run.vy[i]! * ahead
      if (k === STONE) {
        // Red hot, then cold.
        const cool = clamp(run.age[i]! / 70, 0, 1)
        color.set('#ff7a24').lerp(cold.set(own(i, 5) < 0.5 ? '#6f6a92' : '#5a5580'), cool)
        q.setFromEuler(e.set(own(i, 2) * 6, own(i, 7) * 6, own(i, 11) * 6))
        this.stones.add(x, y, (own(i, 13) - 0.5) * 0.2, q, r * 1.5, `#${color.getHexString()}`, 1 + (1 - cool) * 1.4)
        continue
      }
      this.turns[i]! -= (vx * dt) / Math.max(0.12, r)
      q.setFromAxisAngle(Z, this.turns[i]!)
      q2.setFromAxisAngle(X, (own(i, 17) - 0.5) * 0.7)
      const burnt = k === CHAR, size = burnt ? r * 1.25 * (1 - 0.75 * clamp(run.age[i]! / 44, 0, 1) ** 2) : r * 1.14
      this.dishes[this.dish(i)]!.add(x, y, (own(i, 13) - 0.5) * 0.16, q.multiply(q2), size, burnt ? '#3a2530' : '#ffffff')
      if (burnt && run.age[i]! % 9 === 0) this.steam(x, y, 0.1, 1, '#5b4a66', 0.16)
    }
    // Now and then a spark, from anywhere in it.
    if (seen && (this.ember += dt * Math.min(9, seen * 0.2)) > 1) {
      this.ember = 0
      this.spark(run.x[lava]!, run.y[lava]! + 0.1, 0.25)
    }
    // Fast asleep, and everybody should know it.
    for (const b of run.nappers) if (b.state === 'asleep') for (let i = 0; i < 3; i++) {
      const u = (this.t * 0.45 + i / 3) % 1
      q.setFromAxisAngle(Z, 0.25 * Math.sin(u * 7 + i))
      this.zeds.add(b.x - 0.42 - 0.3 * u, b.y + 0.35 + 0.75 * u, 0.42, q, 0.2 * Math.sin(Math.PI * Math.min(1, u * 1.15)) * (0.6 + 0.6 * u), '#ffffff')
    }
    this.drawPins(run, ahead, dt)

    for (const list of [this.air, this.fire]) for (let i = list.length; i--; ) {
      const b = list[i]!
      if ((b.age += dt) >= b.life) {
        list.splice(i, 1)
        continue
      }
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.vx *= Math.exp(-dt * 2)
      const u = b.age / b.life, s = b.r * (list === this.air ? Math.sin(Math.PI * Math.min(1, 0.18 + u * 0.82)) * (1 + u * 0.9) : 1 - u)
      ;(list === this.air ? this.puffs : this.sparks).add(b.x, b.y, b.z, none, s, b.color)
    }
    for (const p of all) p.end()
  }

  private drawPins(run: Run, ahead: number, dt: number): void {
    const { fx } = this.stage
    const put = (x: number, y: number, z: number, turn: number, length: number, k = 1): void => {
      q.setFromAxisAngle(Z, turn)
      const ux = -Math.sin(turn), uy = Math.cos(turn), W = 0.125
      this.tips.add(x, y, z, q, W, '#ffffff', k)
      this.rods.add(x + ux * W * 1.6, y + uy * W * 1.6, z, q, [W, Math.max(0.1, length - 0.42 - W * 1.6), W], '#ffffff', k)
      this.rings.add(x + ux * (length - 0.42), y + uy * (length - 0.42), z, q, 1, '#ffffff', k)
    }
    for (const p of run.pins) {
      if (p.state === 'gone') continue
      const out = p.out + (p.state === 'moving' ? p.speed * ahead : 0)
      const mine = this.glow === p.id && p.state === 'in', beat = mine ? 0.5 + 0.5 * Math.sin(this.t * 7) : 0
      const pull = out + beat * 0.09
      put(p.tip[0] + p.ux * pull, p.tip[1] + p.uy * pull, PINS, Math.atan2(-p.ux, p.uy), p.length, 1 + beat * 0.7)
      if (mine) {
        fx.glow(p.ring[0], p.ring[1], FRONT + 0.2, 0.75 + beat * 0.25, '#ffe23d', 0.55)
        fx.star(p.ring[0] - p.ux * 0.5, p.ring[1] + 0.42, FRONT + 0.3, 0.1 + 0.06 * beat)
      }
    }
    for (let i = this.loose.length; i--; ) {
      const l = this.loose[i]!
      if ((l.age += dt) > 1.6) {
        this.loose.splice(i, 1)
        continue
      }
      l.vy -= 15 * dt
      l.x += l.vx * dt
      l.y += l.vy * dt
      l.turn += l.spin * dt
      put(l.x, l.y, PINS + 0.9 * Math.min(1, l.age * 4), Math.atan2(-Math.sign(l.vx), 0.0001) + l.turn, l.length)
    }
  }
}
const color = new THREE.Color(), cold = new THREE.Color()
