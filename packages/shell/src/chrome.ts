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

const SVG_NS = 'http://www.w3.org/2000/svg'
/** GitHub's mark, on a 16-unit grid. */
const GITHUB_MARK =
    'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49' +
    '-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07' +
    '-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2' +
    '.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27' +
    '.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013' +
    ' 0 0016 8c0-4.42-3.58-8-8-8z'

export interface RepoLink {
    /** Point the link somewhere else: the repository, or the folder of the exhibit on screen. */
    point: (url: string, label: string) => void
}

/** The way out to the source, in the top right corner of the gallery and of every exhibit. */
export function createRepoLink(root: HTMLElement, url: string): RepoLink {
    const link = el('a', 'cw-repo')
    link.target = '_blank'
    link.rel = 'noopener'
    const icon = document.createElementNS(SVG_NS, 'svg')
    icon.setAttribute('viewBox', '0 0 16 16')
    icon.setAttribute('aria-hidden', 'true')
    const mark = document.createElementNS(SVG_NS, 'path')
    mark.setAttribute('d', GITHUB_MARK)
    icon.append(mark)
    link.append(icon, el('span', 'cw-repo-label', 'Source'))
    root.append(link)
    const point = (next: string, label: string): void => {
        link.href = next
        link.setAttribute('aria-label', label)
    }
    point(url, 'Source on GitHub')
    return { point }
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
