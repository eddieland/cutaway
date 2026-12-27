import { hand, milo, O, outline, svg } from '../art.ts'
import type { GameInfo } from '../../shell/types.ts'

const grid = [0, 1, 2]
  .flatMap((r) => [0, 1, 2, 3].map((c) => `<rect x="${20 + c * 30}" y="${58 + r * 30}" width="30" height="30" fill="#ffffff" fill-opacity="${(r + c) % 2 ? 0.18 : 0.3}"/>`))
  .join('')
const path = 'M35 50 V73 H95 V103 H125 V133'

export const info: GameInfo = {
  slug: 'pipes',
  title: 'Flow Fix',
  pitch: 'Milo is covered in soap, the water is off, and he has a date in ten minutes. Turn the pipes until it gets from the tap to his bath.',
  caption: 'SOAPY! DATE IN 10 MINUTES',
  howTo: [
    'Tap a pipe piece to turn it.',
    'Open the tap when you think the path is whole.',
    'Fewer turns, more stars.',
  ],
  colors: { sky: '#c9b8ff', ground: '#8f7bdc', accent: '#3aa0ff' },
  art: svg(
    '#c9b8ff',
    `<path d="M20 58 H140 V148 H20 Z" fill="#8f7bdc" ${O}/>` +
      grid +
      `<path d="${path}" fill="none" stroke="#1b1530" stroke-width="16" stroke-linejoin="round"/><path d="${path}" fill="none" stroke="#9aa3b8" stroke-width="10" stroke-linejoin="round"/>` +
      `<path d="${path}" fill="none" stroke="#3aa0ff" stroke-width="5" stroke-linejoin="round" stroke-dasharray="50 400"/>` +
      `<rect x="24" y="47" width="22" height="11" rx="3" fill="#9aa3b8" ${O}/>` +
      milo(62, 156, 0.62, '#c9683c') + `<path d="M22 172 H138 Q136 198 116 198 H44 Q24 198 22 172 Z" fill="#fff" ${O}/>` +
      [[46, 131, 7], [57, 124, 9], [70, 126, 8], [80, 134, 6], [30, 172, 8], [44, 169, 9], [84, 170, 10], [100, 171, 8], [118, 170, 10], [104, 146, 4], [28, 144, 5]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" ${outline(2)}/>`).join('') +
      hand(97, 78, 0.95, -35),
  ),
}
