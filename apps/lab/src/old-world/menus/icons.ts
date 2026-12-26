import { picture } from '../bag/pictures.ts'
import type { Item } from '../bag/run.ts'

const tongue = `<path fill="#b25c22" d="M19 37h10v5l-5 4-5-4z"/>
<path fill="#ffce60" d="M20 10V5l4-3 4 3v6h-3V6h-2v4z"/>
<path fill="#ce7425" d="M6 35l5-7 2-12 6-6 10-1 6 6 3 14 5 6v4H6z"/>
<path fill="#ffc751" stroke="none" d="m8 35 6-10 1-9 6-5 8 1-4 6 2 11 8 6z"/>
<path fill="#fff9b8" stroke="none" d="m15 30 3-13 5-4-3 15z"/>
<path fill="#ffdb69" d="M8 32h32l3 4-1 3H6v-4z"/>
<path fill="#fffbc4" stroke="none" d="M9 33h15v3H8z"/>`
const boot = `<path fill="#ba643d" d="m12 17 17 1-1 9 5 5 8 2 2 6-3 3H8l-2-5 5-8z"/>
<path fill="#81452e" d="M9 36h32l2 5-4 3H21l-3-2-2 2H7v-6z"/>
<path fill="#f9bf55" d="m9 16 22 2-1 6-21-2zm13 10 7-1 4 5-9 2z"/>
<path fill="#ffd488" stroke="none" d="m36 34-6-2-2 3h11z"/>
<path fill="#bcf6ee" d="M7 5h22V1l13 8-13 7v-5H7z"/>`
const blade = `<path fill="#a4cad2" d="m12 29 23-23 10-3-3 11-23 22z"/>
<path fill="#fffce4" stroke="none" d="M14 29 36 7l7-2-27 27z"/>
<path fill="#54889e" stroke="none" d="M17 32 43 5l-4 8-20 20z"/>
<path fill="#bc6932" d="M5 39 15 29l4 5L9 44z"/><path fill="#ffcb4e" d="M5 24h6l14 14v5l-7-8zM3 39l7 4-4 3-4-4z"/>`
const sound = `<path fill="#c17b27" d="M4 17h9L26 7v34L13 31H4z"/>
<path fill="#ffe39c" stroke="none" d="M5 18h9l10-8v9L5 24z"/>
<path fill="#ffca65" d="M4 17h9v14H4z"/>`
const drawings = {
    bell: tongue,
    flare: `<path fill="#e45732" d="m11 40-5-12 7-15 3 8L28 2l3 16 5-6 7 16-4 11-14 7z"/>
<path fill="#ffad27" stroke="none" d="m12 33 3-11 4 4 8-17 2 18 6-7 3 12-9 10-10-1z"/>
<path fill="#fff9bc" stroke="none" d="m24 20 3 10 8 2-8 3-3 9-3-9-8-3 8-2z"/>`,
    back: `<g transform="translate(48 0) scale(-1 1)">${boot}</g>`,
    close: boot,
    knife: blade,
    sound: `${sound}<path fill="none" stroke="#ffdb82" stroke-width="4" d="M32 16q8 8 0 16M38 10q13 14 0 28"/>`,
    mute: `${sound}<path stroke="#ffdfac" stroke-width="4" d="m31 18 12 12m0-12L31 30"/>`,
    map: `<path fill="#e4ae55" d="m3 11 14-6 14 6 14-6v31l-14 7-14-7-14 7z"/>
<path fill="#ffeda7" d="M17 5v31l14 7V11z"/>
<path fill="none" stroke="#397778" stroke-width="4" d="M5 32 17 19l12 10 14-8"/>
<path fill="#d04527" d="m31 5 6 10-6 12-6-12z"/>`,
    bag: `<path fill="#eeb65f" d="M14 16V8l5-5h10l5 5v8h-5V9H19v7z"/>
<path fill="#874734" d="m7 14 29-3 6 14-1 15-9 5-25-3-3-12z"/>
<path fill="#ca6937" d="m9 14 25 1 1 26-26-1-3-10z"/>
<path fill="#e89546" d="M5 13 13 9h23l5 9-7 10-25-1z"/>
<path fill="#ffd16b" stroke="none" d="m7 14 7-4h20l-4 3-14 2-6 9z"/>
<path fill="#663731" d="M17 19h8v19h-8z"/><path fill="#ffe077" d="M15 24h12v9H15z"/>`,
    horn: `<path fill="#ef9d34" d="m5 32 9-8 13-3 8-12 10 21-12-2-18 4-7 6z"/>
<path fill="#fff8b9" d="m3 31 4-3 7 8-5 3zM32 10l4-3 10 23-5 2z"/>
<path fill="#518e85" d="m15 24 5-3 4 11-6 1z"/><path stroke="#ffe397" d="m23 23 9-5"/>`,
    rod: `<path fill="#e99937" d="M3 41 31 9l6 6L9 45z"/>
<path fill="#6ccfdf" d="M24 12 35 2l10 2-2 14-10 7z"/>
<path fill="#f7fff6" stroke="none" d="m26 12 16-7-12 12z"/><path fill="#ffdc65" d="m21 16 3-5 13 12-5 4z"/>`,
    pick: `<path fill="#de8742" d="M5 38 31 6l7 6L9 45z"/>
<path fill="#9cb6b8" d="m4 4 13 1 16 7 9 14 2 16-12-17-13-12z"/>
<path stroke="#fbfff1" d="m14 6 14 7 8 10"/><path fill="#ffc261" d="m24 16 6-8 7 6-7 8z"/>`,
    fish: `<path fill="#73a7b9" d="m10 27-8-5 4 12-2 9 13-6 14-4 11-14 2-12-15 1-13 7z"/>
<path fill="#cbefe4" d="m12 33 18-12L43 9l-6 16-14 8z"/><circle cx="32" cy="13" r="2"/>
<path fill="#e48945" d="m17 16 1-11 10 4zM17 33l3 8 7-10z"/>`,
    ore: `<path fill="#687d98" d="M3 34 9 14 27 4l10 7 8 22-18 10H12z"/>
<path fill="#c1d2db" d="M3 34 9 14l17 8 11-11L27 4 9 14z"/>
<path fill="#ffce59" d="m30 22 3 6 9 1-9 3-2 7-3-7-8-2 8-2z"/>`,
    brooch: `<path fill="#ffbe45" d="m24 2 21 22-21 21L3 24z"/>
<path fill="#57cbbb" d="m24 10 12 14-12 13-12-13z"/><path fill="#e1fff9" d="m24 10 3 12-15 2z"/>`,
    apple: `<path fill="#e75135" d="m23 14 12-4 9 9-3 15-8 10-10-2-10 2-8-12-1-14 8-7z"/>
<path fill="#ffb84d" stroke="none" d="m7 25 2-7 7-3 5 3-9 5-1 7z"/>
<path fill="#99ce55" d="M23 15 16 2l12 1 4 7z"/><path stroke-width="3" d="M24 16 34 4"/>`,
    sun: `<path fill="#ed8d2a" d="M24 1l6 10 12-5-4 13 9 5-10 6 5 12-12-5-6 10-6-10-12 5 5-12-10-6 10-5L6 6l12 5z"/>
<circle cx="24" cy="24" r="11" fill="#ffde74"/>`,
    moon: `<path fill="#ffe6a4" d="M27 3 17 14l2 12 10 7 14-2-9 11-15 2L7 33 5 19l8-12z"/>
<path fill="#fff6da" d="m36 4 2 8 7 3-7 2-2 8-3-8-7-2 7-3z"/>`,
}
export type Icon = keyof typeof drawings | Item
export function icon(key: Icon) {
    if (isDrawing(key)) {
        return `<svg viewBox="0 0 48 48" aria-hidden="true" stroke="#241922" stroke-width="1.7"
 stroke-linejoin="round" stroke-linecap="round">${drawings[key]}</svg>`
    }
    return picture(key)
}
function isDrawing(key: Icon): key is keyof typeof drawings {
    return Object.hasOwn(drawings, key)
}
