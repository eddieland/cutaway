import { duke, hand, INK, label, milo, O, outline, road, svg } from '../art.ts'
import type { GameInfo } from '../../shell/types.ts'

const thin = outline(2)
/** Somebody else's dog. */
const pup =
  `<path d="M108 76 Q104 86 109 90 M133 76 Q137 86 132 90" fill="none" stroke="${INK}" stroke-width="9" stroke-linecap="round"/><path d="M108 76 Q104 86 109 90 M133 76 Q137 86 132 90" fill="none" stroke="#ff9a45" stroke-width="4.5" stroke-linecap="round"/>` +
  `<path d="M108 82 Q108 68 118 66 Q120 60 123 66 Q133 68 133 82 Q133 95 120.5 95 Q108 95 108 82 Z" fill="#fff0d8" ${O}/>` +
  `<circle cx="115.5" cy="80" r="3" fill="${INK}"/><circle cx="125.5" cy="80" r="3" fill="${INK}"/><path d="M117 90 Q120.5 86 124 90" fill="none" ${thin}/><path d="M113 84 V90 M128 84 V90" stroke="#38bdf8" stroke-width="3" stroke-linecap="round"/>`
/** A bill, with what it says: red ones are final. */
const bill = (x: number, y: number, n: string, fill: string) => `<rect x="${x}" y="${y}" width="40" height="30" rx="4" fill="#fff" ${O}/><path d="M${x + 1.5} ${y + 9} V${y + 4} Q${x + 1.5} ${y + 1.5} ${x + 4} ${y + 1.5} H${x + 36} Q${x + 38.5} ${y + 1.5} ${x + 38.5} ${y + 4} V${y + 9} Z" fill="${fill}"/>${label(x + 20, y + 19, n, 16)}`

export const info: GameInfo = {
  slug: 'loadout',
  title: 'Loadout Lane',
  pitch: 'Milo is broke, so the Duke is repossessing his dog. Run after them, shoot the bills to nothing, and grab every bigger gun on the way.',
  caption: 'BROKE? HE TAKES THE DOG!',
  howTo: [
    'Drag left and right to change lanes. You fire on your own.',
    'The blocks are bills. Shoot one down to zero to be rid of it, or go round it. Red ones are too much for your gun.',
    'Run over a gun to swap up. The green number is its power: shoot the gun first and it goes up. One weaker than yours pays gold instead.',
    'Break the Duke’s walls at the end. Every one multiplies your score.',
  ],
  colors: { sky: '#ff9ccf', ground: '#8a5cf0', accent: '#ffd23f' },
  load: () => import('./game.ts'),
  art: svg('#7fc8ff', `<circle cx="80" cy="84" r="64" fill="#ff9ccf"/><rect y="104" width="160" height="96" fill="#5fd06a"/>${road(104, 34, '#8a5cf0')}${duke}${pup}${bill(6, 112, '$25', '#1f7bff')}${bill(114, 116, '$999', '#ff3a4e')}${milo(74, 166, 0.82)}${hand(95, 170, 0.85, -50)}`),
}
