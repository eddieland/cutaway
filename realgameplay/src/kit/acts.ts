// What a body can do. Each action is a pure function of its own clock, so any moment of it can be
// drawn, tested and blended. Big and early: a wind-up before, an overshoot after, never a statue.

import type { Feeling } from './face.ts'
import { stand, type FootHint, type HandHint, type Pose, type PoseHint } from './pose.ts'
import { step } from './surface.ts'

const { sin, cos, abs, max, min, PI, exp } = Math

export interface Act {
  at: (t: number) => Pose
  /** Seconds. A one-shot goes back to what was playing, unless it `stays`. */
  length?: number
  stays?: boolean
  /** The face that goes with it, if the game asks for no other. */
  feel?: Feeling
}

/** A decaying wobble, for the end of anything quick. */
const ring = (t: number, rate = 16, decay = 6): number => sin(t * rate) * exp(-t * decay)
const foot = (f: number, k = 1): FootHint => ({ p: [0, max(0, sin(f)) * 0.9 * k, -cos(f) * k], pitch: (cos(f) > 0 ? cos(f) : cos(f) * 0.35) * k })
const pair = (h: HandHint): { l: HandHint; r: HandHint } => ({ l: h, r: h })

const gait = (t: number, pace: number, k: number): PoseHint => {
  const f = t * pace
  return { hip: (0.05 + 0.07 * abs(cos(f))) * k, squash: 1 + 0.06 * k * cos(f * 2), sway: 0.06 * sin(f) * k, twist: 0.16 * sin(f) * k, headRoll: -0.05 * sin(f), headYaw: -0.12 * sin(f) * k, flop: 0.08 * sin(f * 2 + 0.6) * k, fl: foot(f, k), fr: foot(f + PI, k) }
}

