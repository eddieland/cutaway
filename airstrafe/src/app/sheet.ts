import { make, makeIconButton } from './dom.ts'

export interface Sheet {
    body: HTMLElement
    /** Stays in sight below what scrolls. */
    foot: HTMLElement
    root: HTMLDialogElement
    title: (text: string) => void
    open: () => void
    close: () => void
}

/** The second press of a double press lands beside a sheet that has only just come. */
const SETTLED_MS = 400

/**
 * Where everything lives that is not on the first screen. From below on a phone held upright, from the side everywhere
 * else. It is a real dialog, so what is under it takes no key and no press, and Esc closes it.
 */
export const createSheet = (title: string, className: string): Sheet => {
    const root = make('dialog', '', `sheet ${className}`)
    const frame = make('div', '', 'sheet-frame')
    const head = make('header')
    const heading = make('h2', title)
    heading.id = `${className}-title`
    root.setAttribute('aria-labelledby', heading.id)
    const body = make('div', '', 'sheet-body')
    const foot = make('footer')
    const close = (): void => root.close()
    head.append(heading, makeIconButton('M6 6l12 12M18 6 6 18', 'Close', 'icon', close))
    frame.append(head, body, foot)
    root.append(frame)
    let opened = 0
    root.addEventListener('click', (event) => {
        if (event.target === root && performance.now() - opened > SETTLED_MS) {
            close()
        }
    })
    document.body.append(root)
    return {
        body,
        foot,
        root,
        title(text) {
            heading.textContent = text
        },
        open() {
            opened = performance.now()
            root.showModal()
            body.scrollTop = 0
        },
        close,
    }
}
