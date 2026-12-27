// A camera that acts. It is always on a shot; `cut` jumps to one, `move` travels to one, and the
// anchor (usually the hero) carries the whole thing along. Shake, punch and roll sit on top.

import * as THREE from 'three'

import { calm, ease } from '../games/juice.ts'
import type { V3 } from './surface.ts'

export interface Shot {
  /** Where the camera is and what it looks at, from the anchor. */
  at: V3
  to: V3
  /** Vertical, in degrees, on a phone; it widens by itself on a narrower stage. */
  fov?: number
  roll?: number
}

/** Shots that work, for a hero one and a half units tall at the anchor, running to -z. */
export const SHOTS = {
  /** Behind and above: the runner's working view. */
  run: { at: [0.5, 3.5, 6.0], to: [0.1, 1.35, -4.5], fov: 50 },
  /** Low, in front: the hero's face fills the frame. */
  face: { at: [0.25, 1.15, 3.1], to: [0, 1.35, 0], fov: 48, roll: 0.04 },
  /** The hero full height, from in front. */
  hero: { at: [0.5, 1.2, 4.9], to: [0, 1.25, 0], fov: 50 },
  /** From above, for someone flat on the floor. */
  floor: { at: [0.2, 3.4, 3.2], to: [0, 0.5, -0.8], fov: 52 },
  /** Up at someone enormous. */
  boss: { at: [-0.5, 0.9, 6.5], to: [0.2, 2.9, 0], fov: 52, roll: -0.05 },
} satisfies Record<string, Shot>

const lerp = THREE.MathUtils.lerp
const full = (s: Shot): Required<Shot> => ({ fov: 50, roll: 0, ...s })
/** The stage the fov is meant for: 390 by 780. */
const ASPECT = 0.5

export class Rig {
  readonly camera = new THREE.PerspectiveCamera(50, ASPECT, 0.1, 400)
  /** Move this every frame and the shot follows. */
  readonly anchor = new THREE.Vector3()
  /** What it is looking at, in the world. */
  readonly focus = new THREE.Vector3()
  private a: Required<Shot> = full(SHOTS.run)
  private b: Required<Shot> = this.a
  private t = 1
  private over = 1
  private curve: (u: number) => number = ease.inOutCubic
  private spin = { angle: 0, rate: 0 }
  private trauma = 0
  private zoom = 0
  private clock = 0

  cut(s: Shot): void {
    this.a = this.b = full(s)
    this.t = this.over = 1
    this.spin = { angle: 0, rate: 0 }
  }
  /** Travel there from wherever it is now. A push-in is a move to a nearer shot. */
  move(s: Shot, seconds = 0.6, curve: (u: number) => number = ease.inOutCubic): void {
    this.a = this.now()
    this.b = full(s)
    this.t = 0
    this.over = Math.max(0.001, seconds)
    this.curve = curve
  }
  /** Circle what it looks at, in radians a second. 0 stops where it is. */
  orbit(rate: number): void {
    this.spin.rate = rate
  }
  /** 0.2 a shot, 0.5 a hit, 1 the end of the world. */
  shake(k: number): void {
    this.trauma = Math.min(1, this.trauma + k * (calm() ? 0.2 : 1))
  }
  /** A quick zoom in that springs back. */
  punch(k = 1): void {
    if (!calm()) this.zoom = Math.max(this.zoom, k)
  }

  private now(): Required<Shot> {
    const u = this.curve(Math.min(1, this.t / this.over)), { a, b } = this
    const v = (p: V3, q: V3): V3 => [lerp(p[0], q[0], u), lerp(p[1], q[1], u), lerp(p[2], q[2], u)]
    return { at: v(a.at, b.at), to: v(a.to, b.to), fov: lerp(a.fov, b.fov, u), roll: lerp(a.roll, b.roll, u) }
  }

  /** `dt` in real seconds: the camera does not slow down with the world. */
  update(dt: number, aspect: number): void {
    this.t += dt
    this.clock += dt
    this.trauma = Math.max(0, this.trauma - dt * 1.7)
    this.zoom *= Math.exp(-dt * 7)
    this.spin.angle += this.spin.rate * dt
    const s = this.now(), c = this.camera, k = this.trauma ** 2, t = this.clock
    this.focus.set(...s.to).add(this.anchor)
    c.position.set(s.at[0] - s.to[0], s.at[1] - s.to[1], s.at[2] - s.to[2]).applyAxisAngle(UP, this.spin.angle).add(this.focus)
    c.position.x += 0.3 * k * Math.sin(t * 61.7)
    c.position.y += 0.3 * k * Math.sin(t * 47.3 + 1.3)
    const roll = s.roll + 0.06 * k * Math.sin(t * 53.1 + 2.1)
    c.up.set(Math.sin(roll), Math.cos(roll), 0)
    c.lookAt(this.focus)
    c.aspect = aspect
    const half = Math.tan(THREE.MathUtils.degToRad(s.fov * (1 - 0.14 * this.zoom)) / 2) * Math.max(1, ASPECT / aspect)
    c.fov = THREE.MathUtils.radToDeg(Math.atan(half) * 2)
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
  }
}
const UP = new THREE.Vector3(0, 1, 0)
