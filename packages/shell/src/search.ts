/**
 * Gallery search. Every word of the query must appear in a card's text, in any order, ignoring
 * case, accents and punctuation, so "frustum cull" finds E02 and "xray" finds "Hello, X-ray".
 * A word of three letters or more also matches the initials of consecutive words, because the
 * catalogue writes "Level of detail" and a learner types "LOD".
 */

/** Shortest query word that is also tried as initials. Shorter ones match too much by chance. */
const MIN_INITIALS = 3

export interface SearchText {
    /** Lower case, no accents, no punctuation, single spaces. */
    readonly text: string
    /** The first letter of each word in `text`, in order. */
    readonly initials: string
}

/** Lower case, accents dropped, punctuation removed (so "X-ray" is "xray"), whitespace collapsed. */
export function normalizeForSearch(text: string): string {
    return text
        .normalize('NFKD')
        .toLowerCase()
        .replaceAll(/\p{M}/gu, '')
        .replaceAll(/[^\p{L}\p{N}\s]/gu, '')
        .replaceAll(/\s+/gu, ' ')
        .trim()
}

/** Prepare a card's text once, so each keystroke only compares strings. */
export function prepareSearchText(...parts: readonly string[]): SearchText {
    const text = normalizeForSearch(parts.join(' '))
    let initials = ''
    for (const word of text.split(' ')) {
        initials += word.charAt(0)
    }
    return { text, initials }
}

/** The query as normalized words. No words means everything matches. */
export function queryWords(query: string): readonly string[] {
    const text = normalizeForSearch(query)
    return text === '' ? [] : text.split(' ')
}

export function matchesSearch(target: SearchText, words: readonly string[]): boolean {
    for (const word of words) {
        const found = target.text.includes(word) || (word.length >= MIN_INITIALS && target.initials.includes(word))
        if (!found) {
            return false
        }
    }
    return true
}
