/**
 * What changed for a player: the words on the ranch's notice board (`src/ranch/news.ts`), read when the site is built.
 *
 * The words are the titles of the pull requests merged to main, from git. The page is for players. It therefore gets a
 * time and a line of text, and nothing else. A title that names a person or holds a link or a hash stays off the page.
 *
 * Vercel clones only the last ten commits. `changelog.json` therefore records the older ones by the number of the pull
 * request: when it merged, and what to say. `null` leaves it out. An entry there also replaces a title that does not
 * speak to a player. Such an entry needs no `at` before its pull request merges. `pnpm changelog` adds what the file
 * does not have yet.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export interface News {
    /** When it merged, ISO 8601 in UTC, so that two compare as text. */
    at: string
    text: string
}

/** `changelog.json`: the number of a pull request, when it merged, and what to say of it. */
export type ChangeRecord = Record<string, { at?: string; say: string | null }>

export interface Merged {
    pr: string
    at: string
    title: string
}

export const RECORD = join(import.meta.dirname, 'changelog.json')

/** Work that a player never sees, by the first words of its title. */
const UNSEEN =
    /^(?:bump (?:\S+ (?:from|to)|the \S+ group)|merge (?:branch|pull)|revert "|initial commit|add (?:an )?(?:adr|openspec)|propose|sync and archive|archive|implement|refactor)\b/iu
/** A prefix that names the kind of a change. The words after it say it better. Any other prefix keeps a title off the page. */
const KIND = /^(?:feat|feature|fix|perf|ui)(?:\([^)]*\))?!?:\s*/iu
const PREFIX = /^[\w-]+(?:\([^)]*\))?!?:/u
/** What a public page must not hold. It is a net and not a promise, because no pattern knows every name. A real name, an address, a link, a number of a pull request, or a hash. */
const PRIVATE =
    /\b(?:eddie\w*|edward|jones|claude|github|gh-\d+)\b|@|:\/\/|\w\.(?:app|com|dev|io|land|net|org)\b|#\d|\b[0-9a-f]{7,40}\b/iu

export function isPublic(text: string): boolean {
    return !PRIVATE.test(text)
}

/** The title of a pull request as a player reads it, or `null` when it is not for a player. */
export function wordsOf(title: string): string | null {
    const bare = title.replace(/(?:\s*\(#\d+\))+$/u, '').trim()
    const words = bare.replace(KIND, '').trim()
    return UNSEEN.test(bare) || PREFIX.test(words) || words === '' || !isPublic(words)
        ? null
        : words.charAt(0).toUpperCase() + words.slice(1)
}

/** The pull requests in `git log --format=%cI%x1f%s`. The title of a squash merge ends in its number. */
export function mergedIn(log: string): Merged[] {
    return log.split('\n').flatMap((line) => {
        const [at = '', title = ''] = line.split('\u001F')
        const pr = /\(#(\d+)\)$/u.exec(title)?.[1]
        return pr === undefined ? [] : [{ pr, at: new Date(at).toISOString(), title }]
    })
}

/** Nothing when there is no git or no repository. */
export function mergedInGit(): Merged[] {
    try {
        return mergedIn(
            execFileSync('git', ['log', '--no-merges', '--format=%cI%x1f%s'], {
                cwd: import.meta.dirname,
                encoding: 'utf8',
                timeout: 10_000,
                stdio: ['ignore', 'pipe', 'ignore'],
            }),
        )
    } catch {
        return []
    }
}

/**
 * How many merges `changelog.json` may lack. A build on Vercel sees ten commits, so main fails at ten, before a line
 * is lost. A pull request may lack five. The rest is room for what merges after its check, and for the merge itself.
 * `ref` is `GITHUB_REF`. It is absent outside CI, and the limit is then the one of a pull request.
 */
export function allowedBehind(ref: string | undefined): number {
    return ref === 'refs/heads/main' ? 9 : 5
}

export function readRecord(): ChangeRecord {
    return JSON.parse(readFileSync(RECORD, 'utf8')) as ChangeRecord
}

/** Every change for a player, newest first. */
export function newsFrom(merged: readonly Merged[], record: ChangeRecord): News[] {
    const all = new Map<string, { at: string | undefined; say: string | null }>()
    for (const [pr, { at, say }] of Object.entries(record)) {
        all.set(pr, { at, say })
    }
    for (const { pr, at, title } of merged) {
        const own = record[pr]
        all.set(pr, { at, say: own === undefined ? wordsOf(title) : own.say })
    }
    return [...all.values()]
        .flatMap(({ at, say }) => (at === undefined || say === null || !isPublic(say) ? [] : [{ at, text: say }]))
        .toSorted((a, b) => Date.parse(b.at) - Date.parse(a.at))
}

/** For `define` in the Vite configs. A build without git has no news, and then the page has no board. */
export function newsForThePage(): { RANCH_NEWS: string } {
    const record = readRecord()
    const merged = mergedInGit()
    return { RANCH_NEWS: JSON.stringify(merged.length === 0 ? [] : newsFrom(merged, record)) }
}
