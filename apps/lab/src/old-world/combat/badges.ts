// Small enamel signs. Draw in whole units so the same stamp fits a thumb key and the header.
const boot = `
<path fill="#974924" d="M5 8h10l-2 8 4 2 5 1v5H3v-6l3-2z"/>
<path fill="#e8944b" d="M4 8h12v4H4zM4 18l10-3 1 3-11 3z"/>
<path fill="#ffcf72" d="M4 21h18v3H4zM17 7V1l10 7-10 7v-5h-4V7z"/>`
const icons: Record<string, string> = {
    sun: `<path fill="#b77721" d="M14 1l3 6 6-3-1 7 5 3-5 3 1 7-6-3-3 6-3-6-6 3 1-7-5-3 5-3-1-7 6 3z"/>
    <path fill="#ffdb6c" d="M14 3l3 7 6 4-6 3-3 7-3-7-7-3 7-4z"/>
    <circle cx="14" cy="14" r="6" fill="#76431b"/><circle cx="14" cy="14" r="4" fill="#ffdf70"/>
    <path fill="#fff3ad" stroke="none" d="M11 14v-2h2v-1h2v2h-2v1z"/>`,
    blade: `<path fill="#a47442" d="M3 22L19 6l3 3L6 25H3z"/>
    <path fill="#91afbe" d="M8 16L21 3l5-1-1 6-13 12z"/>
    <path fill="#fff5dd" stroke="none" d="M9 16L22 4l3-1-15 15z"/>
    <path fill="#f5ae39" d="M4 14l3-1 9 9-1 3-3-4-5-5zM2 22l4 4H1v-3z"/>
    <path fill="#ffdf7b" d="M7 17l3-3 4 4-3 3z"/>`,
    bow: `<path fill="none" stroke="#f7e5bd" d="M3 3l21 22"/>
    <path fill="#c9863c" d="M1 2l11 2 5 4 3 5 4 3 2 11-4-5-2-5-5-3-3-5-6-3z"/>
    <path fill="#ffda7b" d="M11 8l5-2 5 6-6 3z"/>
    <path stroke="#ffe9aa" d="M4 24L24 4"/><path fill="#dce7e1" d="M19 4l7-2-2 7z"/>
    <path fill="#dd6931" d="M2 20l6-2 2 2-2 5-7 2 3-4z"/>`,
    spark: `<path fill="#b57942" d="M2 24L18 7l3 2L5 27z"/>
    <path fill="#ffbf40" d="M8 14l6-1-2-9 5 5 4 2 4 4-10-1 1 6z"/>
    <path fill="#139aa1" d="M15 4l10-3-1 9-5 2-5-5z"/>
    <path fill="#a4fff3" stroke="none" d="M16 5l8-3-6 7zM6 4h2v6H6zM4 6h6v2H4zM21 20h2v5h-2zM19 22h6v2h-6z"/>`,
    bell: `<circle cx="14" cy="5" r="4" fill="#d48c32"/>
    <circle cx="14" cy="22" r="4" fill="#ffdc77"/>
    <path fill="#d98721" d="M3 22v-3l3-3 1-7 4-4h6l4 4 1 7 3 3v3z"/>
    <path stroke="none" fill="#ffcf53" d="M6 19l3-8 3-4h4l1 10-2 2z"/>
    <path fill="#fff1a0" stroke="none" d="M10 9h3l-2 7H8z"/>
    <path fill="#ffce50" d="M3 19h22v3H3z"/>`,
    roll: `<path fill="#a55229" d="M2 14l5-5 8-4 6 1 5 5v6l-4 4-10 3H5l-4-4z"/>
    <path stroke="none" fill="#ed9c43" d="M2 15l8-7 8-2 5 2 2 5-6 5-9 3H4z"/>
    <path fill="#ffdf92" stroke="#ac5720" d="M5 12l3-3 5 2 1 5-5-3zM12 8l4-2 4 3v4l-3-3z"/>`,
    flare: `<path fill="#b84721" d="M11 26l-7-6V9l5 5L14 1l4 10 3-4 4 12-6 7z"/>
    <path stroke="none" fill="#ffa930" d="M10 24l-4-9 5 3 3-11 3 9 4-4v8l-4 4z"/>
    <path stroke="none" fill="#fff5b0" d="M10 21l4-6 4 6-4 5z"/>`,
    back: `<g transform="translate(28 0) scale(-1 1)">${boot}</g>`,
    close: boot,
    sound: `<path fill="#ffda83" d="M2 10h5l7-6v20l-7-6H2z"/>
    <path fill="none" stroke="#ffda83" stroke-width="2" d="M17 9q5 5 0 10M21 5q9 9 0 18"/>`,
    quiet: `<path fill="#cfb38e" d="M2 10h5l7-6v20l-7-6H2z"/>
    <path fill="none" stroke="#cfb38e" stroke-width="2" d="M18 10l8 8m0-8-8 8"/>`,
}
export function badge(element: HTMLElement, id: string) {
    element.querySelector('svg')?.remove()
    element.insertAdjacentHTML(
        'afterbegin',
        `<svg aria-hidden="true" viewBox="0 0 28 28"
        stroke="#261308" stroke-width="1.25" stroke-linejoin="round">${icons[id] ?? ''}</svg>`,
    )
}
