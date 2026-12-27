// Who is who: everything about a character that is a number and not a shape. Their bodies are
// sculpted in bake/cast.ts, and arrive as a file.

import { Color } from 'three'

import type { FaceSpec } from './face.ts'
import { LACQUER, SKIN, VINYL, type Mat, type V3 } from './surface.ts'

export interface LimbSpec {
  /** Thickness and paint from the shoulder or hip (0) to the hand or foot (1). */
  r: (u: number) => number
  paint: (u: number, out: Color) => Mat
}
export interface ToySpec {
  kind: 'toy'
  name: string
  /** One line for whoever writes a scene. */
  about: string
  scale: number
  face: FaceSpec
  hairPivot: V3
  neck: V3
  hipY: number
  shoulder: V3
  hip: V3
  /** An arm's length, a stride, how far apart the feet stand, and the shadow under them. */
  reach: number
  stride: number
  stance: number
  shadow: number
  arm: LimbSpec
  leg: LimbSpec
  hand: { scale: number; top: string; bottom: string }
}
export interface PetSpec {
  kind: 'pet'
  name: string
  about: string
  scale: number
  face: FaceSpec
  /** From the middle of the head to the ground. */
  ground: number
  ear: V3
  shadow: number
}

const c = (hex: string): Color => new Color(hex)
const { sin, abs, sqrt, max, min } = Math
/** A radius that ends round. */
const round = (u: number, end = 0.12): number => {
  const e = min(u, 1 - u) / end
  return e >= 1 ? 1 : sqrt(max(0, 1 - (1 - e) * (1 - e)))
}

const sleeve = [c('#ffe41a'), c('#ffb400')] as const, cuff = c('#ff2f78'), jeans = [c('#4a34d6'), c('#2a1c8c')] as const
const robe = [c('#8a2cf0'), c('#4a14c4')] as const, wool = c('#fff0f4'), shin = c('#c0083f')

