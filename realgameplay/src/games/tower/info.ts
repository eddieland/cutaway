import { hand, label, milo, O, outline, svg } from '../art.ts'
import type { GameInfo } from '../../shell/types.ts'

const rooms = [
  [72, 146, 5],
  [110, 146, 32],
  [72, 108, 18],
  [110, 108, 90],
  [72, 70, 40],
  [110, 70, 250],
]
  .map(
    ([x, y, n]) =>
      `<rect x="${x}" y="${y}" width="34" height="34" fill="#f2d3a6" ${O}/><circle cx="${x! + 17}" cy="${y! + 24}" r="7" fill="#ff4d5e" ${outline(2)}/>${label(x! + 17, y! + 9, String(n), 11)}`,
  )
  .join('')

export const info: GameInfo = {
  slug: 'tower',
  title: 'Power Climb',
  pitch: 'Milo is dumped, and his things are on the top floor. Take the rooms with smaller numbers, add theirs to his, and climb.',
  caption: 'DUMPED! CAN YOU BEAT 250?',
  howTo: [
    'Drag Milo into a room in the tower.',
    'If your number is bigger, you win and add theirs to yours. If not, you lose.',
    'Clear every room. The order is the whole puzzle.',
  ],
  colors: { sky: '#9fe3ff', ground: '#6fcf6a', accent: '#ff4d5e' },
  art: svg(
    '#9fe3ff',
    `<rect y="182" width="160" height="18" fill="#6fcf6a"/>` +
      `<path d="M64 64 L107 46 L150 64 Z" fill="#a05cff" ${O}/><rect x="68" y="64" width="78" height="120" fill="#c98f55" ${O}/>` +
      rooms +
      `<path d="M34 78 L18 62 Q12 52 21 48 Q30 46 34 55 Q38 46 47 48 Q56 52 50 62 Z" fill="#ff2f78" ${O}/><path d="M34 55 L29 61 L38 66 L34 77" fill="none" ${O}/>` +
      milo(34, 130, 0.56) + label(34, 99, '12', 18) + hand(50, 134, 0.85, -60),
  ),
}
