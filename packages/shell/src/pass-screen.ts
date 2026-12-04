import { copyText } from './chrome.ts'
import { el, setText } from './dom.ts'

export interface PassScreenOptions {
    readonly title: string
    /** What is about to happen, a paragraph each. */
    readonly intro: readonly string[]
    /** The device's name as first guessed. The viewer may correct it before starting. */
    readonly label: string
    onStart: (label: string) => void
    /** A run that was saved before the page was last closed, if there is one. */
    readonly previous?: { readonly caption: string; onShow: () => void }
}

export interface PassSummary {
    readonly title: string
    /** One line per finding. The tone picks the mark beside it. */
    readonly lines: readonly { readonly text: string; readonly tone: 'ok' | 'warn' | 'bad' }[]
    readonly head: readonly string[]
    readonly rows: readonly (readonly string[])[]
    readonly markdown: string
}

/** A guided step's card: a few words over the running exhibit, and buttons a thumb can hit. */
export interface PassPrompt {
    /** The small tag above the title, such as "Spike SW3 · 1 of 3". */
    readonly tag: string
    readonly title: string
    readonly text: string
    readonly choices: readonly string[]
}

export interface PassScreen {
    /**
     * Show a card at the top of the screen, clear of the virtual stick, and resolve with the choice tapped. The
     * exhibit underneath stays live and takes every touch that misses the card.
     */
    ask: (prompt: PassPrompt) => Promise<string>
    /** While running: one line of status and how far along the pass is, 0..1. */
    setStatus: (text: string, fraction: number) => void
    showSummary: (summary: PassSummary) => void
    dispose: () => void
}

const TONE_MARK = { ok: '✓', warn: '!', bad: '✕' } as const

/**
 * The device pass's three faces: a start card with one button, a status strip over the canvas while exhibits
 * run, and a summary with the Markdown to paste. Built for a phone held in one hand and then put down.
 */
export function createPassScreen(root: HTMLElement, options: PassScreenOptions): PassScreen {
    const wrap = el('div', 'cw-pass')
    const card = el('div', 'cw-pass-card')
    card.append(el('div', 'cw-capability-tag', 'Device pass'), el('h2', '', options.title))
    for (const text of options.intro) {
        card.append(el('p', 'cw-pass-line', text))
    }
    const field = el('label', 'cw-pass-field')
    const input = el('input', 'cw-pass-input')
    input.type = 'text'
    input.value = options.label
    input.autocomplete = 'off'
    field.append(el('span', '', 'Device name, as it should appear in the notes'), input)
    const start = el('button', 'cw-pill is-on cw-pass-start', 'Start')
    start.type = 'button'
    card.append(field, start)
    if (options.previous !== undefined) {
        const { previous } = options
        const show = el('button', 'cw-pill', previous.caption)
        show.type = 'button'
        show.addEventListener('click', () => previous.onShow())
        card.append(show)
    }
    wrap.append(card)

    const strip = el('div', 'cw-pass-strip')
    const stripText = el('div', 'cw-pass-strip-text')
    const bar = el('div', 'cw-pass-bar')
    const barFill = el('div', 'cw-pass-bar-fill')
    bar.append(barFill)
    strip.append(stripText, bar)
    strip.hidden = true
    root.append(wrap, strip)

    start.addEventListener('click', () => {
        wrap.hidden = true
        strip.hidden = false
        options.onStart(input.value.trim() || options.label)
    })

    const prompt = el('div', 'cw-pass-ask')
    prompt.hidden = true
    root.append(prompt)

    return {
        ask(question) {
            wrap.hidden = true
            // The strip would lie over the exhibit's own controls, which a guided step uses.
            strip.hidden = true
            const buttons = el('div', 'cw-pass-ask-choices')
            prompt.replaceChildren(
                el('div', 'cw-capability-tag', question.tag),
                el('h3', '', question.title),
                el('p', 'cw-pass-line', question.text),
                buttons,
            )
            prompt.hidden = false
            return new Promise((resolve) => {
                for (const choice of question.choices) {
                    const button = el('button', 'cw-pill is-on cw-pass-choice', choice)
                    button.type = 'button'
                    button.addEventListener('click', () => {
                        prompt.hidden = true
                        resolve(choice)
                    })
                    buttons.append(button)
                }
            })
        },
        setStatus(text, fraction) {
            wrap.hidden = true
            strip.hidden = false
            setText(stripText, text)
            barFill.style.width = `${Math.round(Math.min(1, Math.max(0, fraction)) * 100)}%`
        },
        showSummary(summary) {
            strip.hidden = true
            wrap.hidden = false
            wrap.classList.add('is-summary')
            card.replaceChildren(el('div', 'cw-capability-tag', 'Device pass'), el('h2', '', summary.title))
            for (const line of summary.lines) {
                const row = el('p', `cw-pass-line is-${line.tone}`)
                row.append(el('span', 'cw-pass-mark', TONE_MARK[line.tone]), el('span', '', line.text))
                card.append(row)
            }
            const copy = el('button', 'cw-pill is-on cw-pass-start', 'Copy as Markdown')
            copy.type = 'button'
            const text = el('textarea', 'cw-pass-markdown')
            text.readOnly = true
            text.value = summary.markdown
            const copyNow = async (): Promise<void> => {
                const ok = await copyText(summary.markdown)
                if (!ok) {
                    // No clipboard permission: leave the text selected, ready for the system's own Copy.
                    text.focus()
                    text.select()
                }
                copy.textContent = ok ? 'Copied' : 'Selected below: copy it by hand'
            }
            copy.addEventListener('click', () => void copyNow())
            const table = el('table', 'cw-pass-table')
            const head = el('tr')
            for (const cell of summary.head) {
                head.append(el('th', '', cell))
            }
            table.append(head)
            for (const cells of summary.rows) {
                const row = el('tr')
                for (const cell of cells) {
                    row.append(el('td', '', cell))
                }
                table.append(row)
            }
            const scroller = el('div', 'cw-pass-scroll')
            scroller.append(table)
            card.append(copy, scroller, text)
        },
        dispose() {
            wrap.remove()
            strip.remove()
            prompt.remove()
        },
    }
}
