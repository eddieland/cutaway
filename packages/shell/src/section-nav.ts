import { el, setText } from './dom.ts'

export interface NavSection {
    readonly label: string
    /** A short note beside the name, such as "6 exhibits", or "". */
    readonly detail: string
    /** Where the entry scrolls to. While it is hidden (a wing the search emptied), so is its entry. */
    readonly target: HTMLElement
}

export interface SectionNav {
    readonly root: HTMLElement
    dispose: () => void
}

interface Item {
    readonly section: NavSection
    readonly li: HTMLElement
    readonly button: HTMLButtonElement
    /** Whether the section crosses the reading line right now. */
    onLine: boolean
}

/**
 * A floating button in the page's corner that pops open a list of its sections. It names the section being read,
 * and stays out of the way while `hero` fills the screen.
 */
export function createSectionNav(sections: readonly NavSection[], hero: HTMLElement): SectionNav {
    const root = el('nav', 'cw-jump')
    root.setAttribute('aria-label', 'Sections')
    root.hidden = true

    const toggle = el('button', 'cw-jump-toggle')
    toggle.type = 'button'
    const toggleLabel = el('span', '', 'Sections')
    toggle.append(el('span', 'cw-jump-icon'), toggleLabel)
    const list = el('ul', 'cw-jump-list')
    list.id = 'cw-jump-list'
    list.hidden = true
    toggle.setAttribute('aria-controls', list.id)
    toggle.setAttribute('aria-expanded', 'false')

    const calm = matchMedia('(prefers-reduced-motion: reduce)')
    const items: Item[] = []
    const byTarget = new Map<Element, Item>()
    for (const section of sections) {
        const li = el('li')
        const button = el('button', 'cw-jump-item')
        button.type = 'button'
        button.append(el('span', '', section.label))
        if (section.detail !== '') {
            button.append(el('span', 'cw-jump-detail', section.detail))
        }
        button.addEventListener('click', () => {
            setOpen(false)
            // Focus follows the jump, so the next Tab starts from the section and not from this corner.
            section.target.tabIndex = -1
            section.target.focus({ preventScroll: true })
            section.target.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' })
        })
        li.append(button)
        list.append(li)
        const item = { section, li, button, onLine: false }
        items.push(item)
        byTarget.set(section.target, item)
    }
    // The toggle is first in the document so that Tab reaches it before the list; the CSS draws the list above it.
    root.append(toggle, list)

    let isOpen = false
    function setOpen(open: boolean): void {
        isOpen = open
        if (open) {
            for (const item of items) {
                item.li.hidden = item.section.target.hidden
            }
        }
        list.hidden = !open
        toggle.setAttribute('aria-expanded', String(open))
    }

    toggle.addEventListener('click', () => {
        setOpen(!isOpen)
    })

    const lifetime = new AbortController()
    root.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && isOpen) {
            setOpen(false)
            toggle.focus()
        }
    })
    root.addEventListener('focusout', (event) => {
        if (!(event.relatedTarget instanceof Node) || !root.contains(event.relatedTarget)) {
            setOpen(false)
        }
    })
    // A tap on a phone moves no focus, so a tap outside has to be caught as well.
    document.addEventListener(
        'pointerdown',
        (event) => {
            if (isOpen && event.target instanceof Node && !root.contains(event.target)) {
                setOpen(false)
            }
        },
        { signal: lifetime.signal },
    )

    // The section being read is the one crossing a line two fifths of the way down the screen.
    const reading = new IntersectionObserver(
        (entries) => {
            for (const entry of entries) {
                const item = byTarget.get(entry.target)
                if (item !== undefined) {
                    item.onLine = entry.isIntersecting
                }
            }
            let current = ''
            for (const item of items) {
                const isCurrent = current === '' && item.onLine
                if (isCurrent) {
                    current = item.section.label
                    item.button.setAttribute('aria-current', 'true')
                } else {
                    item.button.removeAttribute('aria-current')
                }
            }
            setText(toggleLabel, current === '' ? 'Sections' : current)
        },
        { rootMargin: '-40% 0px -60% 0px' },
    )
    for (const section of sections) {
        reading.observe(section.target)
    }

    // Over the hero the button would cover the scene, and there is nothing yet to find the way back from.
    const pastHero = new IntersectionObserver(
        (entries) => {
            for (const entry of entries) {
                const overHero = entry.intersectionRatio >= 0.5
                root.hidden = overHero
                if (overHero) {
                    setOpen(false)
                }
            }
        },
        { threshold: 0.5 },
    )
    pastHero.observe(hero)

    return {
        root,
        dispose() {
            lifetime.abort()
            reading.disconnect()
            pastHero.disconnect()
            root.remove()
        },
    }
}
