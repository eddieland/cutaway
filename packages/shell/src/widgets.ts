import { el, setText } from './dom.ts'

/** A scrolling strip of frame times with the streaming work stacked in colour. */
export interface Seismograph {
    /**
     * One frame. `parts` are the costs to stack from the bottom, in the order of the colours
     * given at creation; `flag` marks the frame as a hitch.
     */
    push: (frameMs: number, parts: ArrayLike<number>, flag: boolean) => void
    /** Height the widget takes up right now, in CSS pixels. 0 while hidden. */
    heightPx: () => number
    dispose: () => void
}

export interface SeismographOptions {
    /** Legend text and CSS colour for each stacked part. */
    readonly parts: readonly { readonly label: string; readonly color: string }[]
    /** The frame budget line, in ms. */
    readonly budgetMs: number
}

const SEISMO_H = 44
/** Full height of the strip, in ms. */
const SEISMO_RANGE_MS = 50
const COLUMN_PX = 2

/** The seismograph: every frame is a column, and a hitch is a spike with a red cap. */
export function createSeismograph(root: HTMLElement, options: SeismographOptions): Seismograph {
    const box = el('div', 'cw-seismo')
    const canvas = el('canvas', 'cw-seismo-strip')
    const legend = el('div', 'cw-seismo-legend')
    for (const part of options.parts) {
        const item = el('span', 'cw-seismo-key', part.label)
        item.style.setProperty('--key', part.color)
        legend.append(item)
    }
    const other = el('span', 'cw-seismo-key', 'everything else')
    other.style.setProperty('--key', '#3a4660')
    legend.append(other)
    box.append(canvas, legend)
    root.append(box)
    const scale = Math.min(2, globalThis.devicePixelRatio || 1)
    const context = canvas.getContext('2d')
    let sized = 0

    return {
        push(frameMs, parts, flag) {
            if (context === null) {
                return
            }
            // Size the backing store to the element once it has a width (and again if it changes).
            const width = Math.round(canvas.clientWidth * scale)
            if (width !== sized && width > 0) {
                sized = width
                canvas.width = width
                canvas.height = SEISMO_H * scale
            }
            const w = canvas.width
            const h = canvas.height
            const step = COLUMN_PX * scale
            // Scroll: copy the strip onto itself one column to the left, then draw the new column.
            context.drawImage(canvas, -step, 0)
            context.clearRect(w - step, 0, step, h)
            const toPx = h / SEISMO_RANGE_MS
            context.fillStyle = '#3a4660'
            const totalH = Math.min(h, frameMs * toPx)
            context.fillRect(w - step, h - totalH, step, totalH)
            let y = h
            for (let i = 0; i < options.parts.length; i++) {
                const partH = Math.min(y, (parts[i] ?? 0) * toPx)
                if (partH <= 0) {
                    continue
                }
                context.fillStyle = options.parts[i]?.color ?? '#fff'
                context.fillRect(w - step, y - partH, step, partH)
                y -= partH
            }
            if (flag) {
                context.fillStyle = '#ff4d5e'
                context.fillRect(w - step, 0, step, 4 * scale)
            }
            // The budget line, redrawn per column so it survives the scroll.
            context.fillStyle = 'rgba(255,255,255,0.5)'
            context.fillRect(w - step, h - options.budgetMs * toPx, step / 2, scale)
        },
        heightPx: () => box.offsetHeight,
        dispose() {
            box.remove()
        },
    }
}

export interface BarPart {
    readonly label: string
    readonly color: string
    value: number
}

/** One frame replayed as a stacked bar, with a way to step between frames. */
export interface BarCard {
    /** Show these parts. `position` is something like "flag 3 of 7". */
    show: (title: string, position: string, parts: readonly BarPart[]) => void
    hide: () => void
    /** Height the widget takes up right now, in CSS pixels. 0 while hidden. */
    heightPx: () => number
    dispose: () => void
}

export interface BarCardOptions {
    /** Called with -1 or +1 when the viewer steps to the previous or next entry. */
    onStep: (delta: number) => void
    onClose: () => void
}

