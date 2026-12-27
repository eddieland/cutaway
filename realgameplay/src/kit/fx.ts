// Everything that flies, splashes, glows or rains, in a dozen draws. Fire and forget: `burst`,
// `coins`, `splat`, `muzzle`, `ring`, `confetti`, `chunks`; the stage updates it. Contact shadows
// live here too, because they are the same trick.

import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

import { calm } from '../games/juice.ts'
import { rng } from '../games/rng.ts'
import type { Model } from './format.ts'
import { toyMaterial } from './material.ts'
import { CANDY, LACQUER, type Mat, type V3 } from './surface.ts'

const m = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color()
const Z = new THREE.Vector3(0, 0, 1)

/** Instances refilled every frame. */
export class Pool {
  readonly mesh: THREE.InstancedMesh
  private n = 0
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, max: number, shadow = false) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = shadow
    this.mesh.setColorAt(0, c.set('#fff'))
    this.end()
  }
  begin(): void {
    this.n = 0
  }
  add(x: number, y: number, z: number, turn: THREE.Quaternion, scale: number | V3, color: string, k = 1): void {
    if (this.n >= this.mesh.instanceMatrix.count) return
    if (typeof scale === 'number') s.setScalar(scale)
    else s.set(...scale)
    this.mesh.setMatrixAt(this.n, m.compose(p.set(x, y, z), turn, s))
    this.mesh.setColorAt(this.n++, c.set(color).multiplyScalar(k))
  }
  end(): void {
    this.mesh.count = this.n
    this.mesh.visible = this.n > 0
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.instanceColor!.needsUpdate = true
  }
}

/** A soft round spot: how solid it is at each distance from the middle (0 to 1). Its pixels are ours, not a
 *  2D canvas's: a phone that resets its graphics wipes those too, and three would upload the blank. */
export function dot(stops: [number, number][], rgb: V3 = [255, 255, 255]): THREE.DataTexture {
  const n = 128, data = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const d = Math.min(1, Math.hypot((i % n) + 0.5 - n / 2, Math.floor(i / n) + 0.5 - n / 2) / (n / 2))
    const at = stops.findIndex(([x]) => x >= d), [x1, a1] = stops[at < 0 ? stops.length - 1 : at]!, [x0, a0] = stops[at > 0 ? at - 1 : 0]!
    data.set([...rgb, 255 * (at > 0 ? a0 + ((a1 - a0) * (d - x0)) / (x1 - x0) : a1)], i * 4)
  }
  const t = new THREE.DataTexture(data, n, n)
  t.colorSpace = THREE.SRGBColorSpace
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

function plain(g: THREE.BufferGeometry, mat: Mat): THREE.BufferGeometry {
  const n = g.getAttribute('position').count
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3))
  g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(n * 4).map((_, i) => mat[i % 4]!), 4))
  g.deleteAttribute('uv')
  return g
}

type Kind = 'drops' | 'coins' | 'balls' | 'chunks' | 'planks' | 'panels' | 'confetti' | 'stars'
interface Bit {
  kind: Kind
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  rx: number; ry: number; spin: number
  age: number; life: number; size: number; gravity: number; bounce: number
  color: string
  /** Fly to here once it has fallen a little (coins to a purse). */
  to: THREE.Object3D | THREE.Vector3 | null
}

export interface Burst {
  color?: readonly string[] | string
  count?: number
  speed?: number
  size?: number
  /** Extra push, metres a second. */
  push?: V3
  life?: number
}

export class Fx {
  readonly object = new THREE.Group()
  private readonly pools: Record<Kind | 'splatA' | 'splatB' | 'glows' | 'shades' | 'rings', Pool>
  private readonly bits: Bit[] = []
  private readonly puddles: { x: number; z: number; r: number; age: number; turn: number; color: string }[] = []
  private readonly rings: { at: V3; age: number; life: number; r: number; color: string; flat: boolean }[] = []
  private readonly flashes: { at: V3; age: number; life: number; r: number }[] = []
  private readonly blobs: number[] = []
  private readonly random = rng(5)
  private t = 0

