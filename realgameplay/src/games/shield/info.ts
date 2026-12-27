import { hand, INK, milo, O, svg } from '../art.ts'
import type { GameInfo } from '../../shell/types.ts'

const drops = [
  [24, 52],
  [48, 64],
  [70, 50],
  [96, 62],
  [120, 52],
  [140, 68],
  [36, 84],
  [108, 86],
  [60, 92],
  [132, 96],
]
  .map(([x, y]) => `<path d="M${x} ${y} l-4 10" stroke="#8fd3ff" stroke-width="3" stroke-linecap="round"/>`)
  .join('')

export const info: GameInfo = {
  slug: 'shield',
  title: 'Line Guard',
  pitch: 'Milo is freezing, and here comes the rain. Draw one line to keep it off his campfire, then hold on for ten seconds.',
  caption: 'FREEZING! DRAW ONE LINE!',
  howTo: [
    'Draw one line with your finger or the mouse. You only get one.',
    'When you let go, the rain starts. Your line falls and rolls like anything else.',
    'Keep the fire burning until the timer runs out.',
  ],
  colors: { sky: '#23305e', ground: '#3d2d4f', accent: '#ff8a2a' },
  art: svg(
    '#23305e',
    drops +
      // The one line it had, and what it drew.
      `<path d="M50 96 Q30 74 54 58 Q82 46 100 64 Q114 84 94 100 Q74 112 56 100 M64 72 V80 M84 72 V80 M62 90 Q74 100 88 88" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"/><path d="M50 96 Q30 74 54 58 Q82 46 100 64 Q114 84 94 100 Q74 112 56 100 M64 72 V80 M84 72 V80 M62 90 Q74 100 88 88" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>` +
      `<rect y="176" width="160" height="24" fill="#3d2d4f"/><path d="M0 176 H160" ${O}/>` +
      `<path d="M88 184 L132 172 M88 172 L132 184" stroke="#8a5a32" stroke-width="8" stroke-linecap="round"/>` +
      `<path d="M110 142 Q122 158 118 172 Q110 178 102 172 Q98 158 110 142 Z" fill="#ff8a2a" ${O}/><path d="M110 156 Q115 164 113 171 Q110 174 107 171 Q105 164 110 156 Z" fill="#ffd23f"/>` +
      milo(48, 156, 0.72, '#7fc8ff') + hand(89, 88, 0.95, -35),
  ),
}
