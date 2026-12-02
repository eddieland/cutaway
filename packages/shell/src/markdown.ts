/**
 * The small Markdown the site's written pieces use: `#` and `##` headings, paragraphs, `- ` lists, `> ` quotes,
 * and inside them `**bold**`, `_italic_`, `` `code` `` and `[links](url)`. Anything else is plain text. Parsing
 * is kept apart from the DOM so it can be tested headless; `article.ts` draws the result.
 */

export type Inline =
    | { readonly kind: 'text'; readonly text: string }
    | { readonly kind: 'strong' | 'em'; readonly children: readonly Inline[] }
    | { readonly kind: 'code'; readonly text: string }
    | { readonly kind: 'link'; readonly href: string; readonly children: readonly Inline[] }

export type Block =
    | { readonly kind: 'h1' | 'h2' | 'p'; readonly content: readonly Inline[] }
    | { readonly kind: 'list'; readonly items: readonly (readonly Inline[])[] }
    /** A quote. The pieces use one that starts with "For you" for a gap the human fills (`isGap`). */
    | { readonly kind: 'quote'; readonly content: readonly Inline[]; readonly isGap: boolean }

const INLINE = /\*\*(.+?)\*\*|_(.+?)_|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/gu

/** Inline marks, nested as far as the text nests them (bold inside a link, and so on). */
export function parseInline(text: string): Inline[] {
    const out: Inline[] = []
    let at = 0
    for (const match of text.matchAll(INLINE)) {
        const index = match.index
        // `_` inside a word is a snake_case name, not emphasis.
        if (match[2] !== undefined && /\w/u.test(text[index - 1] ?? '')) {
            continue
        }
        if (index > at) {
            out.push({ kind: 'text', text: text.slice(at, index) })
        }
        const [, strong, em, code, label, href] = match
        if (strong !== undefined) {
            out.push({ kind: 'strong', children: parseInline(strong) })
        } else if (em !== undefined) {
            out.push({ kind: 'em', children: parseInline(em) })
        } else if (code !== undefined) {
            out.push({ kind: 'code', text: code })
        } else if (label !== undefined && href !== undefined) {
            out.push({ kind: 'link', href, children: parseInline(label) })
        }
        at = index + match[0].length
    }
    if (at < text.length) {
        out.push({ kind: 'text', text: text.slice(at) })
    }
    return out
}

/** Blocks, separated by blank lines; a block's wrapped lines join with a space. */
export function parseMarkdown(source: string): Block[] {
    const blocks: Block[] = []
    for (const chunk of source.replaceAll('\r\n', '\n').split(/\n\s*\n/u)) {
        const lines = chunk
            .split('\n')
            .map((line) => line.trimEnd())
            .filter((line) => line.trim() !== '')
        const first = lines[0]
        if (first === undefined) {
            continue
        }
        if (first.startsWith('# ') || first.startsWith('## ')) {
            const level = first.startsWith('# ') ? 'h1' : 'h2'
            blocks.push({ kind: level, content: parseInline(first.replace(/^#+ /u, '')) })
            // A paragraph written straight under a heading, with no blank line, is still a paragraph.
            if (lines.length > 1) {
                blocks.push({ kind: 'p', content: parseInline(lines.slice(1).join(' ')) })
            }
        } else if (first.startsWith('- ')) {
            const items: string[] = []
            for (const line of lines) {
                if (line.startsWith('- ')) {
                    items.push(line.slice(2))
                } else {
                    items[items.length - 1] = `${items.at(-1) ?? ''} ${line.trim()}`
                }
            }
            blocks.push({ kind: 'list', items: items.map((item) => parseInline(item)) })
        } else if (first.startsWith('>')) {
            const text = lines.map((line) => line.replace(/^>\s?/u, '')).join(' ')
            blocks.push({ kind: 'quote', content: parseInline(text), isGap: /^\*\*For you\b/u.test(text) })
        } else {
            blocks.push({ kind: 'p', content: parseInline(lines.map((line) => line.trim()).join(' ')) })
        }
    }
    return blocks
}
