import { hand, milo, O, outline, svg } from '../art.ts'
import type { GameInfo } from '../../shell/types.ts'

const key = `<circle cx="45" cy="157" r="8" fill="#ffd23f" ${O}/><path d="M45 165 V186 M45 177 H53 M45 184 H52" fill="none" ${outline(8)}/><path d="M45 165 V186 M45 177 H52 M45 184 H51" fill="none" stroke="#ffd23f" stroke-width="4" stroke-linecap="round"/>`
const duck = `<path d="M99 170 Q97 184 112 184 H120 Q133 182 132 167 Q124 173 117 169 Q120 156 109 155 Q98 156 101 168 Z" fill="#ffe14d" ${O}/><path d="M101 162 L93 165 L101 168 Z" fill="#ff8a2a" ${outline(2)}/><circle cx="107" cy="162" r="1.8" fill="#1b1530"/>`

export const info: GameInfo = {
  slug: 'pick',
  title: 'Pick One',
  pitch: 'Milo is locked out in his underpants. Two things to choose from, and only one of them is any use.',
  caption: 'LOCKED OUT! PICK ONE!',
  howTo: [
    'Look at the trouble, then tap one of the two choices.',
    'Pick right and the scene plays out. Pick wrong and it plays out too.',
    'Every level is a new scene.',
  ],
  colors: { sky: '#ffe28a', ground: '#c98f55', accent: '#36d96b' },
  art: svg(
    '#ffe28a',
    `<rect y="44" width="160" height="74" fill="#ff9d5a"/><path d="M0 58 H160 M0 73 H160 M0 88 H160 M0 103 H160" stroke="#e8803f" stroke-width="2"/><path d="M0 119 H160" ${O}/>` +
      `<g transform="translate(6 2) scale(0.88)"><path d="M92 132 V62 Q92 54 100 54 H130 Q138 54 138 62 V132 Z" fill="#8a4dff" ${O}/><circle cx="101" cy="98" r="4.5" fill="#ffd23f" ${outline(2)}/>` +
      milo(52, 88, 0.64, '#c9683c') + `<path d="M37 117 H67 L63 131 H54 L52 125 L50 131 H41 Z" fill="#fff" ${O}/><path d="M43 121 h.1 M52 121 h.1 M61 121 h.1" stroke="#ff4d5e" stroke-width="4" stroke-linecap="round"/></g>` +
      `<g transform="translate(0 -18)"><rect x="22" y="146" width="46" height="44" rx="8" fill="#fff" ${O}/><rect x="92" y="146" width="46" height="44" rx="8" fill="#fff" ${O}/>` +
      key +
      duck +
      `</g>` +
      hand(126, 154, 0.8, -35),
  ),
}
