// Fat numbers in the world: the display face, inflated, inked behind, and bouncing when they
// change. One mesh a number, rewritten in place, so a counter can run every frame.

import * as THREE from 'three'

import { spring } from '../games/juice.ts'
import type { Bundle } from './format.ts'
import { keep, toyMaterial } from './material.ts'
import { INK } from './surface.ts'

/** Top and bottom of the letters. */
export const INKS = {
  white: ['#ffffff', '#ffe0f2'],
  gold: ['#fff27a', '#ff9d00'],
  green: ['#c8ff6a', '#12c95a'],
  red: ['#ff9a8a', '#ff1f4f'],
  blue: ['#a8f2ff', '#1f8bff'],
} as const satisfies Record<string, readonly [string, string]>
export type WordColor = keyof typeof INKS

let mat: THREE.Material | undefined
const TRACK = 0.035

export class Word {
  readonly object = new THREE.Group()
  private readonly mesh: THREE.Mesh
  private readonly glyphs: Bundle
  private room = 0
  private readonly pop = spring(1, 260, 13)
  private said = ''
  private color: WordColor
  private readonly size: number

  /** `size` is the height of a capital in the world, about; `max` how long a text to make room for
   *  at once: a longer one gets its room when it comes. */
  constructor(glyphs: Bundle, text: string, o: { size?: number; color?: WordColor; max?: number } = {}) {
    this.glyphs = glyphs
    this.color = o.color ?? 'white'
    this.size = (o.size ?? 1) / 0.72
    this.mesh = new THREE.Mesh(undefined, (mat ??= keep(toyMaterial({ fog: false }, { key: 'word' }))))
    this.grow(o.max ?? 6)
    this.mesh.frustumCulled = false
    this.object.add(this.mesh)
    this.set(text)
    this.update(0)
  }

  /** Room for this many letters. */
  private grow(room: number): void {
    this.room = room
    let v = 0, n = 0
    for (const g of Object.values(this.glyphs.nodes)) {
      v = Math.max(v, g.getAttribute('position').count)
      n = Math.max(n, g.index!.count)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v * room * 3), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(v * room * 3), 3, true))
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(v * room * 3), 3))
    g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(v * room * 4), 4, true))
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(n * room), 1))
    this.mesh.geometry.dispose()
    this.mesh.geometry = g
  }

  get text(): string {
    return this.said
  }

  /** Say something else, with a bounce if it is new. */
  set(text: string, color = this.color): void {
    if (text === this.said && color === this.color) return
    if (this.said) this.pop.kick(4.5)
    this.said = text
    this.color = color
    const chars = [...text]
    if (chars.length > this.room) this.grow(chars.length)
    const g = this.mesh.geometry
    const P = g.getAttribute('position').array, N = g.getAttribute('normal').array, C = g.getAttribute('color').array, M = g.getAttribute('aMat').array, I = g.index!.array
    const top = tmpA.set(INKS[color][0]), low = tmpB.set(INKS[color][1]), ink = tmpC.set(INK)
    const names = Object.keys(this.glyphs.nodes), widths = this.glyphs.grids.widths!
    const wide = (ch: string): number => (ch === ' ' ? 0.24 : (widths[names.indexOf(ch)] ?? 0) + TRACK)
    let x = -(chars.reduce((s, ch) => s + wide(ch), 0) - TRACK) / 2, v = 0, n = 0
    for (const ch of chars) {
      const s = this.glyphs.nodes[ch]
      if (s) {
        const p = s.getAttribute('position').array, c = s.getAttribute('color').array, idx = s.index!.array
        N.set(s.getAttribute('normal').array, v * 3)
        M.set(s.getAttribute('aMat').array, v * 4)
        for (let i = 0; i < p.length; i += 3) {
          const o = v * 3 + i
          P[o] = p[i]! + x
          P[o + 1] = p[i + 1]!
          P[o + 2] = p[i + 2]!
          const inked = c[i + 2]! > 32767, u = c[i + 1]! / 65535
          C[o] = inked ? ink.r : low.r + (top.r - low.r) * u
          C[o + 1] = inked ? ink.g : low.g + (top.g - low.g) * u
          C[o + 2] = inked ? ink.b : low.b + (top.b - low.b) * u
        }
        for (let i = 0; i < idx.length; i++) I[n++] = idx[i]! + v
        v += p.length / 3
      }
      x += wide(ch)
    }
    g.setDrawRange(0, n)
    for (const k of ['position', 'normal', 'color', 'aMat']) g.getAttribute(k).needsUpdate = true
    g.index!.needsUpdate = true
  }
  bounce(k = 1): void {
    this.pop.kick(5 * k)
  }
  update(dt: number): void {
    this.pop.update(dt)
    const s = this.pop.value
    this.mesh.scale.set(this.size * s, this.size * s * s, this.size * s)
  }
  /** Turn to the camera. */
  face(camera: THREE.Camera, roll = 0): void {
    this.object.quaternion.copy(camera.quaternion)
    if (roll) this.object.rotateZ(roll)
  }
  dispose(): void {
    this.object.removeFromParent()
    this.mesh.geometry.dispose()
  }
}
const tmpA = new THREE.Color(), tmpB = new THREE.Color(), tmpC = new THREE.Color()
