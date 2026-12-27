// What a surface is made of, shared by the bake (Node) and the page: the material numbers every
// vertex carries, and how a colour darkens in a crease.

import type { Color } from 'three'

export type V3 = readonly [number, number, number]

/** Roughness, metalness, how strongly the coloured rim light catches it, and its own glow. */
export type Mat = readonly [number, number, number, number]
export const VINYL: Mat = [0.3, 0, 1, 0]
export const LACQUER: Mat = [0.16, 0, 1, 0]
export const SKIN: Mat = [0.4, 0, 0.8, 0]
export const SOFT: Mat = [0.62, 0, 0.9, 0]
export const MATTE: Mat = [0.85, 0, 0.6, 0]
export const GOLD: Mat = [0.16, 1, 0.5, 0]
export const CHROME: Mat = [0.12, 1, 0.5, 0]
export const GLOW: Mat = [0.4, 0, 0.3, 1]

/** The six sweets: confetti, gumballs, flags. */
export const CANDY = ['#ff3b6b', '#ffcf1f', '#25c8ff', '#35e07a', '#a04dff', '#ff8a1f'] as const
/** The dark outline of the site, a little warmer in 3D. */
export const INK = '#2a0f52'

/** Occlusion darkens towards a deeper, more saturated version of the colour, never to grey. */
export function shade(c: Color, light: number): void {
  const k = 1 - light
  const l = Math.max(c.r, c.g, c.b, 0.001)
  c.r *= 1 - k * (1 - 0.5 * (c.r / l))
  c.g *= 1 - k * (1 - 0.33 * (c.g / l))
  c.b *= 1 - k * (1 - 0.5 * (c.b / l))
}

/** 0 below `a`, 1 above `b`, smooth between. */
export const step = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
