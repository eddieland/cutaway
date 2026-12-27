import { duke, hand, INK, label, milo, O, outline, road, snow, svg } from '../art.ts'
import type { GameInfo } from '../../shell/types.ts'

const thin = outline(2)
/** Milo's house, on its way out of his life. */
const house =
  `<g transform="translate(121 74) rotate(9)"><rect x="-17" y="-13" width="34" height="27" rx="2" fill="#ffc83d" ${O}/><path d="M-23 -11 L0 -31 L23 -11 Z" fill="#2f7bff" ${O}/><path d="M-4 14 V0 H5 V14" fill="#ff4f7d" ${thin}/><rect x="-14" y="-8" width="8" height="8" fill="#8fe6ff" ${thin}/><rect x="8" y="-8" width="7" height="8" fill="#8fe6ff" ${thin}/></g>`
const gate = (x: number, text: string, fill: string, bad: boolean) => {
  const eye = (dx: number, s: number) => `<circle cx="${x + dx}" cy="101" r="7" fill="#fff" ${thin}/><circle cx="${x + dx}" cy="103" r="${bad ? 2.4 : 3.6}" fill="${INK}"/><path d="M${x + dx - 6} ${bad ? 95 - s * 3 : 92 + s} L${x + dx + 6} ${bad ? 95 + s * 3 : 92 - s}" ${outline(3)}/>`
  return `<path d="M${x - 32} 108 H${x + 32} V150 H${x - 32} Z" fill="${fill}" fill-opacity="0.85" ${O}/><path d="M${x - 32} 104 V153 M${x + 32} 104 V153" ${outline(8)}/><path d="M${x - 32} 104 V153 M${x + 32} 104 V153" stroke="#fff" stroke-width="3.5" stroke-dasharray="5 4"/>${eye(-9, 1)}${eye(9, -1)}${label(x, 131, text, 24)}`
}
/** An Errand from behind: blue, in a courier's cap, with a parcel. */
const errand = (x: number, y: number) =>
  `<ellipse cx="${x}" cy="${y}" rx="10" ry="12" fill="#25a8ff" ${thin}/><path d="M${x - 8} ${y - 6} Q${x} ${y - 20} ${x + 8} ${y - 6} Z" fill="#2ee08a" ${thin}/><path d="M${x} ${y - 12} V${y - 7}" stroke="#fff" stroke-width="3.5"/><rect x="${x - 4.5}" y="${y - 1}" width="9" height="8" rx="1.5" fill="#ffb55e" ${outline(1.5)}/>`

export const info: GameInfo = {
  slug: 'gates',
  title: 'Gate Rush',
  pitch: 'Milo is evicted, it’s snowing, and the Duke is walking off with his house. Grow a crowd through the right gates and go and get it back.',
  caption: 'EVICTED! 99% PICK WRONG',
  howTo: [
    'Drag left and right to steer the crowd.',
    'Your snowballs feed the gate you are lined up with. Red ones climb four times as fast.',
    'A red number smaller than your crowd is a bargain if you line up early. A little bigger can be too, if you are there first. A lot bigger is a trap.',
    'At the end the two crowds cancel out, one for one. Have more than the red number.',
  ],
  colors: { sky: '#8f8cf5', ground: '#8a5cf0', accent: '#ff5fb4' },
  load: () => import('./game.ts'),
  art: svg(
    '#8f8cf5',
    `<circle cx="80" cy="88" r="62" fill="#ffb3dc"/>${snow}<rect y="112" width="160" height="88" fill="#f2f4ff"/>${road(112, 40, '#a58cf5')}${house}${duke}` +
      gate(43, '×5', '#1f8bff', false) + gate(117, '−13', '#ff2f4e', true) +
      [[40, 184], [58, 176], [28, 192], [50, 196]].map(([x, y]) => errand(x!, y!)).join('') + milo(92, 176, 0.62) + hand(108, 176, 0.72, -52),
  ),
}
