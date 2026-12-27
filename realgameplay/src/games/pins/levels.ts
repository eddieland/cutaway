// The levels, in the order they are played: each new idea alone, then mixed. A cave is rooms cut out of
// rock, in metres: x from -3.72 to 3.72, y up from the floor of the tower. Milo's own room is always at
// the bottom. Change one, and `pnpm exec tsx --test src/games/pins/levels.test.ts` says if it can still be
// solved, and how often somebody who pulls whatever is next would get away with it.

import type { Pt } from './field.ts'
import { FOOD, LAVA, type Level, WATER } from './sim.ts'

const box = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
/** A room from `y1` up to `y2` that narrows to a neck, and the neck, down to `y0`. */
const hopper = (x: number, y0: number, y1: number, y2: number, wide: number, neck = 0.7): Pt[] => [[x - neck, y0], [x + neck, y0], [x + neck, y1], [x + wide, y1 + (wide - neck) * 0.5], [x + wide, y2], [x - wide, y2], [x - wide, y1 + (wide - neck) * 0.5], [x - neck, y1]]
/** Milo's room. The floor runs down to him from both sides. */
const den = (x: number, top = 3.35): Pt[] => [[-2.6, top], [-2.6, 1.15], [x - 0.35, 0.62], [x + 0.35, 0.62], [2.6, 1.15], [2.6, top]]
/** A pin across, with its ring on the left (or right) of the tower and its point at `tip`. */
const left = (id: string, y: number, tip: number, tipY = y) => ({ id, ring: [-3.14, y] as Pt, tip: [tip, tipY] as Pt })
const right = (id: string, y: number, tip: number, tipY = y) => ({ id, ring: [3.14, y] as Pt, tip: [tip, tipY] as Pt })

/** The same level in a mirror. */
export function flip(l: Level): Level {
  const m = ([x, y]: Pt): Pt => [-x, y], all = (p: readonly Pt[]): Pt[] => p.map(m)
  return {
    ...l, rooms: l.rooms.map(all), rocks: l.rocks?.map(all), pins: l.pins.map((p) => ({ ...p, ring: m(p.ring), tip: m(p.tip) })),
    fills: l.fills.map((f) => ({ ...f, into: all(f.into) })), nappers: l.nappers?.map(m), milo: m(l.milo),
  }
}

/** What plays before anybody has touched the first level: the ad. */
export const AD: Level = {
  idea: 'the ad: dinner, lava, and the wrong pin',
  rooms: [hopper(-1.45, 3, 5.5, 8.9, 1.15), hopper(1.45, 3, 5.5, 8.9, 1.15), den(0)],
  pins: [left('lava', 5.35, -0.5), right('dinner', 5.35, 0.5)],
  fills: [{ kind: LAVA, into: box(-2.6, 5.4, -0.3, 8.6), n: 80 }, { kind: FOOD, into: box(0.3, 5.4, 2.6, 8.8), n: 20 }],
  milo: [0, 0.62],
  solve: [['dinner']],
  par: 20,
  wrong: ['lava'],
}