  constructor(props: Model) {
    const toy = toyMaterial()
    const flat = (map: THREE.Texture, blending: THREE.Blending): THREE.Material => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending, fog: false, toneMapped: false })
    const drop = new THREE.SphereGeometry(1, 10, 8), P = drop.getAttribute('position')
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i)
      if (y > 0) P.setXYZ(i, P.getX(i) * (1 - y * 0.75), y * 1.7, P.getZ(i) * (1 - y * 0.75))
    }
    drop.computeVertexNormals()
    this.pools = {
      drops: new Pool(plain(drop, [0.06, 0, 1, 0.12]), toy, 160),
      coins: new Pool(props.coin!, toy, 110),
      balls: new Pool(plain(new THREE.SphereGeometry(1, 18, 12), LACQUER), toy, 80),
      chunks: new Pool(plain(new THREE.SphereGeometry(1, 12, 8).scale(1, 0.8, 0.9), LACQUER), toy, 70),
      planks: new Pool(plain(new RoundedBoxGeometry(4, 0.8, 0.8, 1, 0.3), LACQUER), toy, 40),
      panels: new Pool(plain(new RoundedBoxGeometry(2, 1.5, 0.45, 1, 0.18), LACQUER), toy, 40),
      confetti: new Pool(plain(new THREE.SphereGeometry(1, 6, 4).scale(0.09, 0.05, 0.018), LACQUER), toy, 140),
      stars: new Pool(props.star!, toy, 50),
      splatA: new Pool(props.splatA!, toy, 30),
      splatB: new Pool(props.splatB!, toy, 30),
      glows: new Pool(new THREE.PlaneGeometry(2, 2), flat(dot([[0, 1], [0.25, 0.55], [1, 0]]), THREE.AdditiveBlending), 24),
      shades: new Pool(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), flat(dot([[0, 0.85], [0.42, 0.62], [0.75, 0.2], [1, 0]], [46, 8, 110]), THREE.NormalBlending), 260),
      rings: new Pool(new THREE.PlaneGeometry(2, 2), flat(dot([[0, 0], [0.7, 0], [0.86, 0.8], [0.92, 0.8], [1, 0]]), THREE.AdditiveBlending), 14),
    }
    this.object.add(...Object.values(this.pools).map((x) => x.mesh))
    this.pools.shades.mesh.renderOrder = 1
    this.pools.glows.mesh.renderOrder = 5
    this.pools.rings.mesh.renderOrder = 6
  }

  private bit(kind: Kind, at: V3, o: Partial<Bit>): void {
    if (this.bits.length > 420) this.bits.shift()
    const r = this.random
    this.bits.push({ kind, x: at[0], y: at[1], z: at[2], vx: 0, vy: 0, vz: 0, rx: r() * 6, ry: r() * 6, spin: 4 + r() * 6, age: 0, life: 1, size: 1, gravity: 14, bounce: 0, color: '#fff', to: null, ...o })
  }
  private spray(kind: Kind, at: V3, o: Burst, more: Partial<Bit> = {}): void {
    const r = this.random, n = Math.ceil((o.count ?? 12) * (calm() ? 0.5 : 1)), v = o.speed ?? 5
    const colors = typeof o.color === 'string' ? [o.color] : (o.color ?? CANDY)
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, up = r() * 1.3, k = v * (0.5 + r() * 0.8)
      this.bit(kind, at, { vx: Math.cos(a) * Math.cos(up) * k + (o.push?.[0] ?? 0), vy: Math.sin(up) * k + v * 0.3 + (o.push?.[1] ?? 0), vz: Math.sin(a) * Math.cos(up) * k + (o.push?.[2] ?? 0), size: (o.size ?? 0.09) * (0.6 + r()), life: (o.life ?? 0.9) * (0.7 + r() * 0.5), color: colors[Math.floor(r() * colors.length)]!, ...more })
    }
  }

  /** Wet drops. Jam, soda, tears, sweat. */
  burst(at: V3, o: Burst = {}): void {
    this.spray('drops', at, o)
  }
  /** Solid bits that bounce: a crate, a hat. */
  chunks(at: V3, o: Burst = {}): void {
    this.spray('chunks', at, { size: 0.16, speed: 6, ...o }, { bounce: 0.45, life: 1.3 })
  }
  /** What is left of a crate: lengths of its frame and pieces of its sides. */
  wreck(at: V3, o: Burst & { frame?: string } = {}): void {
    const n = o.count ?? 6
    this.spray('planks', at, { size: 0.15, speed: 6, ...o, color: o.frame ?? '#ffffff', count: n }, { bounce: 0.4, life: 1.4 })
    this.spray('panels', at, { size: 0.2, speed: 6, ...o, count: n }, { bounce: 0.4, life: 1.4 })
  }
  /** Money. With `to` it hangs, then flies home. */
  coins(at: V3, count = 12, to: Bit['to'] = null): void {
    this.spray('coins', at, { count, speed: 5.5, size: 0.8, life: to ? 1.1 : 1.8, color: '#ffffff' }, { bounce: to ? 0 : 0.4, to })
  }
  /** Paper and money from the sky, over `at`. The win. */
  rain(at: V3, coins = 30): void {
    if (calm()) return
    const r = this.random
    for (let i = 0; i < coins + 70; i++) {
      const money = i < coins
      this.bit(money ? 'coins' : 'confetti', [at[0] + (r() - 0.5) * 6, at[1] + 3 + r() * 5, at[2] + 1 - r() * 6], { vy: money ? -1 : -1.2 - r(), gravity: money ? 6 : 0.4, bounce: money ? 0.35 : 0, life: money ? 3 : 4.5, size: 0.9 + r() * 0.3, color: money ? '#ffffff' : CANDY[i % 6]! })
    }
  }
  /** Two arcs of tears off a face. Call it now and then while someone cries. */
  tears(head: THREE.Vector3, scale = 1, turn = 0): void {
    const r = this.random
    for (const sg of [1, -1]) {
      const v = (1.5 + r() * 0.8) * scale, a = turn + sg * 1.1
      this.bit('drops', [head.x + Math.sin(a) * 0.36 * scale, head.y + 0.08 * scale, head.z + Math.cos(a) * 0.36 * scale], { vx: Math.sin(a) * v, vy: 2.4 * Math.sqrt(scale), vz: Math.cos(a) * v, size: 0.065 * scale, gravity: 9, life: 0.9, color: '#7fdcff' })
    }
  }
  /** A puddle that stays a while. */
  splat(x: number, z: number, r = 1, color = '#ff2f6e'): void {
    if (this.puddles.length >= 60) this.puddles.shift()
    this.puddles.push({ x, z, r, age: 0, turn: this.random() * 6.3, color })
  }
  /** A shockwave: flat on the ground, or facing the camera. */
  ring(at: V3, r = 2, color = '#ffffff', flat = true, life = 0.4): void {
    this.rings.push({ at, age: 0, life, r, color, flat })
  }
  /** One frame of fire where a gun goes off, or a comic star where something lands. */
  muzzle(at: V3 | THREE.Vector3, r = 0.8): void {
    this.flashes.push({ at: at instanceof THREE.Vector3 ? [at.x, at.y, at.z] : at, age: 0, life: 0.11, r })
  }
  /** A hit you feel: star, ring, bits. */
  impact(at: V3, r = 1, color: readonly string[] | string = CANDY): void {
    this.flashes.push({ at, age: 0, life: 0.2, r: r * 1.5 })
    // No wider than it is high, or the ground cuts it off.
    this.ring(at, Math.min(r * 1.8, Math.max(0.5, at[1])), '#ffffff', false, 0.3)
    this.spray('chunks', at, { count: 8, color, speed: 5 * Math.sqrt(r), size: 0.1 * r }, { bounce: 0.4 })
  }

  /** For things redrawn every frame, between the game's update and the stage's: a shot in flight. */
  ball(x: number, y: number, z: number, r: number, color: string): void {
    this.loose.push(['balls', x, y, z, r, color])
  }
  /** A star that turns to the camera: sparkles, dizzy birds. */
  star(x: number, y: number, z: number, r: number, color = '#ffe23d'): void {
    this.loose.push(['stars', x, y, z, r, color])
  }
  /** Warm light in the air. `k` is small: 0.2 is plenty. */
  glow(x: number, y: number, z: number, r: number, color: string, k = 0.2): void {
    this.loose.push(['glows', x, y, z, r, color, k])
  }
  /** A soft shadow on the ground, this frame. */
  shade(x: number, z: number, r: number, y = 0.025): void {
    this.blobs.push(x, y, z, r)
  }
  private readonly loose: [Kind | 'glows', number, number, number, number, string, number?][] = []

  clear(): void {
    this.bits.length = this.puddles.length = this.rings.length = this.flashes.length = 0
  }

  update(dt: number, camera: THREE.Camera): void {
    this.t += dt
    const o = this.pools, look = camera.quaternion
    for (const x of Object.values(o)) x.begin()
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i]!
      b.age += dt
      if (b.age >= b.life) {
        this.bits.splice(i, 1)
        continue
      }
      b.vy -= b.gravity * dt
      if (b.kind === 'confetti') b.x += Math.sin(this.t * 4 + b.rx * 3) * dt * 0.6
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.z += b.vz * dt
      const floor = b.kind === 'coins' ? 0.08 : b.size * 0.5
      if (b.y < floor) {
        if (!b.bounce) {
          if (b.kind === 'confetti' || b.kind === 'coins') b.y = floor
          else {
            this.bits.splice(i, 1)
            continue
          }
        } else {
          b.y = floor
          b.vy = Math.abs(b.vy) * b.bounce
          b.vx *= 0.6
          b.vz *= 0.6
          b.spin *= 0.5
        }
      }
      let x = b.x, y = b.y, z = b.z, k = Math.min(1, (b.life - b.age) / 0.2)
      if (b.to) {
        const u = Math.max(0, (b.age / b.life - 0.45) / 0.55) ** 2
        const at = b.to instanceof THREE.Vector3 ? s.copy(b.to) : b.to.getWorldPosition(s)
        x += (at.x - x) * u
        y += (at.y + 0.6 - y) * u
        z += (at.z - z) * u
        k = 1 - 0.5 * u
      }
      if (b.kind === 'drops') q.setFromUnitVectors(UP, s.set(-b.vx, -b.vy, -b.vz).normalize())
      else q.setFromEuler(e.set(b.rx + b.spin * b.age, b.ry + b.spin * 0.7 * b.age, 0))
      o[b.kind].add(x, y, z, q, b.size * k, b.color)
    }
    for (let i = this.puddles.length - 1; i >= 0; i--) {
      const u = this.puddles[i]!
      u.age += dt
      if (u.age > 6) {
        this.puddles.splice(i, 1)
        continue
      }
      const k = u.r * (u.age < 0.18 ? 1.12 * Math.sin((u.age / 0.18) * 1.9) : 1) * Math.min(1, (6 - u.age) / 0.6)
      ;(i % 2 ? o.splatA : o.splatB).add(u.x, 0.03, u.z, q.setFromEuler(e.set(0, u.turn, 0)), Math.max(0.01, k), u.color)
    }
    const age = <T extends { age: number; life: number }>(list: T[], draw: (x: T, u: number) => void): void => {
      for (let i = list.length - 1; i >= 0; i--) {
        const x = list[i]!
        draw(x, x.age / x.life)
        x.age += dt
        if (x.age >= x.life) list.splice(i, 1)
      }
    }
    age(this.rings, (x, u) => o.rings.add(...x.at, x.flat ? q.setFromEuler(e.set(-Math.PI / 2, 0, 0)) : look, x.r * (0.2 + 0.8 * (1 - (1 - u) ** 3)), x.color, 1 - u * u))
    age(this.flashes, (x, u) => {
      const [X, Y, Zz] = x.at, k = x.r * (1 - u * 0.5), roll = q2.setFromAxisAngle(Z, this.t * 9 + x.r)
      o.glows.add(X, Y, Zz, look, 1.6 * k, '#ff9a2f', 0.35 * (1 - u))
      o.stars.add(X, Y, Zz, q.copy(look).multiply(roll), k, '#ffb000', 1.2)
      p.set(0, 0, 0.3 * x.r).applyQuaternion(look)
      o.stars.add(X + p.x, Y + p.y, Zz + p.z, look, 0.64 * k, '#fff3a0', 1.5)
    })
    for (const [kind, x, y, z, r, color, k] of this.loose) o[kind].add(x, y, z, look, r, color, k ?? 1.2)
    this.loose.length = 0
    q.identity()
    for (let i = 0; i < this.blobs.length; i += 4) o.shades.add(this.blobs[i]!, this.blobs[i + 1]!, this.blobs[i + 2]!, q, this.blobs[i + 3]!, '#fff')
    this.blobs.length = 0
    for (const x of Object.values(o)) x.end()
  }
  dispose(): void {
    this.object.removeFromParent()
    for (const x of Object.values(this.pools)) {
      x.mesh.dispose()
      const mat = x.mesh.material as THREE.MeshBasicMaterial
      mat.map?.dispose()
      mat.dispose()
    }
  }
}
const UP = new THREE.Vector3(0, 1, 0)
