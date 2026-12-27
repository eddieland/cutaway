/** The notice board on the fence: what changed for a player. The build puts the words into the page (`tools/changelog.ts`). */
import { h, newDot } from './panel.ts'
import { newsSeen, setNewsSeen } from './storage.ts'

interface News {
    /** ISO 8601 in UTC, so that two compare as text. */
    at: string
    text: string
}

/** Vite writes this from the build's git (`define`). Without git it is empty, and then there is no board. */
declare const RANCH_NEWS: readonly News[]
const all = RANCH_NEWS
const newest = all[0]?.at ?? ''

/** The last look. A first visit has seen it all, so nothing is called new. */
let last = newsSeen() ?? newest
keep(last)

/** An older build in another tab does not take the time back. */
function keep(at: string): void {
    if (at > (newsSeen() ?? '')) {
        setNewsSeen(at)
    }
}

export function hasNews(): boolean {
    return newest > last
}

/** After the board was on the page. */
export function readNews(): void {
    last = newest
    keep(newest)
}

const BOARD =
    '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linejoin="round" aria-hidden="true"><path d="M3 4l18-1v12L3 16zM7 16v6M17 15v7M7 8h9M7 11.5h6"/></svg>'

/** The way to the board, or nothing when there is no news at all. */
export function newsDoor(kind: string, open: () => void): Node | false {
    if (all.length === 0) {
        return false
    }
    const door = h('button', { class: `${kind} news-door`, type: 'button', onclick: open })
    door.innerHTML = BOARD
    door.append('News on the fence', hasNews() ? newDot() : '')
    return door
}

/** One paper for each day, newest first. */
export function newsPage(back: () => void): Node[] {
    const thisYear = new Date().getFullYear()
    const papers = new Map<string, HTMLElement[]>()
    for (const { at, text } of all) {
        const made = new Date(at)
        const year = made.getFullYear() === thisYear ? {} : { year: 'numeric' as const }
        const day = made.toLocaleDateString('en-US', { month: 'long', day: 'numeric', ...year })
        papers.set(day, [...(papers.get(day) ?? []), h('li', {}, last < at && h('b', {}, 'New '), text)])
    }
    return [
        h(
            'div',
            { class: 'head' },
            h('h2', {}, 'News on the fence'),
            h('button', { class: 'main', type: 'button', onclick: back }, 'Back'),
        ),
        ...[...papers].map(([day, lines]) => h('section', { class: 'paper' }, h('h3', {}, day), h('ul', {}, ...lines))),
    ]
}
