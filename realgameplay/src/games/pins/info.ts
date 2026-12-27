import { hand, milo, O, svg } from '../art.ts'
import type { GameInfo } from '../../shell/types.ts'

/** Dinner. */
const burger = `<path d="M92 90 Q92 70 112 70 Q132 70 132 90 Z" fill="#ffb14a" ${O}/><path d="M89 91 H135" stroke="#36d96b" stroke-width="6" stroke-linecap="round"/><path d="M91 97 H133" stroke="#8a3f1f" stroke-width="8" stroke-linecap="round"/><path d="M92 102 H132 Q132 109 126 109 H98 Q92 109 92 102 Z" fill="#ffb14a" ${O}/><path d="M104 78 L107 76 M114 77 L117 79 M121 84 L124 83" stroke="#fff2c4" stroke-width="2.5" stroke-linecap="round"/>`

export const info: GameInfo = {
  slug: 'pins',
  title: 'Pin Panic',
  pitch: 'Milo is starving. Dinner is behind one pin and lava behind the next, so pull them in the right order.',
  caption: 'HUNGRY? 99% PULL THE LAVA',
  howTo: [
    'Tap a pin to pull it out. Things fall.',
    'Lava burns. Water and lava make stone.',
    'Get dinner down to Milo, and keep the lava off him.',
  ],
  colors: { sky: '#2b2450', ground: '#4a3f86', accent: '#ffd23f' },
  load: () => import('./game.ts'),
  art: svg(
    '#2b2450',
    `<path d="M22 50 H138 V190 H22 Z" fill="#ffffff" fill-opacity="0.12" ${O}/>` +
      `<path d="M80 50 V112" ${O}/>` +
      `<path d="M30 112 Q30 64 52 70 Q74 58 74 112 Z" fill="#ff6a2a" ${O}/>` +
      burger +
      `<path d="M10 112 H76 M84 112 H150" stroke="#ffd23f" stroke-width="6" stroke-linecap="round"/><path d="M10 112 H76 M84 112 H150" stroke="#1b1530" stroke-width="1.5" stroke-opacity="0.5"/>` +
      `<circle cx="10" cy="112" r="6" fill="none" stroke="#ffd23f" stroke-width="4"/><circle cx="150" cy="112" r="6" fill="none" stroke="#ffd23f" stroke-width="4"/>` +
      milo(80, 164, 0.62) + hand(12, 118, 0.8, 28),
  ),
}