export const LEVELS: readonly Level[] = [
  {
    idea: 'dinner falls',
    rooms: [hopper(0, 5.6, 7.1, 9.5, 2.0, 0.8), [[-2.4, 6.2], [2.3, 6.2], [2.3, 5.4], [-0.5, 4.5], [-0.5, 3], [-2.0, 3], [-2.0, 4.4], [-2.4, 4.8]], den(0)],
    pins: [right('top', 6.75, -1.05), left('low', 4.1, -0.25)],
    fills: [{ kind: FOOD, into: box(-2, 6.8, 2, 9.4), n: 20 }],
    milo: [0, 0.62],
    solve: [['top'], ['low']],
    also: [['low', 'top']],
    par: 20,
    wrong: [],
  },
  {
    idea: 'lava burns',
    rooms: [hopper(-1.45, 3, 5.0, 7.7, 1.15), hopper(1.45, 3, 6.3, 9.2, 1.15), den(0)],
    pins: [left('dinner', 4.8, -0.5), right('lava', 6.1, 0.5)],
    fills: [{ kind: FOOD, into: box(-2.6, 4.9, -0.3, 7.7), n: 15 }, { kind: LAVA, into: box(0.3, 6.2, 2.6, 9.1), n: 105 }],
    milo: [0, 0.62],
    solve: [['dinner']],
    par: 15,
    wrong: ['lava'],
  },
  {
    idea: 'lava over dinner',
    rooms: [hopper(0, 5.8, 7.2, 9.5, 1.9, 0.75), hopper(0, 3, 4.6, 6.3, 1.7, 0.75), den(0)],
    pins: [left('dinner', 4.35, 1.0), right('lava', 6.75, -1.0)],
    fills: [{ kind: FOOD, into: box(-1.7, 4.4, 1.7, 6.2), n: 15 }, { kind: LAVA, into: box(-1.9, 6.85, 1.9, 9.4), n: 130 }],
    milo: [0, 0.62],
    solve: [['dinner']],
    par: 15,
    wrong: ['lava'],
  },
  {
    idea: 'one pin to leave alone',
    rooms: [
      hopper(-1.3, 5.6, 7.3, 9.6, 1.3, 0.75), hopper(1.5, 5.6, 7.3, 9.6, 1.1, 0.7),
      [[-2.5, 6.1], [2.4, 6.1], [2.4, 5.5], [0.75, 4.6], [0.75, 3], [-0.75, 3], [-0.75, 4.6], [-2.5, 5.4]], den(0),
    ],
    pins: [left('top', 6.95, -0.3), right('lava', 6.95, 0.55), right('low', 4.2, -1.0)],
    fills: [{ kind: FOOD, into: box(-2.6, 7, 0, 9.5), n: 16 }, { kind: LAVA, into: box(0.4, 7, 2.6, 9.5), n: 82 }],
    milo: [0, 0.62],
    solve: [['top'], ['low']],
    also: [['low', 'top']],
    par: 16,
    wrong: ['lava'],
  },
  {
    idea: 'water on lava makes stone',
    rooms: [
      // Dinner, a slope, a basin of lava, and the way down on the other side of it.
      hopper(-1.7, 6.0, 7.5, 9.7, 0.95, 0.75), hopper(1.15, 6.0, 7.3, 9.5, 1.4, 0.65),
      [[-2.6, 6.9], [2.6, 6.9], [2.6, 3], [1.4, 3], [1.4, 4.4], [1.2, 4.55], [1.0, 3.8], [0, 3.8], [-0.1, 5.1], [-2.6, 6.2]], den(0.4, 3.1),
    ],
    pins: [left('dinner', 7.25, -0.75), right('water', 7.05, 0.25)],
    fills: [{ kind: FOOD, into: box(-2.65, 7.3, -0.75, 9.7), n: 11 }, { kind: WATER, into: box(-0.2, 7.1, 2.5, 9.4), n: 34 }, { kind: LAVA, into: box(-0.1, 3.8, 1.3, 4.8), n: 14 }],
    milo: [0.4, 0.62],
    need: 0.5,
    solve: [['water'], ['dinner']],
    par: 10,
    wrong: ['dinner'],
  },
  flip({
    idea: 'a bridge of stone',
    rooms: [
      hopper(-1.7, 6.0, 7.5, 9.7, 0.95, 0.75), hopper(0.5, 7.8, 8.6, 9.7, 0.95, 0.5), hopper(0.5, 5.6, 6.7, 8.1, 0.95, 0.5),
      [[-2.6, 6.6], [2.6, 6.2], [2.6, 3], [1.5, 3], [1.5, 4.5], [1.3, 4.65], [1.1, 3.7], [0, 3.7], [-0.1, 5.1], [-2.6, 6.2]], den(0.4, 3.1),
    ],
    pins: [left('dinner', 7.25, -0.75), right('lava', 6.45, -0.2), right('water', 8.35, -0.2)],
    fills: [{ kind: FOOD, into: box(-2.65, 7.3, -0.75, 9.7), n: 11 }, { kind: LAVA, into: box(-0.45, 6.5, 1.45, 8), n: 17 }, { kind: WATER, into: box(-0.45, 8.4, 1.45, 9.7), n: 22 }],
    milo: [0.4, 0.62],
    need: 0.5,
    solve: [['lava'], ['water'], ['dinner']],
    also: [['water', 'lava', 'dinner']],
    par: 10,
    wrong: ['dinner'],
  }),
  {
    idea: 'a thief',
    rooms: [hopper(-0.6, 5.4, 7.0, 9.4, 1.7, 0.75), [[-1.6, 6.0], [2.6, 5.6], [2.6, 4.0], [1.45, 4.0], [1.45, 4.35], [0.35, 4.65], [0.35, 3], [-1.6, 3]], den(-0.4)],
    pins: [left('dinner', 6.6, 0.4), { id: 'bridge', ring: [-3.14, 5.45], tip: [0.75, 4.55] }],
    fills: [{ kind: FOOD, into: box(-2.3, 6.7, 1.1, 9.3), n: 18 }],
    nappers: [[2.02, 4.0]],
    milo: [-0.4, 0.62],
    need: 0.75,
    solve: [['bridge'], ['dinner']],
    par: 18,
    wrong: ['dinner'],
  },
  {
    idea: 'one pin, two things',
    rooms: [
      box(-2.6, 7.2, -0.35, 9.0), box(0.05, 7.2, 2.6, 9.7),
      [[-2.6, 7.6], [-0.35, 7.6], [-0.35, 5.95], [0.05, 5.95], [0.05, 7.6], [2.6, 7.6], [2.6, 6.2], [1.7, 5.4], [1.7, 3], [0.2, 3], [0.2, 4.95], [-0.6, 5.6], [-0.8, 3.55], [-2.6, 3.55]], den(0.4, 3.1),
    ],
    pins: [right('both', 7.2, -2.85), { id: 'slide', ring: [-3.14, 6.65], tip: [0.3, 5.1] }],
    fills: [{ kind: LAVA, into: box(-2.6, 7.3, -0.35, 9.0), n: 22 }, { kind: FOOD, into: box(0.05, 7.3, 2.6, 9.7), n: 15 }],
    milo: [0.4, 0.62],
    need: 0.5,
    solve: [['slide'], ['both']],
    par: 11,
    wrong: ['both'],
  },
  flip({
    idea: 'a pin that must wait',
    rooms: [
      hopper(-0.3, 5.8, 7.4, 9.6, 1.7, 0.75),
      [[-2.6, 6.75], [0.9, 6.3], [1.2, 5.7], [2.6, 5.7], [2.6, 3.7], [1.6, 3.7], [1.6, 4.95], [0.55, 5.15], [0.55, 3], [-1.0, 3], [-1.0, 5.6], [-2.6, 6.0]], den(-0.2),
    ],
    pins: [right('dinner', 7.15, -1.3), left('bridge', 5.98, 0.95, 5.0), { id: 'lava', ring: [1.65, 6.55], tip: [1.35, 4.9] }],
    fills: [{ kind: LAVA, into: box(-2.6, 5.2, 1.2, 6.4), n: 26 }, { kind: FOOD, into: box(-2, 7.3, 1.4, 9.6), n: 18 }],
    milo: [-0.2, 0.62],
    solve: [['lava'], ['bridge'], ['dinner']],
    also: [['lava', 'dinner', 'bridge']],
    par: 18,
    wrong: ['bridge'],
  }),
  {
    idea: 'lava on the thief',
    rooms: [
      hopper(-1.85, 5.8, 7.8, 9.7, 0.75, 0.65), hopper(0.9, 5.8, 7.7, 9.7, 1.5, 0.75),
      [[-2.6, 6.9], [2.6, 6.6], [2.6, 3.7], [1.45, 3.7], [1.45, 4.95], [1.15, 5.1], [1.15, 3], [-0.4, 3], [-0.4, 5.6], [-2.6, 6.25]], den(0.4, 3.1),
    ],
    pins: [left('lava', 7.55, -1), right('dinner', 7.45, -0.05), { id: 'thief', ring: [-3.14, 6.15], tip: [1.45, 5.0] }],
    fills: [{ kind: LAVA, into: box(-2.6, 7.6, -1.1, 9.6), n: 22 }, { kind: FOOD, into: box(-0.6, 7.5, 2.4, 9.7), n: 14 }],
    nappers: [[0.3, 5.42]],
    milo: [0.4, 0.62],
    solve: [['lava'], ['thief'], ['dinner']],
    par: 11,
    wrong: ['thief'],
  },
  {
    idea: 'lava for the thief, water for the lava',
    rooms: [
      hopper(-1.7, 6.2, 7.5, 9.7, 0.95, 0.75), hopper(0.5, 7.8, 8.6, 9.7, 0.95, 0.5), hopper(0.5, 5.9, 6.8, 8.1, 0.95, 0.5),
      [[-2.6, 6.8], [2.6, 6.4], [2.6, 3], [1.6, 3], [1.6, 4.7], [1.4, 4.85], [1.2, 3.7], [0, 3.7], [-0.1, 5.4], [-2.6, 6.4]], den(0.4, 3.1),
    ],
    pins: [left('dinner', 7.25, -0.75), right('lava', 6.6, -0.2), right('water', 8.35, -0.2)],
    fills: [{ kind: FOOD, into: box(-2.65, 7.3, -0.75, 9.7), n: 11 }, { kind: LAVA, into: box(-0.45, 6.6, 1.45, 8), n: 16 }, { kind: WATER, into: box(-0.45, 8.4, 1.45, 9.7), n: 24 }],
    nappers: [[0.55, 3.7]],
    milo: [0.4, 0.62],
    need: 0.5,
    solve: [['lava'], ['water'], ['dinner']],
    also: [['water', 'lava', 'dinner']],
    par: 11,
    wrong: ['dinner'],
  },
  flip({
    idea: 'one pin: the end of a thief, and a bridge',
    rooms: [
      hopper(-1.7, 6.0, 7.5, 9.7, 0.95, 0.75), box(-0.15, 6.9, 0.7, 9.3), box(1.05, 6.9, 1.9, 9.3),
      [[-2.6, 6.6], [-0.15, 6.4], [-0.15, 7.2], [0.7, 7.2], [0.85, 6.4], [1.05, 7.2], [1.9, 7.2], [1.9, 6.6], [2.6, 6], [2.6, 3], [1.7, 3], [1.7, 4.4], [1.5, 4.55], [1.3, 3.5], [0, 3.5], [-0.1, 5.1], [-2.6, 6.2]],
      box(0, 3, 1.3, 4), den(0.3, 3.1),
    ],
    pins: [left('dinner', 7.25, -0.75), right('both', 6.9, -0.4), left('floor', 3.75, 1.5)],
    fills: [{ kind: FOOD, into: box(-2.65, 7.3, -0.75, 9.7), n: 11 }, { kind: LAVA, into: box(-0.15, 7, 0.7, 9.2), n: 12 }, { kind: WATER, into: box(1.05, 7, 1.9, 9.2), n: 24 }],
    nappers: [[0.65, 3.9]],
    milo: [0.3, 0.62],
    need: 0.45,
    solve: [['both'], ['dinner']],
    also: [['both', 'floor', 'dinner']],
    par: 11,
    wrong: ['floor'],
  }),
  flip({
    idea: 'water carries the thief off',
    rooms: [
      hopper(-1.85, 5.8, 7.8, 9.7, 0.75, 0.65), hopper(0.9, 5.8, 7.7, 9.7, 1.5, 0.75),
      [[-2.6, 6.9], [2.6, 6.6], [2.6, 3.7], [1.45, 3.7], [1.45, 4.95], [1.15, 5.1], [1.15, 3], [-0.4, 3], [-0.4, 5.6], [-2.6, 6.25]], den(0.4),
    ],
    pins: [left('water', 7.55, -0.85), right('dinner', 7.45, -0.05), { id: 'thief', ring: [-3.14, 6.15], tip: [1.45, 5.0] }],
    fills: [{ kind: WATER, into: box(-2.65, 7.6, -0.85, 9.6), n: 30 }, { kind: LAVA, into: box(1.4, 3.7, 2.57, 4.7), n: 14 }, { kind: FOOD, into: box(-0.6, 7.5, 2.4, 9.7), n: 14 }],
    nappers: [[0.3, 5.42]],
    milo: [0.4, 0.62],
    solve: [['water'], ['thief'], ['dinner']],
    also: [['water', 'dinner', 'thief']],
    par: 14,
    wrong: ['thief'],
  }),
  {
    idea: 'lava over his head',
    rooms: [
      hopper(-1.75, 5.6, 7.6, 9.7, 0.85, 0.65), hopper(0.15, 5.6, 7.6, 9.6, 0.6, 0.5), hopper(1.85, 5.6, 7.6, 9.6, 0.7, 0.5),
      [[-2.5, 6.4], [2.5, 6.4], [2.5, 6.0], [0.85, 4.9], [0.85, 3], [-0.85, 3], [-0.85, 4.9], [-2.5, 6.0]], den(0),
    ],
    pins: [left('dinner', 7.35, -0.95), { id: 'water', ring: [-3.14, 6.1], tip: [0.65, 7.5] }, right('lava', 7.35, 1.2), left('low', 4.2, 1.1)],
    fills: [{ kind: FOOD, into: box(-2.57, 7.35, -0.9, 9.8), n: 9 }, { kind: WATER, into: box(-0.5, 7.5, 0.8, 9.6), n: 32 }, { kind: LAVA, into: box(1.15, 7.4, 2.55, 9.6), n: 30 }, { kind: LAVA, into: box(-0.85, 4.3, 0.85, 5.2), n: 10 }],
    milo: [0, 0.62],
    need: 0.5,
    solve: [['water'], ['low'], ['dinner']],
    also: [['dinner', 'water', 'low'], ['water', 'dinner', 'low'], ['water', 'lava', 'low', 'dinner']],
    par: 9,
    wrong: ['low'],
  },
  {
    idea: 'all of it, and most of it must wait',
    rooms: [
      hopper(-1.8, 5.8, 7.5, 9.8, 0.8, 0.62), hopper(0.15, 5.6, 7.6, 9.8, 0.75, 0.5),
      [[-2.6, 6.75], [0.9, 6.3], [1.2, 5.7], [2.6, 5.7], [2.6, 3.7], [1.6, 3.7], [1.6, 4.95], [0.55, 5.15], [0.55, 3], [-0.8, 3], [-0.8, 5.55], [-2.6, 6.0]], den(-0.1, 3.1),
    ],
    pins: [left('dinner', 7.3, -0.95), right('water', 7.4, -0.55), { id: 'lava', ring: [1.95, 6.75], tip: [1.35, 4.9] }, left('bridge', 5.98, 0.95, 5.0), right('low', 3.75, -1.05)],
    fills: [{ kind: FOOD, into: box(-2.6, 7.35, -1, 9.9), n: 9 }, { kind: WATER, into: box(-0.6, 7.45, 0.9, 9.8), n: 22 }, { kind: LAVA, into: box(-2.6, 5.2, 1.2, 6.4), n: 26 }, { kind: LAVA, into: box(-0.8, 3.85, 0.55, 4.8), n: 10 }],
    nappers: [[2.1, 3.7]],
    milo: [-0.1, 0.62],
    need: 0.5,
    solve: [['lava'], ['bridge'], ['water'], ['low'], ['dinner']],
    also: [['lava', 'water', 'dinner', 'bridge', 'low'], ['lava', 'water', 'bridge', 'dinner', 'low'], ['lava', 'water', 'bridge', 'low', 'dinner'], ['lava', 'bridge', 'water', 'dinner', 'low']],
    par: 9,
    wrong: ['bridge', 'low'],
  },
]

const mirrored = LEVELS.map(flip)
/** The level a player who has come this far is on: all of them, all of them in a mirror, and again. */
export const levelAt = (n: number): Level => [...LEVELS, ...mirrored][(n - 1) % (LEVELS.length * 2)]!
