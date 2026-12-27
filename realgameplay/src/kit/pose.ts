// A pose is numbers, the same for every body: hands are in arm lengths from the shoulder and feet
// in strides from where they stand, so one run fits Milo and the Duke. Poses mix, so actions blend.

import type { V3 } from './surface.ts'

export type HandShape = 'fist' | 'open' | 'point' | 'thumb' | 'relax'

export interface HandPose {
  /** From the shoulder, in arm lengths: x outwards, y up, z ahead. Past 1 the arm stretches. */
  p: V3
  shape: HandShape
  /** Where the fingers point and the palm faces (x outwards); `own` is how much that counts over the arm's line. */
  dir: V3
  palm: V3
  own: number
  /** Which way the elbow goes. */
  bend: V3
}
export interface FootPose {
  /** From its standing place, in strides. */
  p: V3
  pitch: number
  yaw: number
}
export interface Pose {
  /** The whole body: height off the ground, turn, tip (back is negative), roll. */
  lift: number; yaw: number; tilt: number; roll: number
  /** The trunk over the feet. */
  hip: number; hipX: number; lean: number; twist: number; sway: number
  /** Taller and thinner above 1, shorter and fatter below. */
  squash: number
  headYaw: number; headPitch: number; headRoll: number; headSquash: number; neck: number
  /** Hair, ears: extra to what the springs add. */
  flop: number; flap: number
  l: HandPose; r: HandPose; fl: FootPose; fr: FootPose
}

export type HandHint = Partial<HandPose>
export type FootHint = Partial<FootPose>
export type PoseHint = Partial<Omit<Pose, 'l' | 'r' | 'fl' | 'fr'>> & { l?: HandHint; r?: HandHint; fl?: FootHint; fr?: FootHint }

const HAND: HandPose = { p: [0.42, -0.62, 0.16], shape: 'relax', dir: [0, -1, 0], palm: [0, 0, 1], own: 0, bend: [0.35, -0.35, -0.3] }
const FOOT: FootPose = { p: [0, 0, 0], pitch: 0, yaw: 0.18 }
const REST = {
  lift: 0, yaw: 0, tilt: 0, roll: 0, hip: 0, hipX: 0, lean: 0, twist: 0, sway: 0, squash: 1,
  headYaw: 0, headPitch: 0, headRoll: 0, headSquash: 1, neck: 0, flop: 0, flap: 0,
}
const hand = (h: HandHint = {}): HandPose => ({ ...HAND, ...h, own: h.own ?? (h.dir ? 1 : 0) })

/** Standing at ease, with whatever is different. */
export const stand = (h: PoseHint = {}): Pose => ({ ...REST, ...h, l: hand(h.l), r: hand(h.r), fl: { ...FOOT, ...h.fl }, fr: { ...FOOT, ...h.fr } })

const mix = (a: number, b: number, t: number): number => a + (b - a) * t
const mix3 = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
const mixHand = (a: HandPose, b: HandPose, t: number): HandPose => ({
  p: mix3(a.p, b.p, t), shape: t < 0.5 ? a.shape : b.shape, dir: mix3(a.own ? a.dir : b.dir, b.own ? b.dir : a.dir, t), palm: mix3(a.palm, b.palm, t), own: mix(a.own, b.own, t), bend: mix3(a.bend, b.bend, t),
})
const mixFoot = (a: FootPose, b: FootPose, t: number): FootPose => ({ p: mix3(a.p, b.p, t), pitch: mix(a.pitch, b.pitch, t), yaw: mix(a.yaw, b.yaw, t) })

/** From `a` (0) to `b` (1), every joint. */
export function mixPose(a: Pose, b: Pose, t: number): Pose {
  if (t <= 0) return a
  if (t >= 1) return b
  const o = { ...a }
  for (const k of Object.keys(REST) as (keyof typeof REST)[]) o[k] = mix(a[k], b[k], t)
  o.l = mixHand(a.l, b.l, t)
  o.r = mixHand(a.r, b.r, t)
  o.fl = mixFoot(a.fl, b.fl, t)
  o.fr = mixFoot(a.fr, b.fr, t)
  return o
}
