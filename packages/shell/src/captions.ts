import type { Lesson } from '@cutaway/core'

import { el } from './dom.ts'

export interface Captions {
    /** Refresh the gate state. Cheap; call a few times a second. */
    update: () => void
    setVisible: (visible: boolean) => void
    dispose: () => void
}

/** The caption bar: one line of text, the step count, and back and next. */
export function createCaptions(root: HTMLElement, lesson: Lesson): Captions {
    const bar = el('div', 'cw-captions')
    const text = el('p', 'cw-caption-text')
    text.setAttribute('aria-live', 'polite')
    const hint = el('p', 'cw-caption-hint')
    const nav = el('div', 'cw-caption-nav')
    const prev = el('button', 'cw-caption-button', '‹')
    prev.type = 'button'
    prev.setAttribute('aria-label', 'Previous caption')
    const count = el('span', 'cw-caption-count')
    const next = el('button', 'cw-caption-button', '›')
    next.type = 'button'
    next.setAttribute('aria-label', 'Next caption')
    nav.append(prev, count, next)
    const body = el('div', 'cw-caption-body')
    body.append(text, hint)
    bar.append(body, nav)
    root.append(bar)

    const render = (): void => {
        const step = lesson.current()
        bar.hidden = step === undefined
        if (step === undefined) {
            return
        }
        text.textContent = step.caption
        count.textContent = `${lesson.index + 1} / ${lesson.steps.length}`
        prev.disabled = lesson.index === 0
        updateGate()
    }
    const updateGate = (): void => {
        const step = lesson.current()
        const gate = step?.gate
        const locked = gate !== undefined && !lesson.gateOpen()
        hint.textContent = locked ? gate.hint : ''
        hint.hidden = !locked
        next.disabled = !lesson.canGoNext()
        bar.classList.toggle('is-gated', locked)
    }

    prev.addEventListener('click', () => {
        lesson.prev()
    })
    next.addEventListener('click', () => {
        lesson.next()
    })
    const unsubscribe = lesson.changed.on(render)
    render()

    return {
        update: updateGate,
        setVisible(visible) {
            bar.classList.toggle('is-hidden', !visible)
        },
        dispose() {
            unsubscribe()
            bar.remove()
        },
    }
}