export const ACTS = {
  idle: {
    at: (t) => {
      const b = sin(t * 2.4)
      return stand({ squash: 1 + 0.022 * b, hipX: 0.025 * sin(t * 1.2), sway: 0.03 * sin(t * 1.2), headRoll: 0.05 * sin(t * 1.2 + 0.6), neck: 0.008 * b, flap: 0.05 * b, l: { p: [0.42, -0.62 + 0.03 * b, 0.16] }, r: { p: [0.42, -0.62 + 0.03 * sin(t * 2.4 + 0.5), 0.16] } })
    },
  },
  walk: {
    at: (t) => {
      const s = sin(t * 6.5)
      return stand({ ...gait(t, 6.5, 0.6), lean: 0.05, l: { p: [0.5, -0.6, 0.5 * s] }, r: { p: [0.5, -0.6, -0.5 * s] } })
    },
  },
  run: {
    at: (t) => {
      const s = sin(t * 11)
      return stand({ ...gait(t, 11, 1), lean: 0.16, headPitch: -0.1, l: { p: [0.55, -0.2, 0.2 + 0.7 * s], shape: 'fist', bend: [0.5, -0.5, -0.4] }, r: { p: [0.55, -0.2, 0.2 - 0.7 * s], shape: 'fist', bend: [0.5, -0.5, -0.4] } })
    },
  },
  /** Running for dear life: arms anywhere, knees up. */
  flee: {
    feel: 'scream',
    at: (t) => stand({
      ...gait(t, 14, 1.1), lean: -0.04, headPitch: -0.12, headSquash: 1.06, headYaw: 0.18 * sin(t * 9), neck: 0.04, flop: -0.16,
      l: { p: [0.95, 0.75 + 0.35 * sin(t * 26), 0.35], shape: 'open', dir: [0.4, 1, 0.1], bend: [0.5, -0.5, 0] },
      r: { p: [0.95, 0.75 + 0.35 * sin(t * 23 + 2), 0.35], shape: 'open', dir: [0.4, 1, 0.1], bend: [0.5, -0.5, 0] },
    }),
  },
  jump: {
    length: 0.85,
    at: (t) => {
      const crouch = step(0, 0.12, t) * (1 - step(0.12, 0.2, t)), u = max(0, min(1, (t - 0.16) / 0.46)), up = 4 * u * (1 - u), land = t > 0.62 ? t - 0.62 : 0
      const squat = crouch * 0.28 + (land ? 0.26 * exp(-land * 9) * cos(land * 22) : 0)
      const arms = step(0.1, 0.25, t) * (1 - step(0.5, 0.7, t))
      return stand({ lift: up * 0.85, squash: 1 - squat + 0.16 * up, lean: 0.12 * crouch, headPitch: -0.2 * arms, neck: 0.04 * up, flop: -0.2 * up, flap: 0.9 * arms, ...pair({ p: [0.42 + 0.5 * arms, -0.62 + 1.75 * arms, 0.16], shape: arms > 0.5 ? 'open' : 'fist' }), fl: { p: [0.1, 0.2 * up, 0.5 * up], pitch: 0.5 * up }, fr: { p: [0.1, 0.5 * up, -0.6 * up], pitch: 0.9 * up } })
    },
  },
  cheer: {
    feel: 'joy',
    at: (t) => {
      const h = abs(sin(t * 6.4)), s = sin(t * 6.4), leg: FootHint = { p: [0.2, 0.1 * h, 0], pitch: 0.4 * h }
      return stand({ lift: 0.3 * h, squash: 0.9 + 0.2 * h, sway: 0.08 * s, headRoll: 0.12 * s, headPitch: -0.14, flop: 0.2 * h - 0.1, ...pair({ p: [0.98, 0.95 + 0.25 * h, 0.2], shape: 'fist', dir: [0.2, 1, 0], palm: [-1, 0, 0.2] }), fl: leg, fr: leg })
    },
  },
  laugh: {
    feel: 'evil',
    at: (t) => {
      const h = abs(sin(t * 11))
      return stand({ hip: 0.03 * h, squash: 1 + 0.045 * sin(t * 22), lean: -0.08, headPitch: -0.05 - 0.1 * h, headRoll: 0.07 * sin(t * 3), headSquash: 1 + 0.04 * sin(t * 22 + 1), flop: 0.08 * h, flap: 0.3 * h, ...pair({ p: [0.7, -0.3, 0.6], shape: 'fist', bend: [0.9, -0.3, -0.2] }) })
    },
  },
  /** Reaching for you with both hands. For the big ones. */
  loom: {
    feel: 'rage',
    at: (t) => stand({ ...gait(t, 5, 0.5), lean: 0.22, headPitch: 0.1 + 0.05 * sin(t * 9), ...pair({ p: [0.65, 0.85 + 0.1 * sin(t * 5), 0.75], shape: 'open', dir: [0.2, 1, 0.5], palm: [0, -0.4, 1] }) }),
  },
  hit: {
    length: 0.55, feel: 'scream',
    at: (t) => {
      const k = step(0, 0.05, t) * (1 - step(0.2, 0.55, t)), w = ring(t, 34, 5)
      return stand({ lift: 0.1 * k, lean: -0.42 * k, hipX: 0.05 * w, squash: 1 - 0.16 * k + 0.12 * w, headPitch: 0.25 * k, headRoll: 0.25 * w, headSquash: 1 - 0.14 * k + 0.1 * w, flop: 0.4 * k, flap: 0.8 * k, ...pair({ p: [0.42 + 0.6 * k, -0.62 + 1.1 * k, 0.16 + 0.5 * k], shape: 'open' }), fl: { p: [0.2 * k, 0.4 * k, 0.5 * k], pitch: -0.5 * k } })
    },
  },
  /** Off the feet, onto the back, a bounce, and stars. */
  fall: {
    length: 1.1, stays: true, feel: 'dizzy',
    at: (t) => {
      const u = min(1, t / 0.5), up = 4 * u * (1 - u), d = max(0, t - 0.5), bounce = d > 0 ? abs(sin(d * 9)) * exp(-d * 6) : 0, down = step(0, 0.5, t), tw = d > 0.7 ? max(0, sin(t * 9)) * 0.1 : 0
      return stand({ lift: 0.75 * up + 0.22 * down + 0.2 * bounce, tilt: -1.42 * down, roll: 0.12 * down, squash: 1 - (d > 0 ? 0.2 * exp(-d * 7) * cos(d * 26) : 0), headPitch: 0.3 * down, headRoll: -0.2 * down + 0.1 * sin(t * 3) * down, neck: -0.02 * down, flop: 0.5 * bounce, flap: 1.2 * down, l: { p: [0.42 + 0.6 * down, -0.62 + 1.1 * down + tw, 0.16 - 0.1 * down], shape: 'open' }, r: { p: [0.42 + 0.65 * down, -0.62 + 0.5 * down, 0.16 - 0.1 * down], shape: 'open' }, fl: { p: [0.5 * down, 0.9 * up, 0.5 * up], pitch: -0.7 * down, yaw: 0.18 + 0.5 * down }, fr: { p: [0.5 * down, 0.5 * up, 0.3 * up], pitch: -0.7 * down, yaw: 0.18 + 0.5 * down } })
    },
  },
  /** On the belly, one arm stretching further and further for the thing just out of reach. */
  crawl: {
    feel: 'heartbreak',
    at: (t) => {
      const p = (t * 0.55) % 1, pull = step(0, 0.6, p) * (1 - step(0.75, 0.95, p)), shake = 0.02 * sin(t * 40) * pull
      return stand({ lift: 0.36, tilt: 1.38, squash: 0.94 + 0.1 * pull, headPitch: -1.12 - 0.08 * pull, headRoll: 0.1 * sin(t * 2), neck: 0.04, l: { p: [0.45 + shake, 1.35 + 0.95 * pull, 0.1 + shake], shape: 'open', dir: [0, 1, -0.15 + 0.3 * sin(t * 12) * pull], palm: [0, 0, 1], bend: [0.3, 0, 0.1] }, r: { p: [0.9, 0.55 - 0.3 * pull, 0.25], shape: 'open', dir: [0.3, 1, 0], palm: [0, 0, 1] }, fl: { p: [0.2, 0.2 + 0.4 * pull, -0.3], pitch: 1.2 }, fr: { p: [0.3, 0.6 - 0.4 * pull, -0.3], pitch: 1.2 } })
    },
  },
  cry: {
    feel: 'heartbreak',
    at: (t) => {
      const sob = max(0, sin(t * 7)) ** 2, leg: FootHint = { p: [-0.1, 0, 0.1], yaw: -0.25 }
      return stand({ hip: -0.03, squash: 0.95 - 0.05 * sob, lean: 0.14, headPitch: 0.1 - 0.12 * sob, headRoll: 0.08 * sin(t * 1.7), neck: 0.03 * sob, flop: 0.12, flap: -0.2, ...pair({ p: [0.12, -0.32 + 0.06 * sob, 0.86], shape: 'fist', dir: [-0.6, 0.6, 0.3] }), fl: leg, fr: leg })
    },
  },
  point: {
    at: (t) => {
      const j = 0.06 * sin(t * 12)
      return stand({ hip: 0.02 * abs(sin(t * 6)), lean: 0.14, twist: 0.35, headPitch: -0.05, l: { p: [0.5, -0.35, -0.3], shape: 'fist' }, r: { p: [0.3, 0.05 + j * 0.4, 1.35 + j], shape: 'point', dir: [0, 0.12, 1], palm: [0, -1, 0.1], bend: [0.5, -0.4, 0] }, fr: { p: [0, 0, 0.55] }, fl: { p: [0, 0, -0.4], pitch: 0.15 } })
    },
  },
  thumbs: {
    feel: 'smug',
    at: (t) => {
      const k = 1 + 0.4 * ring(t, 18, 5)
      return stand({ squash: 1 + 0.02 * sin(t * 2.4), headRoll: -0.12, headYaw: 0.12, hipX: 0.04, sway: -0.06, r: { p: [0.45, 0.1 * k, 0.92 * k], shape: 'thumb', dir: [0, 1, 0.35], palm: [-1, 0, 0.2] }, l: { p: [0.62, -0.52, -0.1], shape: 'fist', bend: [0.9, 0, -0.3] } })
    },
  },
  /** Braced behind a gun; the hands go to its grips (`Actor.arm`), and each shot kicks. */
  shoot: {
    feel: 'grit',
    at: (t) => stand({ lean: -0.1, squash: 0.97, hip: -0.02 + 0.012 * sin(t * 38), fl: { p: [0.3, 0, 0.75], pitch: -0.05 }, fr: { p: [0.3, 0, -0.7], pitch: 0.12 }, l: { p: [0.1, -0.35, 1], shape: 'fist' }, r: { p: [0, -0.4, 0.7], shape: 'fist' } }),
  },
} satisfies Record<string, Act>
export type ActName = keyof typeof ACTS

