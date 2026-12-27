import { fish, hand, label, milo, O, outline, svg } from '../art.ts'
import type { GameInfo } from '../../shell/types.ts'

const bubbles = [
  [30, 60, 4],
  [36, 72, 2.5],
  [132, 150, 3],
  [126, 162, 5],
]
  .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#dff3ff" stroke-width="1.5"/>`)
  .join('')

export const info: GameInfo = {
  slug: 'fish',
  title: 'Bigger Fish',
  pitch: 'It’s Milo’s first day at a school of fish, and everyone is bigger. Eat the smaller numbers to grow, and stay away from the rest.',
  caption: 'NEW KID! EAT OR GET EATEN',
  howTo: [
    'Drag to swim.',
    'Touch a fish with a smaller number to eat it and add its number to yours.',
    'Touch a bigger one and it eats you.',
  ],
  colors: { sky: '#1e88e5', ground: '#0d3c7a', accent: '#ff8a2a' },
  art: svg(
    '#1e88e5',
    `<rect y="150" width="160" height="50" fill="#0d3c7a"/><path d="M0 186 Q20 176 40 186 T80 186 T120 186 T160 186 V200 H0 Z" fill="#e8c77c" ${O}/>` +
      bubbles +
      fish(24, 164, 12, '#36d96b', 2) + fish(134, 172, 12, '#ffd23f', 1, true) +
      // The biggest mouth in the school, wide open.
      `<path d="M150 92 L182 66 V122 Z" fill="#a05cff" ${O}/><path d="M160 96 Q152 54 108 56 Q82 58 74 78 L104 92 L74 110 Q84 134 112 134 Q152 134 160 96 Z" fill="#a05cff" ${O}/><path d="M74 78 L82 88 L87 83 L95 92 L104 92 M74 110 L82 101 L87 105 L95 96" fill="#fff" ${outline(2)}/><circle cx="112" cy="74" r="7" fill="#fff" ${outline(2)}/><circle cx="110" cy="75" r="3" fill="#1b1530"/>${label(128, 104, '60', 22)}` +
      milo(48, 100, 0.56, '#ff8a2a') + label(44, 134, '3', 18) + hand(36, 112, 0.85, 40),
  ),
}