export const CAST = {
  milo: {
    kind: 'toy',
    name: 'Milo Plume',
    about: 'A courier with a breaking wave for hair. Wants everything, thinks about none of it.',
    scale: 1,
    face: {
      eye: { x: 0.18, y: 0.045, z: 0.315, r: [0.158, 0.19, 0.135] },
      iris: '#ffb02e', irisDeep: '#8a2f06', irisR: 0.098, pupilR: 0.56,
      lid: '#b95a35', lash: '#3a1430',
      brow: { color: '#1c2fc0', w: 0.15, h: 0.042, y: 0.245 },
      mouth: { y: -0.225, w: 0.225, h: 0.165, lip: '#7d2030', lipR: 0.0145, teeth: '#ffffff', teethH: 0.52, nTeeth: 6, jag: 0.1, tongue: '#ff5a7a' },
      jaw: 0.12,
      cheek: { x: 0.29, y: -0.12, z: 0.34, r: 0.12, k: 0.05 },
    },
    hairPivot: [0, 0.3, 0], neck: [0, 0.82, 0.02], hipY: 0.36, shoulder: [0.2, 0.36, 0], hip: [0.12, -0.12, 0],
    reach: 0.48, stride: 0.34, stance: 0.15, shadow: 0.8,
    arm: {
      r: (u) => (u > 0.86 ? 0.082 : 0.088 + 0.03 * sqrt(abs(sin((u / 0.86) * Math.PI * 3)))),
      paint: (u, out) => {
        if (u > 0.85) out.copy(cuff)
        else out.copy(sleeve[0]).lerp(sleeve[1], u)
        return u > 0.85 ? VINYL : LACQUER
      },
    },
    leg: { r: (u) => 0.105 - 0.012 * u + (u > 0.8 && u < 0.97 ? 0.018 : 0), paint: (u, out) => (out.copy(jeans[0]).lerp(jeans[1], u), VINYL) },
    hand: { scale: 1, bottom: '#e8935c', top: '#bf6238' },
  },
  grumbo: {
    kind: 'toy',
    name: 'Duke Grumbo',
    about: 'Up past his bedtime in a quilted robe, sleep mask between his horns. Takes what others love.',
    scale: 2.15,
    face: {
      eye: { x: 0.155, y: 0.175, z: 0.225, r: [0.125, 0.125, 0.11] },
      iris: '#f4ff3d', irisDeep: '#4e8f00', irisR: 0.07, pupilR: 0.42,
      lid: '#a30f45', lash: '#2c0424', lidMax: 1.2,
      brow: { color: '#2a0a4a', w: 0.165, h: 0.046, y: 0.132, deep: 1 },
      mouth: { y: -0.215, w: 0.38, h: 0.19, lip: '#5e0730', lipR: 0.024, teeth: '#fff2c4', teethH: 0.46, nTeeth: 8, jag: 0.2, tongue: '#ff6aa0' },
      jaw: 0.1,
      cheek: { x: 0.36, y: -0.06, z: 0.3, r: 0.15, k: 0.06 },
    },
    hairPivot: [0, 0.3, 0], neck: [0, 1.06, 0.14], hipY: 0.36, shoulder: [0.4, 0.6, -0.02], hip: [0.2, -0.12, 0],
    reach: 0.66, stride: 0.26, stance: 0.26, shadow: 1.15,
    arm: {
      r: (u) => (u > 0.8 ? 0.17 * round(min(1, (u - 0.8) / 0.19)) + 0.02 : 0.165 + 0.012 * sin(u * 30)),
      paint: (u, out) => {
        if (u > 0.79) {
          out.copy(wool)
          return VINYL
        }
        out.copy(robe[0]).lerp(robe[1], u)
        return LACQUER
      },
    },
    leg: { r: () => 0.15, paint: (_u, out) => (out.copy(shin), SKIN) },
    hand: { scale: 1.45, bottom: '#ff4a52', top: '#c90f44' },
  },
  dumpling: {
    kind: 'pet',
    name: 'Dumpling',
    about: 'Milo’s pup. Pleated on top, warm in the middle. The one who gets stolen.',
    scale: 0.7,
    face: {
      eye: { x: 0.195, y: 0.045, z: 0.27, r: [0.145, 0.165, 0.135] },
      iris: '#9a4f1e', irisDeep: '#2c0c12', irisR: 0.1, pupilR: 0.62,
      lid: '#ffcf9a', lash: '#5a2430',
      brow: { color: '#ff9a45', w: 0.075, h: 0.034, y: 0.2 },
      mouth: { y: -0.21, w: 0.13, h: 0.1, lip: '#7a2a3a', lipR: 0.014, teeth: '#ffffff', teethH: 0.3, nTeeth: 2, jag: 0, tongue: '#ff6f91' },
      jaw: 0.05,
      cheek: { x: 0.33, y: -0.12, z: 0.3, r: 0.1, k: 0.03 },
    },
    ground: 0.85, ear: [0.46, 0.2, -0.02], shadow: 0.5,
  },
} satisfies Record<string, ToySpec | PetSpec>
export type CastName = keyof typeof CAST

/** The Duke's gumdrop henchmen: a face for the crowd, painted on once by the bake. */
export const NAPPER_FACE: FaceSpec = {
  eye: { x: 0.125, y: 0.555, z: 0.24, r: [0.115, 0.13, 0.1] },
  iris: '#ffe04a', irisDeep: '#a34a00', irisR: 0.058, pupilR: 0.62,
  lid: '#d91a5c', lash: '#4a0638',
  brow: { color: '#3b0a5c', w: 0.125, h: 0.04, y: 0.13, deep: 1 },
  mouth: { y: 0.3, w: 0.235, h: 0.15, lip: '#6d0838', lipR: 0.02, teeth: '#ffffff', teethH: 0.5, nTeeth: 4, jag: 0.25, tongue: '#ff7aa8' },
  jaw: 0,
  cheek: { x: 0.3, y: 0.38, z: 0.25, r: 0.12, k: 0 },
}
