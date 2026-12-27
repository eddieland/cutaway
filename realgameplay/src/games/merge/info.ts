import { hand, label, milo, O, outline, svg } from '../art.ts'
import type { GameInfo } from '../../shell/types.ts'

const LEVEL: Record<number, string> = { 1: '#3aa0ff', 2: '#36d96b', 4: '#a05cff', 8: '#ff8a2a' }
const units: [number, number, number][] = [
  [0, 0, 1],
  [1, 0, 1],
  [2, 0, 2],
  [0, 1, 4],
  [1, 2, 8],
  [2, 2, 1],
]
const tiles = [0, 1, 2]
  .flatMap((r) => [0, 1, 2].map((c) => `<rect x="${46 + c * 38}" y="${52 + r * 38}" width="32" height="32" rx="5" fill="#ffffff" fill-opacity="0.35" ${outline(2)}/>`))
  .join('')
const army = units
  .map(([c, r, n]) => `<circle cx="${62 + c * 38}" cy="${68 + r * 38}" r="12" fill="${LEVEL[n]}" ${O}/>${label(62 + c * 38, 69 + r * 38, String(n), 13)}`)
  .join('')

export const info: GameInfo = {
  slug: 'merge',
  title: 'Merge Army',
  pitch: 'Milo is fired, so he starts his own firm. Put two of the same temp together to make a better one, then send them out to do the job.',
  caption: 'FIRED! 99% NEVER MERGE',
  howTo: [
    'Hire temps into the grid.',
    'Drag one onto another of the same level to merge them into the next.',
    'Press Go. Whatever is on the grid marches.',
  ],
  colors: { sky: '#6ad1a0', ground: '#3d9e74', accent: '#a05cff' },
  art: svg(
    '#6ad1a0',
    `<rect y="172" width="160" height="28" fill="#3d9e74"/>` + tiles + army + milo(38, 146, 0.72) +
      // What he left with.
      `<path d="M102 174 Q92 166 94 156 Q102 158 104 168 Q104 154 113 150 Q117 160 108 174 Z" fill="#36d96b" ${O}/><path d="M82 172 H130 L126 196 H86 Z" fill="#ffb86a" ${O}/><path d="M82 172 L74 164 M130 172 L138 164 M99 182 H113" ${O}/>` + hand(100, 70, 0.9, -25),
  ),
}
