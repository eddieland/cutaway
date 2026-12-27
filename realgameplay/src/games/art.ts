// Helpers for the card pictures: flat shapes with a thick dark outline, the way the ads draw them.
// Plain strings, no DOM, so a game's info.ts stays data. viewBox 0 0 160 200; the caption covers
// the top 44 units, so keep what matters below that.

export const INK = '#1b1530'

/** The outline every shape gets. */
export const outline = (width = 3): string => `stroke="${INK}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"`
export const O = outline()

export function svg(background: string, body: string): string {
  return `<svg viewBox="0 0 160 200" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><rect width="160" height="200" fill="${background}"/>${body}</svg>`
}

/** A number or a word in the chunky face, outlined so it reads on anything. */
export function label(x: number, y: number, text: string, size = 16, fill = '#fff'): string {
  return `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" dominant-baseline="central" fill="${fill}" stroke="${INK}" stroke-width="4" paint-order="stroke" font-family="'Lilita One', system-ui, sans-serif">${text}</text>`
}

/** A road running away from the viewer, from a narrow far end to the bottom edge. */
export function road(top: number, farHalf: number, fill: string): string {
  return `<path d="M${80 - farHalf} ${top} H${80 + farHalf} L156 203 H4 Z" fill="${fill}" ${O}/>`
}

const thin = outline(2)
const eye = (x: number, y: number, r: number, iris: string, look = 0) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" ${thin}/><circle cx="${x + look}" cy="${y}" r="${r * 0.45}" fill="${iris}"/><circle cx="${x + look}" cy="${y}" r="${r * 0.22}" fill="${INK}"/>`

/** Milo, who has just seen what the Hand is about to do. (x, y) is the middle of his face; at `size` 1
 *  he is about 64 wide. */
export function milo(x: number, y: number, size = 0.8, shirt = '#ffcf1f'): string {
  return `<g transform="translate(${x} ${y}) scale(${size}) translate(-78 -160)"><path d="M57 216 Q57 184 78 184 Q99 184 99 216 Z" fill="${shirt}" ${O}/>` +
    `<path d="M51 157 Q49 134 78 134 Q107 134 105 157 Q104 188 78 188 Q52 188 51 157 Z" fill="#c9683c" ${O}/>` +
    `<path d="M47 158 Q40 118 76 120 Q92 121 101 112 Q112 104 106 97 Q124 100 120 118 Q117 134 107 140 Q111 148 108 158 Q100 142 84 142 Q60 141 47 158 Z" fill="#2f6bff" ${O}/><path d="M62 130 Q84 128 104 117" fill="none" stroke="#7fdcff" stroke-width="4" stroke-linecap="round"/>` +
    eye(67, 156, 9, '#8a3a0a', 1) + eye(90, 156, 9, '#8a3a0a', 1) +
    `<path d="M56 143 L70 141 M88 141 L101 143" stroke="#1c2fc0" stroke-width="4" stroke-linecap="round"/>` +
    `<ellipse cx="78" cy="176" rx="9.5" ry="8" fill="#5a0f2a" ${thin}/><path d="M72 180 Q78 175 84 180 Q78 186 72 180 Z" fill="#ff5a7a"/></g>`
}

/** The Hand, doing the wrong thing. (x, y) is the tip of its finger; `turn` 0 points straight up. */
export function hand(x: number, y: number, size = 1, turn = -35): string {
  return `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})"><rect x="-1" y="47" width="28" height="13" rx="6" fill="#ff2f78" ${O}/>` +
    `<path d="M-6 6 Q-6 -1 0 -1 Q6 -1 6 6 V22 Q10 18 14 21 Q19 17 23 22 Q29 19 31 27 V38 Q31 51 19 51 H5 Q-4 51 -9 43 L-17 33 Q-19 27 -13 26 Q-9 26 -6 31 Z" fill="#fff" ${O}/><path d="M14 23 V31 M22.5 24 V31" fill="none" ${thin}/></g>`
}

/** Duke Grumbo at the end of the road, very pleased, one arm up at (120, 92) for whatever he has taken. */
export const duke =
  `<path d="M52 128 Q50 96 80 96 Q110 96 108 128 Z" fill="#6a22d8" ${O}/><path d="M72 97 L80 112 L88 97" fill="none" stroke="#fff0f4" stroke-width="5"/>` +
  `<path d="M103 108 Q116 104 120 92" fill="none" stroke="${INK}" stroke-width="13" stroke-linecap="round"/><path d="M103 108 Q116 104 120 92" fill="none" stroke="#6a22d8" stroke-width="7.5" stroke-linecap="round"/>` +
  `<path d="M60 62 Q46 58 50 44 Q58 52 68 54 Z M100 62 Q114 58 110 44 Q102 52 92 54 Z" fill="#ffb45c" ${O}/>` +
  `<path d="M56 74 L41 68 L55 86 Z M104 74 L119 68 L105 86 Z" fill="#e0203f" ${O}/>` +
  `<path d="M57 74 Q57 53 80 53 Q103 53 103 74 Q107 102 80 102 Q53 102 57 74 Z" fill="#ff3a4e" ${O}/>` +
  eye(70, 70, 6.5, '#8fd400') + eye(90, 70, 6.5, '#8fd400') +
  `<path d="M60 60 L77 67 M100 60 L83 67" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>` +
  `<ellipse cx="80" cy="78" rx="8" ry="5" fill="#c90f44" ${thin}/>` +
  `<path d="M63 84 Q80 90 97 84 Q94 97 80 97 Q66 97 63 84 Z" fill="#fff2c4" ${thin}/><path d="M80 87 V96 M71 86 V95 M89 86 V95" ${thin}/>`

/** Falling snow, in fixed places. */
export const snow = Array.from({ length: 16 }, (_, i) => `<circle cx="${(i * 47 + 9) % 160}" cy="${50 + ((i * 29) % 80)}" r="${1.4 + (i % 3) * 0.6}" fill="#fff"/>`).join('')

/** A fish facing right (or left), with a number on its side. */
export function fish(x: number, y: number, size: number, fill: string, n: number, left = false): string {
  const d = left ? -1 : 1
  const tail = `M${x - d * size * 0.9} ${y} L${x - d * size * 1.5} ${y - size * 0.55} L${x - d * size * 1.5} ${y + size * 0.55} Z`
  const eye = `<circle cx="${x + d * size * 0.5}" cy="${y - size * 0.15}" r="${Math.max(1.5, size * 0.1)}" fill="${INK}"/>`
  return `<path d="${tail}" fill="${fill}" ${O}/><ellipse cx="${x}" cy="${y}" rx="${size}" ry="${size * 0.62}" fill="${fill}" ${O}/>${eye}${label(x - d * size * 0.15, y + size * 0.12, String(n), Math.round(size * 0.62))}`
}
