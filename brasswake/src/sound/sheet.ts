// Side elevation of ticks 1–5, Bow Pure against the Malt rook. Keep the same horizontal scale as the PCM.
const poses = [
    ['Close', 'Bow ready'],
    ['Lift', 'Hit 10'],
    ['Answer', 'Hit 11 · take 3'],
    ['Dodge', 'Peck misses'],
    ['Rest', '2 HP left'],
] as const
export function pictures() {
    return poses
        .map(([label, detail], i) => {
            const lift = i === 1 || i === 2
            const reach = i === 2 || i === 3
            const shot = i === 1 || i === 2
            return `<div><svg aria-hidden="true" viewBox="0 0 160 102">
        <path stroke="#628a89" stroke-width="2" d="M0 88h160M20 92h28m27 0h9m40 0h22"/>
        <g transform="translate(${i === 3 ? -10 : 0} 0)" fill="#f1bc68">
        <circle cx="33" cy="34" r="9"/>
        <path d="M24 44h17l9 23H20zM28 65h7l-7 22h-9zm4 0h9l9 22h-9z"/>
        <path d="M36 49l19-4 1 6-21 4z"/>
        <path fill="none" stroke="#ffdf91" stroke-width="2" d="M48 28q21 21 0 40l${shot ? 0 : -12}-20z"/>
        </g>
        <g transform="translate(${reach ? -27 : i === 0 ? 12 : 0} ${lift ? -9 : 0})" fill="#73b7af">
        <path d="M105 62q7-24 35-3l10-6q-7 24-38 20zM115 72h5v14h-11v-3h6zM127 72h5v14h-11v-3h6z"/>
        <circle cx="108" cy="49" r="12"/>
        <path fill="#e4884b" d="m98 47-17 9 19 1z"/>
        <path fill="#366970" d="M116 61q8 -13 21 0l8 7z" transform="rotate(${lift ? -68 : 0} 116 61)"/>
        <circle cx="104" cy="47" r="2" fill="#101f26"/></g>
        ${shot ? '<path stroke="#f3b65d" stroke-width="2" d="M55 48h23l-6-4m6 4-6 4"/>' : ''}
        ${i === 2 ? '<path fill="#ffde85" d="M68 32q6-6 6-13a5 5 0 0 1 10 0q0 7 6 13zM76 35h6l-3 4z"/>' : ''}
        </svg><strong>${label}</strong><span>${detail}</span></div>`
        })
        .join('')
}
