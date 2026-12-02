import { el } from './dom.ts'
import { parseMarkdown } from './markdown.ts'
import type { Inline } from './markdown.ts'

export interface ArticleOptions {
    /** The piece, in the Markdown `markdown.ts` reads. */
    readonly markdown: string
    /** "Draft" until the human has edited it; shown above the title. */
    readonly status: string
    /** The wing it belongs to, for the line above the title. */
    readonly wing: string
    onBack: () => void
    /** Open an exhibit the piece links to (`?x=<id>`). */
    onOpen: (id: string) => void
}

export interface Article {
    dispose: () => void
}

/** A written piece, as a page of its own: a way back, a status, and the text. */
export function createArticle(root: HTMLElement, options: ArticleOptions): Article {
    const page = el('main', 'cw-article')
    const bar = el('nav', 'cw-article-bar')
    const back = el('a', 'cw-article-back', 'All exhibits')
    back.href = './'
    back.addEventListener('click', (event) => {
        event.preventDefault()
        options.onBack()
    })
    bar.append(back)

    const body = el('article', 'cw-article-body')
    body.append(el('p', 'cw-article-kicker', `${options.wing} · ${options.status}`))
    for (const block of parseMarkdown(options.markdown)) {
        if (block.kind === 'list') {
            const list = el('ul')
            for (const item of block.items) {
                const li = el('li')
                li.append(...inlines(item, options))
                list.append(li)
            }
            body.append(list)
        } else if (block.kind === 'quote') {
            const quote = el('blockquote', block.isGap ? 'cw-gap' : '')
            const p = el('p')
            p.append(...inlines(block.content, options))
            quote.append(p)
            body.append(quote)
        } else {
            const node = el(block.kind)
            node.append(...inlines(block.content, options))
            body.append(node)
        }
    }
    page.append(bar, body)
    root.append(page)
    window.scrollTo(0, 0)
    return {
        dispose() {
            page.remove()
        },
    }
}

function inlines(content: readonly Inline[], options: ArticleOptions): Node[] {
    const out: Node[] = []
    for (const span of content) {
        if (span.kind === 'text') {
            out.push(document.createTextNode(span.text))
        } else if (span.kind === 'code') {
            out.push(el('code', '', span.text))
        } else if (span.kind === 'link') {
            const anchor = el('a')
            anchor.href = span.href
            anchor.append(...inlines(span.children, options))
            const exhibit = /^\?x=([\w-]+)$/u.exec(span.href)?.[1]
            if (exhibit === undefined) {
                anchor.target = '_blank'
                anchor.rel = 'noopener'
            } else {
                anchor.addEventListener('click', (event) => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey) {
                        return
                    }
                    event.preventDefault()
                    options.onOpen(exhibit)
                })
            }
            out.push(anchor)
        } else {
            const node = el(span.kind === 'strong' ? 'strong' : 'em')
            node.append(...inlines(span.children, options))
            out.push(node)
        }
    }
    return out
}
