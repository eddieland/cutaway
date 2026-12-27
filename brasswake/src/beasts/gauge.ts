import './gauge.css'

// Cut through the same face for every warning. Keep the holes large enough to
// distinguish in silhouette, even when there are both a stamp and a pointer.
const marks = {
    Blade: 'M24 2 31 12 28 32H20L17 12ZM10 30H38V35H27V45H21V35H10Z',
    Bow: 'M4 5Q41 3 43 43L37 37Q33 13 11 11ZM5 4 44 43 42 45 3 6ZM5 40 33 12 36 15 8 43ZM30 9 41 6 39 18Z',
    Spark: 'M36 1 47 12 42 23 30 21 26 9ZM5 46 1 42 23 16 31 24ZM18 14 22 10 36 24 32 28Z',
    split: 'M3 5H15L23 42H12ZM45 5H33L25 42H36Z',
    closed: 'M16 5H32V42H16Z',
    rest: 'M9 3H39V8H9ZM9 40H39V45H9ZM12 9H36L26 23V26L36 39H12L22 26V23Z',
}
type Stamp = keyof typeof marks
export interface Reading {
    gap?: number
    stamp?: Stamp
    title: string
    target: string
    action: string
}

function cut(stamp: Stamp) {
    return `<svg viewBox="0 0 48 48"><path d="${marks[stamp]}"/></svg>`
}
function pointer(gap: number) {
    const x = (gap - 1) * 24
    return `<svg viewBox="0 0 72 48">
        <path d="M${x + 1} 1h22l-11 19z"/>
        <path d="M2 24h20v18H2ZM26 24h20v18H26ZM50 24h20v18H50Z" fill="#efb755"/>
        <g fill="#142e35" font-size="16" font-weight="bold" text-anchor="middle">
            <text x="12" y="39">1</text><text x="36" y="39">2</text><text x="60" y="39">3</text>
        </g></svg>`
}

export function gauge(parent: HTMLElement) {
    const face = document.createElement('div')
    face.className = 'well-gauge'
    face.hidden = true
    const plate = document.createElement('div')
    plate.setAttribute('aria-hidden', 'true')
    const caption = document.createElement('div')
    const title = document.createElement('strong')
    const target = document.createElement('b')
    const action = document.createElement('span')
    caption.append(title, target, action)
    face.append(plate, caption)
    parent.append(face)
    let last = ''
    return {
        face,
        show({ title: name, target: want, action: how, stamp, gap }: Reading) {
            const key = [stamp, gap].join()
            if (last !== key) {
                plate.innerHTML = (stamp ? cut(stamp) : '') + (gap ? pointer(gap) : '')
                last = key
            }
            title.textContent = name
            target.textContent = want
            action.textContent = how
        },
    }
}
