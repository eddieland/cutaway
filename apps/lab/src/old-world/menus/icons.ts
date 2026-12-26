// A brass edge on the lit side, a dark cut on the other. All the bottles use the same outline.
const glass = `<path fill="#afdcd7" d="M19 9h10v10l8 7 2 10-6 8H15l-6-8 2-10 8-7z"/>
<path fill="#49737c" stroke="none" d="M21 13h6v8l7 6 2 9-5 5H17l-5-5 2-9 7-6z"/>
<path fill="#b46b3a" d="M18 4h12l-1 8H19z"/><path fill="#ffda88" d="M17 11h14v5H17z"/>`
const shine = '<path fill="none" stroke="#fffce0" stroke-width="3" d="m20 25-4 4-1 6"/>'
const shaft = `<path stroke="#ffdaa0" stroke-width="2" d="M9 39 37 8"/>
<path fill="#c0e4ec" d="M29 10 42 4l-5 14-2-6z"/><path fill="#de5237" d="m15 31-7 1-5 9 8-2 1 5 6-8z"/>`
const pictures = {
    sheaf: `<path fill="#ce7632" d="M6 16 13 8l12 22L20 45l-7-4 8-12zM31 9l10 4-13 18 7 10-8 4-5-16z"/>
 <path fill="#ffc455" d="M18 9 24 2l7 6-4 21 1 16h-8l2-16z"/>
 <path fill="#ffdf7e" d="M9 6l6 2 1 8-7-2zM32 7l6-4 1 8-7 5zM15 14l6-3v11l-6-3zM27 11l6 7-7 5z"/>
 <path fill="#b74434" d="M16 27l16-4 2 6-14 4-4-1z"/><path stroke="#ffa576" d="m18 29 13-3"/>`,
    chips: `<path fill="#597995" d="M4 30l9-12 16 4 2 13-15 8-12-5z"/>
 <path fill="#91bbc3" d="M4 30l10-11 15 3-12 11z"/><path fill="#314663" d="m17 33 12-11 2 13-15 8z"/>
 <path fill="#e66c32" d="m21 24 3-13 10-5 10 9-7 15-11 1z"/>
 <path fill="#ffd782" d="m24 11 10-5 10 9-12 4z"/><path fill="#a34531" d="m32 19 12-4-7 15-11 1z"/>`,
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
    ...pictures,
    fishing: `<path fill="#db8a3a" d="M3 42 18 15 34 3l4 3-16 13L8 46z"/>
<path stroke="#ffe398" stroke-width="2" d="M9 37 21 16 36 5"/>
<circle cx="16" cy="33" r="6" fill="#54867e"/><circle cx="16" cy="33" r="2" fill="#ffdc70"/>
<path fill="none" stroke="#fff0bf" stroke-width="2" d="M36 5v31q0 11-8 3l-1-5"/>
<path fill="#f55c33" d="m36 17 6 6v6H30v-6z"/><path fill="#fff1c2" d="M30 27h12l-6 7z"/>`,
    meter: `<path fill="#599994" d="M4 43V22h10v21zm15 0V13h10v30z"/>
<path fill="#ffd676" d="M34 43V4h10v39z"/><path fill="#bcfff7" d="M4 22h10v6H4zm15-9h10v6H19z"/>`,
    replay: `<path fill="#f2a83a" d="M7 20 13 9l12-5 13 5 7 14-5 13-11 8-14-1-4-8 15 1 8-5 2-10-7-8-10 1-4 7z"/>
<path fill="#ffe093" d="m2 12 10 5 13-1-15 15z"/><path stroke="#fff1b0" d="m18 10 9-3 9 5"/>`,
    talk: `<path fill="#fcdf9e" d="M3 12 10 6h28l7 7v16l-8 6H21L9 44l2-10-8-5z"/>
<path fill="#fff2c9" stroke="none" d="M5 13l6-5h25L13 25l-8 2z"/>
<path stroke="#72482c" stroke-width="4" d="M14 17h21M14 25h13"/>`,
    drop: `<path fill="#ad5935" d="M2 37l13-6h18l13 6-13 7H15z"/>
<path fill="#ffd46a" d="M18 3h12v15h10L24 36 8 18h10z"/>
<path fill="#fff3b6" stroke="none" d="M20 5h5v26L12 20h8z"/>`,
    guide: `<path fill="#ac5931" d="M2 9h44v33l-14-4-8 6-9-6-13 4z"/>
<path fill="#fbe2a4" d="m5 5 12 1 7 5 8-5 11-1v30l-11-1-8 5-8-5-11 1z"/>
<path fill="#fff5c7" d="M24 11v28L16 34l-11 1V5l12 1z"/><path d="m10 14 9 2m-9 5 9 2m10-6 9-3m-9 10 9-3"/>`,
    echo: `<path fill="#67c8c4" d="M9 39 3 27l12-20 12 20-6 12z"/>
<path fill="#ffc34b" d="M26 32l-4-11 12-18 11 18-5 11z"/>
<path stroke="#fff8c9" stroke-width="3" d="m11 29 4-10m14 4 4-10"/>`,
    bell: tongue,
    flare: `<path fill="#e45732" d="m11 40-5-12 7-15 3 8L28 2l3 16 5-6 7 16-4 11-14 7z"/>
<path fill="#ffad27" stroke="none" d="m12 33 3-11 4 4 8-17 2 18 6-7 3 12-9 10-10-1z"/>
<path fill="#fff9bc" stroke="none" d="m24 20 3 10 8 2-8 3-3 9-3-9-8-3 8-2z"/>`,
    back: `<g transform="translate(48 0) scale(-1 1)">${boot}</g>`,
    close: boot,
    knife: blade,
    sound: `${sound}<path fill="none" stroke-width="7" d="M32 16q8 8 0 16M38 10q13 14 0 28"/>
<path fill="none" stroke="#ffdb82" stroke-width="4" d="M32 16q8 8 0 16M38 10q13 14 0 28"/>`,
    mute: `${sound}<path stroke-width="7" d="m31 18 12 12m0-12L31 30"/>
<path stroke="#ffdfac" stroke-width="4" d="m31 18 12 12m0-12L31 30"/>`,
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
export type Icon = keyof typeof drawings
export const icons = Object.keys(drawings).filter((key): key is Icon => Object.hasOwn(drawings, key))

export function icon(key: Icon) {
    const edge = Object.hasOwn(pictures, key)
        ? 'stroke="#281911" stroke-width="1.6"'
        : 'stroke="#241922" stroke-width="1.7"'
    return `<svg viewBox="0 0 48 48" aria-hidden="true" ${edge}
 stroke-linejoin="round" stroke-linecap="round">${drawings[key]}</svg>`
}
