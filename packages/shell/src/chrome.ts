import { el } from './dom.ts'

export interface TopBarOptions {
    readonly number: string
    readonly title: string
    onBack: () => void
}

export interface TopBar {
    dispose: () => void
}

/** Back and title. The only chrome that is not about the technique. */
export function createTopBar(root: HTMLElement, options: TopBarOptions): TopBar {
    const bar = el('header', 'cw-topbar')
    const back = el('button', 'cw-icon-button', '‹')
    back.type = 'button'
    back.setAttribute('aria-label', 'Back to the gallery')
    back.addEventListener('click', () => options.onBack())
    const title = el('h1', 'cw-title')
    title.append(el('span', 'cw-title-number', options.number), el('span', '', options.title))
    bar.append(back, title)
    root.append(bar)
    return {
        dispose() {
            bar.remove()
        },
    }
}

export interface CapabilityCardOptions {
    readonly title: string
    /** What the exhibit needs, in plain words. */
    readonly needs: string
    /** What this device offers. */
    readonly has: string
    /** What the viewer can do about it. */
    readonly advice: string
    onBack: () => void
}

/** Shown instead of an exhibit the device cannot run: an explanation, never a blank canvas. */
export function createCapabilityCard(root: HTMLElement, options: CapabilityCardOptions): () => void {
    const wrap = el('div', 'cw-capability')
    const card = el('div', 'cw-capability-card')
    card.append(
        el('div', 'cw-capability-tag', 'Not on this device'),
        el('h2', '', options.title),
        el('p', 'cw-capability-line', options.needs),
        el('p', 'cw-capability-line is-has', options.has),
        el('p', 'cw-capability-advice', options.advice),
    )
    const back = el('button', 'cw-pill is-on', 'Back to the gallery')
    back.type = 'button'
    back.addEventListener('click', () => options.onBack())
    card.append(back)
    wrap.append(card)
    root.append(wrap)
    return () => wrap.remove()
}

/** Keep the address bar in step with the state. Replaces, never pushes: Back means back. */
export function replaceQuery(query: string): void {
    const url = query === '' ? location.pathname : `${location.pathname}?${query}`
    history.replaceState(history.state, '', url)
}

export async function copyText(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text)
        return true
    } catch {
        return false
    }
}
