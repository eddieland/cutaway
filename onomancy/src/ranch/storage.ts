/** The save, in and out of `localStorage`. A key never changes: it holds somebody's farm. */
import type { Content } from '@content/schema/index.ts'
import type { Session } from '@portal/index.ts'
import { fromSave, parseSave, refused, toSave } from '@portal/index.ts'

const KEY = 'onomancy.ranch.save'
/** The save of the page that stood here before the ranch (ADR 0021). The format is the same. It is read, never written. */
const OLDER = 'onomancy.save'
/** The last save that this version could not read. It is kept, because it was somebody's farm. */
const UNREAD = 'onomancy.ranch.unread'
const QUIET = 'onomancy.ranch.quiet'
/** What the rancher has explained, and what the player called her book. Neither is part of a farm. */
const KNOWN = 'onomancy.ranch.known'
const TITLE = 'onomancy.ranch.book'
/** When the newest change on the notice board was made, at the last look (`news.ts`). */
const NEWS = 'onomancy.ranch.news'
const ALBUM = 'onomancy.ranch.album'

function write(key: string, value: string): boolean {
    try {
        localStorage.setItem(key, value)
        return true
    } catch {
        return false
    }
}

function read(key: string): string | null {
    try {
        return localStorage.getItem(key)
    } catch {
        return null
    }
}

/** False when the browser keeps nothing. The farm then continues in memory. The oldest prints go before the farm does. */
export function store(session: Session): boolean {
    const save = JSON.stringify(toSave(session))
    while (!write(KEY, save)) {
        const list = readAlbum()
        if (!Array.isArray(list) || list.length === 0 || !writeAlbum(list.slice(0, -1))) {
            return false
        }
    }
    return true
}

/** The farm, or nothing, or word that there was a farm here that cannot be read. */
export function restore(content: Content): Session | 'nothing' | 'unreadable' {
    const own = read(KEY)
    const raw = own ?? read(OLDER)
    if (raw === null) {
        return 'nothing'
    }
    try {
        const save = parseSave(JSON.parse(raw))
        if (!refused(save)) {
            return fromSave(save, content).session
        }
    } catch {
        // The same answer as a refusal.
    }
    if (own !== null) {
        write(UNREAD, own)
    }
    return 'unreadable'
}

/** Another tab played on. This one would write an older farm over it, so it starts again from the newer one. */
export function followOtherTabs(): void {
    addEventListener('storage', (event) => {
        if (event.key === KEY || event.key === KNOWN) {
            location.reload()
        }
    })
}

export function isQuiet(): boolean {
    return read(QUIET) === 'yes'
}

export function setQuiet(quiet: boolean): void {
    write(QUIET, quiet ? 'yes' : 'no')
}

/** The list, or `null` when the rancher has never met this player. A torn list is a list: nobody starts over. */
export function readKnown(): string[] | null {
    const raw = read(KNOWN)
    if (raw === null) {
        return null
    }
    try {
        const list: unknown = JSON.parse(raw)
        return Array.isArray(list) ? list.filter((id) => typeof id === 'string') : []
    } catch {
        return []
    }
}

export function writeKnown(list: readonly string[]): void {
    write(KNOWN, JSON.stringify(list))
}

/** The empty text until the player has named it. */
export function bookTitle(): string {
    return read(TITLE) ?? ''
}

export function nameBook(title: string): void {
    write(TITLE, title)
}

export function newsSeen(): string | null {
    return read(NEWS)
}

export function setNewsSeen(at: string): void {
    write(NEWS, at)
}

/** Whatever is there. `album.ts` checks it. */
export function readAlbum(): unknown {
    try {
        return JSON.parse(read(ALBUM) ?? '[]')
    } catch {
        return []
    }
}

/** False when it does not fit. */
export function writeAlbum(list: readonly unknown[]): boolean {
    return write(ALBUM, JSON.stringify(list))
}

/** The one clock read that the game depends on. The session records the seed, so every later state is a replay. */
export function drawSeed(): number {
    const query = new URLSearchParams(location.search)
    const named = query.get('seed')
    if (named !== null || query.has('keyword')) {
        // An address names one creature. The next word draws a seed of its own.
        query.delete('seed')
        query.delete('keyword')
        history.replaceState(null, '', `${location.pathname}${query.size > 0 ? `?${query.toString()}` : ''}`)
    }
    return named !== null && Number.isSafeInteger(Number(named)) ? Number(named) : Date.now() >>> 0
}
