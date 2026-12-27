// The ladder of guns. Every gun points along +z; these are the places on it that matter.

import * as THREE from 'three'

import type { Model } from './format.ts'
import { keep, toyMaterial } from './material.ts'
import type { V3 } from './surface.ts'

export interface GunSpec {
  name: string
  /** Where the two hands go, and where the shot leaves. */
  grip: V3
  fore: V3
  muzzle: V3
  scale: number
  /** What it fires. */
  shot: { color: readonly string[]; size: number }
  /** How hard it kicks its owner, 0..1. */
  kick: number
}
export const GUNS = {
  popgun: { name: 'Popgun', grip: [0, -0.16, -0.17], fore: [0, -0.06, 0.12], muzzle: [0, 0, 0.36], scale: 1.5, shot: { color: ['#e08a4a'], size: 0.08 }, kick: 0.35 },
  fizzer: { name: 'Fizzer', grip: [0, -0.26, -0.19], fore: [0, -0.12, 0.2], muzzle: [0, 0.05, 0.54], scale: 1.2, shot: { color: ['#ffd23f', '#ff7a2f'], size: 0.12 }, kick: 0.5 },
  gobstopper: { name: 'Gobstopper', grip: [0, -0.3, -0.34], fore: [0, -0.26, 0.24], muzzle: [0, 0, 0.9], scale: 1.05, shot: { color: ['#ff3b6b', '#ffcf1f', '#25c8ff', '#35e07a', '#a04dff', '#ff8a1f'], size: 0.17 }, kick: 1 },
} satisfies Record<string, GunSpec>
export type GunName = keyof typeof GUNS

let solid: THREE.Material | undefined, glass: THREE.Material | undefined

export class Gun {
  readonly object = new THREE.Group()
  readonly spec: GunSpec
  readonly kind: GunName
  constructor(kind: GunName, model: Model) {
    this.kind = kind
    this.spec = GUNS[kind]
    const body = new THREE.Mesh(model[kind]!, (solid ??= keep(toyMaterial())))
    body.castShadow = true
    this.object.add(body)
    if (kind === 'gobstopper') {
      const globe = new THREE.Mesh(model.glass!, (glass ??= keep(toyMaterial({ transparent: true, opacity: 0.2, depthWrite: false }, { key: 'glass' }))))
      globe.renderOrder = 4
      this.object.add(globe)
    }
    this.object.scale.setScalar(this.spec.scale)
  }
  /** Where the shot leaves, in the world. */
  muzzle(out = new THREE.Vector3()): THREE.Vector3 {
    this.object.updateWorldMatrix(true, false)
    return out.set(...this.spec.muzzle).applyMatrix4(this.object.matrixWorld)
  }
}