/** Small ones in one piece have no legs to run on: they hop, and the ears do the rest. */
const hop = (t: number, rate: number, k: number, more: PoseHint = {}): Pose => {
  const h = abs(sin(t * rate))
  return stand({ lift: 0.34 * h * k, squash: 0.86 + 0.24 * h, tilt: 0.12 * cos(t * rate * 2) * k, flap: 0.9 * h * k - 0.2, ...more })
}
const PET: Partial<Record<ActName, Act>> = {
  walk: { at: (t) => hop(t, 7, 0.45, { roll: 0.08 * sin(t * 7) }) },
  run: { at: (t) => hop(t, 9.5, 1, { roll: 0.06 * sin(t * 9.5) }) },
  flee: { feel: 'scream', at: (t) => hop(t, 13, 1, { roll: 0.16 * sin(t * 13), flap: 1 + 0.5 * sin(t * 40) }) },
  cheer: { feel: 'joy', at: (t) => hop(t, 7, 1.5, { roll: 0.22 * sin(t * 7), yaw: 0.25 * sin(t * 3.5), flap: 0.7 + 0.5 * sin(t * 28) }) },
  cry: { feel: 'heartbreak', at: (t) => stand({ squash: 0.92 - 0.05 * max(0, sin(t * 7)) ** 2, tilt: 0.12, roll: 0.05 * sin(t * 15), flap: -0.15 }) },
  crawl: { feel: 'heartbreak', at: (t) => stand({ tilt: 0.42, squash: 0.82 + 0.05 * sin(t * 6), flap: -0.15 }) },
  fall: { length: 1, stays: true, feel: 'dizzy', at: (t) => { const u = min(1, t / 0.45), d = max(0, t - 0.45); return stand({ lift: 2.8 * u * (1 - u) + 0.28 * u, tilt: -1.5 * step(0, 0.45, t), squash: 1 - (d ? 0.22 * exp(-d * 7) * cos(d * 26) : 0), flap: 1.1 * u }) } },
}
export const actOf = (name: ActName, pet = false): Act => (pet && PET[name]) || ACTS[name]
