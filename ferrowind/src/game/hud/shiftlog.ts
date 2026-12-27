// The shift log: what changed for a player, on a clipboard hung in the corner of the title and pause menus, where the
// build is stamped. The menu opens its panel like the others (menu.ts). The words are in the page already, written
// there by the build (tools/changelog.ts), and the panel is filled when it is first opened. A gold dot says something
// is newer than the last look; a first visit has none.

import { el } from './style.ts'

export type Change = {
    /** When it was made, ISO 8601 in UTC, so two compare as text. */
    at: string
    text: string
}

export type ShiftLog = {
    button: HTMLButtonElement
    panel: HTMLElement
    /** The page in the panel that scrolls: takes the focus as it opens. */
    list: HTMLElement
    /** Fill the panel, and take the dot off: call as it opens. */
    open(): void
}

/** Set by tools/build.ts. */
declare const __SHIFT_LOG__: Change[]

const STORAGE_KEY = 'ferrowind.shiftlog'

const CLIPBOARD =
    '<svg viewBox="0 0 20 24" width="20" height="24" fill="none" stroke="currentColor" stroke-width="2" ' +
    'aria-hidden="true"><path d="M6 4H2v18h16V4h-4M6 2h8v4H6ZM6 11h8M6 15h8M6 19h5"/></svg>'

function read(): string | null {
    try {
        return globalThis.localStorage.getItem(STORAGE_KEY)
    } catch {
        // A sandboxed frame or a private window: nothing is remembered, so nothing is called new.
        return null
    }
}

function write(at: string): void {
    try {
        globalThis.localStorage.setItem(STORAGE_KEY, at)
    } catch {
        // As above.
    }
}

/** Null when the build had no log: then there is nothing to open. */
export function createShiftLog(): ShiftLog | null {
    const changes = typeof __SHIFT_LOG__ === 'undefined' ? [] : __SHIFT_LOG__
    if (changes.length === 0) return null
    const newest = changes[0].at
    let seen = read() ?? newest
    write(seen)

    const button = el('button', 'fw-log-open')
    button.type = 'button'
    button.innerHTML = CLIPBOARD
    button.appendChild(el('span', '', 'Shift log'))
    const dot = el('i', 'fw-log-dot')
    dot.setAttribute('role', 'img')
    dot.setAttribute('aria-label', 'something new')
    dot.hidden = newest <= seen
    button.appendChild(dot)

    const panel = el('div', 'fw-panel fw-log')
    panel.hidden = true
    panel.setAttribute('data-interactive', '')
    panel.appendChild(el('h2', '', 'Shift log'))
    const list = el('div', 'fw-log-list')
    // It may scroll, so the keyboard has to be able to reach it.
    list.tabIndex = 0
    list.setAttribute('role', 'region')
    list.setAttribute('aria-label', 'What changed')
    panel.appendChild(list)

    function open(): void {
        list.textContent = ''
        const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
        const oldDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        const year = new Date().getFullYear()
        let last = ''
        let entries = el('ul', '')
        for (const change of changes) {
            const date = new Date(change.at)
            const on = (date.getFullYear() === year ? day : oldDay).format(date)
            if (on !== last) {
                list.appendChild(el('h3', '', on))
                entries = el('ul', '')
                list.appendChild(entries)
                last = on
            }
            const entry = el('li', '')
            if (change.at > seen) entry.appendChild(el('b', '', 'New '))
            entry.appendChild(document.createTextNode(change.text))
            entries.appendChild(entry)
        }
        seen = newest
        write(newest)
        dot.hidden = true
    }

    return { button, panel, list, open }
}
