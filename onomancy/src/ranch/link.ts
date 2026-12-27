/**
 * A farm in the address of the page. It stands after the `#`, and a browser never sends that part to a server
 * (ADR 0020).
 */
import type { Content } from '@content/schema/index.ts'
import type { Session } from '@portal/index.ts'
import { fromLink, toLink } from '@portal/index.ts'

/** What follows the text of the farm is not part of it: a chat can add a mark of its own. */
const VISIT = /^#visit=([\da-z-]*)/iu

/** False for the page as one file on a disk. Its address opens nothing for anybody else. */
export function canSend(): boolean {
    return location.protocol.startsWith('http')
}

/** The front page has two addresses, `/` and `/index.html`. A link has the short one. */
export function linkTo(session: Session): string {
    return `${location.origin}${location.pathname.replace(/index\.html$/u, '')}#visit=${toLink(session)}`
}

/** The farm that the page was opened with, or nothing, or word that the link leads nowhere. */
export function visited(content: Content): Session | 'nothing' | 'unreadable' {
    const [, text] = VISIT.exec(location.hash) ?? []
    return text === undefined ? 'nothing' : (fromLink(text, content) ?? 'unreadable')
}

/** The word of an address that the plain page wrote: it named a creature by its seed and its keyword (ADR 0021). */
export function wordInAddress(): string {
    return new URLSearchParams(location.search).get('keyword') ?? ''
}

/** The page is the player's own again, also after a reload. */
export function leaveVisit(): void {
    history.replaceState(null, '', `${location.pathname}${location.search}`)
}

/** A link that is opened in a tab with the ranch in it changes only the end of the address, and loads nothing. */
export function followLinks(): void {
    addEventListener('hashchange', () => {
        if (VISIT.test(location.hash)) {
            location.reload()
        }
    })
}