export function createBarCard(root: HTMLElement, options: BarCardOptions): BarCard {
    const card = el('div', 'cw-barcard')
    const head = el('div', 'cw-barcard-head')
    const title = el('div', 'cw-barcard-title')
    const position = el('span', 'cw-barcard-position')
    const prev = el('button', 'cw-caption-button', '‹')
    const next = el('button', 'cw-caption-button', '›')
    const close = el('button', 'cw-caption-button', '×')
    prev.type = next.type = close.type = 'button'
    prev.setAttribute('aria-label', 'Previous hitch')
    next.setAttribute('aria-label', 'Next hitch')
    close.setAttribute('aria-label', 'Close')
    prev.addEventListener('click', () => options.onStep(-1))
    next.addEventListener('click', () => options.onStep(1))
    close.addEventListener('click', () => options.onClose())
    head.append(title, position, prev, next, close)
    const bar = el('div', 'cw-barcard-bar')
    const legend = el('dl', 'cw-barcard-legend')
    card.append(head, bar, legend)
    card.hidden = true
    root.append(card)
    let shown = false
    const segments: HTMLElement[] = []
    const values: HTMLElement[] = []

    return {
        show(text, where, parts) {
            shown = true
            card.hidden = false
            setText(title, text)
            setText(position, where)
            let total = 0
            for (const part of parts) {
                total += part.value
            }
            parts.forEach((part, i) => {
                let segment = segments[i]
                let value = values[i]
                if (segment === undefined || value === undefined) {
                    segment = el('div', 'cw-barcard-segment')
                    segment.style.background = part.color
                    bar.append(segment)
                    segments[i] = segment
                    const term = el('dt', '', part.label)
                    term.style.setProperty('--key', part.color)
                    value = el('dd')
                    legend.append(term, value)
                    values[i] = value
                }
                segment.style.flexGrow = String(total === 0 ? 0 : part.value / total)
                setText(value, `${part.value.toFixed(1)} ms`)
            })
        },
        hide() {
            shown = false
            card.hidden = true
        },
        heightPx: () => (shown ? card.offsetHeight : 0),
        dispose() {
            card.remove()
        },
    }
}

/** A guided tour's chapter: where we are, a line of commentary, and the exhibit that taught it (E40). */
export interface ChapterCard {
    /** `position` is something like "3 of 7"; `href` and `linkText` name the exhibit to open. */
    show: (title: string, position: string, line: string, href: string, linkText: string) => void
    hide: () => void
    /** Height the widget takes up right now, in CSS pixels. 0 while hidden. */
    heightPx: () => number
    dispose: () => void
}

export interface ChapterCardOptions {
    /** Called with -1 or +1 when the viewer steps to the previous or next chapter. */
    onStep: (delta: number) => void
}

export function createChapterCard(root: HTMLElement, options: ChapterCardOptions): ChapterCard {
    const card = el('div', 'cw-barcard cw-chapter')
    const head = el('div', 'cw-barcard-head')
    const title = el('div', 'cw-barcard-title')
    const position = el('span', 'cw-barcard-position')
    const prev = el('button', 'cw-caption-button', '‹')
    const next = el('button', 'cw-caption-button', '›')
    prev.type = next.type = 'button'
    prev.setAttribute('aria-label', 'Previous chapter')
    next.setAttribute('aria-label', 'Next chapter')
    prev.addEventListener('click', () => options.onStep(-1))
    next.addEventListener('click', () => options.onStep(1))
    head.append(title, position, prev, next)
    const line = el('p', 'cw-chapter-line')
    const link = el('a', 'cw-chapter-link')
    card.append(head, line, link)
    card.hidden = true
    root.append(card)
    let shown = false
    return {
        show(text, where, commentary, href, linkText) {
            shown = true
            card.hidden = false
            setText(title, text)
            setText(position, where)
            setText(line, commentary)
            if (link.getAttribute('href') !== href) {
                link.href = href
            }
            setText(link, linkText)
        },
        hide() {
            shown = false
            card.hidden = true
        },
        heightPx: () => (shown ? card.offsetHeight : 0),
        dispose() {
            card.remove()
        },
    }
}
