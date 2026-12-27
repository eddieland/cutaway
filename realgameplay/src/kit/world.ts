// A dressed street that never ends: one baked stretch, repeated around the camera, thin in the
// distance, and a backdrop that keeps its place on the horizon.

import * as THREE from 'three'

import { calm } from '../games/juice.ts'
import type { Model } from './format.ts'
import { toyMaterial } from './material.ts'

export type WorldName = 'bills' | 'snow'

/** What the sky and the air are like over a set: low, horizon, up, top, the haze things fade into, and
 *  whether it snows. */
export interface Look { sky: readonly [string, string, string, string]; fog: string; snow?: boolean }
export const LOOKS: Record<WorldName, Look> = {
  bills: { sky: ['#ffb4ab', '#ffbbda', '#7ccbff', '#317bed'], fog: '#ff9ccf' },
  snow: { sky: ['#ffc2a8', '#f7a8dc', '#8f8cf5', '#3a3fc4'], fog: '#cdb4ff', snow: true },
}

/** Snow that is always falling around the camera, however far down the lane that is. */
export class Snowfall {
  readonly object: THREE.InstancedMesh
  private t = 0
  private readonly most: number
  constructor(n = 132) {
    this.most = n
    const g = new THREE.IcosahedronGeometry(1, 1)
    this.object = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }), n)
    this.object.frustumCulled = false
  }
  update(dt: number, at: THREE.Vector3): void {
    // With reduced motion a few flakes, hanging in the air.
    const still = calm()
    this.object.count = still ? this.most / 4 : this.most
    if (!still) this.t += dt
    const wrap = (v: number, size: number): number => ((v % size) + size) % size
    for (let i = 0; i < this.object.count; i++) {
      const a = i * 2.399, w = 14, d = 20, r = 0.028 + 0.03 * ((i * 7) % 5) / 4
      const x = at.x + wrap(a * 5.3 + Math.sin(this.t * 0.9 + a) * 0.6 - at.x, w) - w / 2
      const z = at.z - 2.5 - wrap(a * 3.1 + at.z, d)
      flake.makeScale(r, r, r).setPosition(x, wrap(a * 1.7 - this.t * (1 + (i % 4) * 0.25), 10), z)
      this.object.setMatrixAt(i, flake)
    }
    this.object.instanceMatrix.needsUpdate = true
  }
}
const flake = new THREE.Matrix4()

/** How long one stretch of a world is. */
export const STRETCH = 36

export class World {
  readonly object = new THREE.Group()
  private readonly near: THREE.Mesh[]
  private readonly far: THREE.Mesh[]
  private readonly back: THREE.Mesh

  /** `ahead`: how many stretches are drawn in front of the camera. */
  constructor(model: Model, ahead = 5) {
    const mat = toyMaterial()
    const mesh = (g: THREE.BufferGeometry): THREE.Mesh => {
      const m = new THREE.Mesh(g, mat)
      m.receiveShadow = true
      this.object.add(m)
      return m
    }
    this.near = [0, 1].map(() => mesh(model.near!))
    this.far = Array.from({ length: ahead - 1 }, () => mesh(model.far!))
    this.back = mesh(model.back!)
    this.back.receiveShadow = false
  }

  /** Lay the street around a camera at `z` that looks along -z. Call it every frame; it is cheap. */
  follow(z: number): void {
    // The good one is always the one underfoot: the thin one shows its seams from close by.
    const first = Math.floor((2 - z) / STRETCH)
    this.near.forEach((m, i) => (m.position.z = -(first + i) * STRETCH))
    // One behind the camera too, for a shot that looks back.
    this.far.forEach((m, i) => (m.position.z = -(i === 0 ? first - 1 : first + 1 + i) * STRETCH))
    this.back.position.z = z
  }
}
