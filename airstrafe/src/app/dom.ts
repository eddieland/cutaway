export const make = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    text = '',
    className = '',
): HTMLElementTagNameMap[K] => {
    const element = document.createElement(tag)
    element.textContent = text
    element.className = className
    return element
}

export const makeButton = (text: string, className: string, act: () => void): HTMLButtonElement => {
    const button = make('button', text, className)
    button.type = 'button'
    button.addEventListener('click', act)
    return button
}

/** A button on a screen that comes over a run: the thumb that was playing may still be down. */
export const makeTapButton = (text: string, className: string, act: () => void): HTMLButtonElement => {
    const button = makeButton(text, className, act)
    // A second finger makes no click.
    button.addEventListener('touchend', (event) => {
        const lifted = event.changedTouches[0]
        const { left, right, top, bottom } = button.getBoundingClientRect()
        if (lifted === undefined || !event.cancelable) {
            return
        }
        event.preventDefault()
        const { clientX: x, clientY: y } = lifted
        if (x >= left && x <= right && y >= top && y <= bottom) {
            act()
        }
    })
    return button
}

/** An icon needs words too: for a screen reader, and for a mouse that rests on it. */
export const makeIconButton = (path: string, label: string, className: string, act: () => void): HTMLButtonElement => {
    const button = makeButton('', className, act)
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`
    button.setAttribute('aria-label', label)
    button.title = label
    return button
}

/** One of several, of which one is chosen: a name and what it means. */
export const makeOption = (name: string, about: string, chosen: boolean, act: () => void): HTMLButtonElement => {
    const button = makeButton('', 'option', act)
    button.setAttribute('aria-pressed', String(chosen))
    button.append(make('strong', name), make('span', about))
    return button
}
