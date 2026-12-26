import type { Item } from './run.ts'

// A brass edge on the lit side, a dark cut on the other. All the bottles use the same outline.
const glass = `<path fill="#afdcd7" d="M19 9h10v10l8 7 2 10-6 8H15l-6-8 2-10 8-7z"/>
<path fill="#49737c" stroke="none" d="M21 13h6v8l7 6 2 9-5 5H17l-5-5 2-9 7-6z"/>
<path fill="#b46b3a" d="M18 4h12l-1 8H19z"/><path fill="#ffda88" d="M17 11h14v5H17z"/>`
const shine = '<path fill="none" stroke="#fffce0" stroke-width="3" d="m20 25-4 4-1 6"/>'
const shaft = `<path stroke="#ffdaa0" stroke-width="2" d="M9 39 37 8"/>
<path fill="#c0e4ec" d="M29 10 42 4l-5 14-2-6z"/><path fill="#de5237" d="m15 31-7 1-5 9 8-2 1 5 6-8z"/>`
const pictures: Record<Item, string> = {
    axe: `<path fill="#c07943" d="m5 39 27-30 5 4-26 31-6-1z"/><path stroke="#ffcb78" d="M9 38 30 14"/>
 <path fill="#82989a" d="m17 12 7-8 12 9 6 1 2 5-5 9-8 4-3-9z"/>
 <path fill="#c4d6d3" stroke="none" d="m19 12 5-6 12 9 6 1-6 6-6 1z"/>
 <path fill="#f5ffff" d="m29 24 8-3 6-7 2 4-5 10-9 5z"/><path fill="#f6b949" d="m20 17 7-9 6 5-8 9z"/>`,
    flask: glass + shine,
    sap: `${glass}<path fill="#ff9c18" stroke="#e7740f" d="M14 28h20l2 8-5 5H17l-5-5z"/>${shine}`,
    wedge: `<path fill="#83a4b8" d="M5 42 18 13 32 5l12 11-7 13z"/>
 <path fill="#e4efed" d="m5 42 13-29 8 7z"/><path fill="#597082" d="m5 42 28-20 4 7z"/>
 <path fill="#f4a132" d="m16 17 5-8 14-4 9 11-8 12-11-3z"/>
 <path fill="#ffdc78" d="m21 9 12-5 11 10-12 5z"/><path stroke="#fff5c6" d="m21 12 10 9"/>`,
    roll: `<path fill="#af5326" d="M3 28 9 18l17-9 11 1 7 8 1 9-8 8-20 6-10-4z"/>
 <path fill="#f39f36" stroke="none" d="m4 28 6-9 17-9 10 1 6 8-4 8-17 9-12-1z"/>
 <path fill="#ffe3a0" stroke="#a75324" d="m10 19 6-4 7 5 2 8-7-7zm12-7 6-3 6 6 1 7-6-7z"/>
 <path fill="none" stroke="#ffcc69" d="m7 28 4-5m26-7 3 4"/>`,
    bow: `<path stroke="#f0e0b2" d="M5 4 44 43"/>
 <path fill="#cd7230" d="M3 3 22 5l10 7 4 10 6 7 3 16-6-6-2-9-7-5-6-11-6-4-11-2z"/>
 <path stroke="#ffe598" fill="none" d="m9 5 11 2 9 6m7 11 5 7 2 10"/>
 <path fill="#36afa1" d="m21 12 6-5 11 12-7 5z"/><path stroke="#ffe39c" d="m26 14 4-3m1 8 4-3"/>${shaft}`,
    shafts: `<g transform="translate(-4 -4)">${shaft}</g><g transform="translate(4 4)">${shaft}</g>${shaft}
 <path fill="#368d87" d="m12 20 5-6 17 15-6 6z"/><path stroke="#fff2bc" d="m16 18 14 13"/>`,
    coins: `<path fill="#bf691c" d="M5 17h24v19l-6 3H11l-6-3z"/>
 <path stroke="#ffce4a" fill="none" d="m6 23 6 3h11l5-3M6 30l6 3h11l5-3"/>
 <ellipse cx="17" cy="17" rx="13" ry="6" fill="#ffda57"/><ellipse cx="17" cy="17" rx="7" ry="3" fill="#e49221"/>
 <circle cx="32" cy="29" r="12" fill="#ffd75f"/><circle cx="32" cy="29" r="9" fill="#eca026" stroke="#b96114"/>
 <path fill="#fff3a4" stroke="none" d="m32 21 5 8-5 7-5-7z"/>`,
    pole: `<path fill="#e3a450" d="m4 42 30-39 4 3L9 45z"/><path stroke="#ffe490" d="M8 40 35 5"/>
 <path fill="#e34d2b" d="M33 7 45 21l-20-3z"/><path stroke="#ffe297" d="M21 19l5 4m-17 12 5 4"/>`,
    scale: `<path fill="#53aea9" d="M23 3 41 12l-2 15-7 12-9 6L9 31 6 14z"/>
 <path fill="#ccffff" d="M23 3 41 12l-16 3L6 14z"/><path fill="#89eae0" stroke="none" d="m8 15 16 1-1 26L11 30z"/>
 <path fill="#24768b" stroke="none" d="M25 16 40 13l-2 12-13 16z"/>
 <path stroke="#fffbea" d="m19 15 7 4 11-1M15 8v15m-7-9h14"/>`,
    wood: `<path fill="#9a522b" d="M4 32 31 5l8 2 5 8-26 28-10-3z"/>
 <path stroke="#fbc175" d="m10 31 23-23m-18 25 12-13m-7 17 19-21"/>
 <path fill="#f7be6a" d="m4 32 6-4 8 6v9l-10-3z"/><path stroke="#b16532" d="m9 33 4 3v3"/>`,
    ladder: `<path stroke="#f5be69" stroke-width="4" d="m11 21 17 16M17 14l17 16M23 7l17 16"/>
 <path fill="#c68443" d="M2 27 25 2l4 3L6 31zm17 16 23-25 4 4-23 24z"/>
 <path stroke="#ffe2a2" d="M5 27 25 5M22 43l20-21"/>`,
}
export function picture(item: Item) {
    return `<svg viewBox="0 0 48 48" aria-hidden="true" stroke="#281911" stroke-width="1.6"
 stroke-linejoin="round" stroke-linecap="round">${pictures[item]}</svg>`
}
