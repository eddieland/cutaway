// Plain DOM. The caller owns selection, game state and the lifetime of each node.
import { workshop } from '../knock.ts'
import { icon } from './icons.ts'
import type { Icon } from './icons.ts'

import './parts.css'

export { icon, icons } from './icons.ts'
export type { Icon } from './icons.ts'

let serial = 0
function part<K extends keyof HTMLElementTagNameMap>(tag: K, kind: string, text = '') {
    const node = document.createElement(tag)
    node.className = `bw-${kind}`
    node.textContent = text
    return node
}

export function panel(title: string, ...contents: HTMLElement[]) {
    const node = part('section', 'panel')
    node.setAttribute('aria-label', title)
    node.append(part('h2', 'title', title), ...contents)
    return node
}

export function button(label: string, pic?: Icon) {
    const node = part('button', 'button')
    node.type = 'button'
    if (pic) {
        node.innerHTML = icon(pic)
    }
    node.append(label)
    return node
}

export function number(value: number, digits = 1) {
    const node = part('span', 'number', String(value))
    node.style.minWidth = `${digits}ch`
    return node
}

export function slot(label: string, pic?: Icon, count?: number) {
    const node = button('', pic)
    node.classList.add('bw-slot')
    node.setAttribute('aria-label', count === undefined ? label : `${label}, ${count}`)
    if (count !== undefined) {
        node.append(number(count))
    }
    return node
}

export function bar(label: string, now: number, max: number) {
    const node = part('meter', 'bar')
    node.setAttribute('aria-label', label)
    node.max = max
    node.value = now
    return node
}

export function list(...items: (string | HTMLElement)[]) {
    const node = part('ul', 'list')
    for (const item of items) {
        const row = document.createElement('li')
        row.append(item)
        node.append(row)
    }
    return node
}

// Anchor in CSS pixels relative to the stage. No per-frame reflow to follow a moving figure.
export function headLabel(text: string) {
    const node = part('span', 'head', text)
    function place(x: number, y: number) {
        node.style.setProperty('--bw-x', `${x}px`)
        node.style.setProperty('--bw-y', `${y}px`)
    }
    return { node, place }
}

export function toast() {
    const node = part('div', 'toast')
    node.setAttribute('role', 'status')
    let timer: ReturnType<typeof setTimeout> | undefined
    function show(message: string) {
        clearTimeout(timer)
        node.textContent = message
        timer = setTimeout(() => {
            node.textContent = ''
        }, 3800)
    }
    return { node, show }
}

// Use the top layer so the tip can escape a scrolling pocket or dialog.
export function tooltip(target: HTMLButtonElement, text: string) {
    if (!target.hasAttribute('aria-label')) {
        target.setAttribute('aria-label', target.textContent)
    }
    const tip = part('span', 'tip', text)
    tip.id = `bw-tip-${++serial}`
    tip.setAttribute('role', 'tooltip')
    tip.popover = 'auto'
    target.setAttribute('aria-describedby', tip.id)
    target.append(tip)
    let timer: ReturnType<typeof setTimeout> | undefined
    let held = false
    let touch = false
    function show() {
        if (!tip.isConnected || tip.matches(':popover-open')) {
            return
        }
        tip.showPopover()
        const r = target.getBoundingClientRect()
        const { width, height } = tip.getBoundingClientRect()
        const x = r.left + (r.width - width) / 2
        const y = r.top >= height + 16 ? r.top - height - 8 : r.bottom + 8
        tip.style.left = `${Math.max(8, Math.min(x, innerWidth - width - 8))}px`
        tip.style.top = `${Math.max(8, Math.min(y, innerHeight - height - 8))}px`
    }
    function hide() {
        clearTimeout(timer)
        if (tip.matches(':popover-open')) {
            tip.hidePopover()
        }
    }
    target.addEventListener('pointerenter', (e) => {
        touch = e.pointerType === 'touch'
        if (!touch) {
            show()
        }
    })
    target.addEventListener('focus', () => {
        if (!touch) {
            show()
        }
    })
    target.addEventListener('pointerdown', (e) => {
        held = false
        if (e.pointerType === 'touch') {
            timer = setTimeout(() => {
                held = true
                show()
            }, 420)
        }
    })
    target.addEventListener('pointerup', () => {
        clearTimeout(timer)
        touch = false
    })
    target.addEventListener(
        'click',
        (e) => {
            if (held && e.detail) {
                e.preventDefault()
                e.stopImmediatePropagation()
            }
            held = false
            hide()
        },
        true,
    )
    target.addEventListener('pointercancel', hide)
    target.addEventListener('pointerleave', hide)
    target.addEventListener('blur', hide)
}

export function tabs(label: string, pages: Record<string, HTMLElement>) {
    const node = part('div', 'tabs')
    const strip = part('div', 'row')
    strip.setAttribute('role', 'tablist')
    strip.setAttribute('aria-label', label)
    node.append(strip)
    const keys: HTMLButtonElement[] = []
    function select(index: number) {
        for (const [i, key] of keys.entries()) {
            key.tabIndex = i === index ? 0 : -1
            key.setAttribute('aria-selected', String(i === index))
            const page = node.children[i + 1]
            if (page instanceof HTMLElement) {
                page.hidden = i !== index
            }
        }
    }
    for (const [name, page] of Object.entries(pages)) {
        const index = keys.length
        const key = button(name)
        key.id = `bw-tab-${++serial}`
        key.setAttribute('role', 'tab')
        page.id ||= `${key.id}-page`
        page.tabIndex = 0
        page.setAttribute('role', 'tabpanel')
        page.setAttribute('aria-labelledby', key.id)
        key.setAttribute('aria-controls', page.id)
        key.addEventListener('click', () => select(index))
        key.addEventListener('keydown', (e) => {
            const n = keys.length
            const moves: Record<string, number> = {
                Home: 0,
                End: n - 1,
                ArrowLeft: (index + n - 1) % n,
                ArrowRight: (index + 1) % n,
            }
            const i = moves[e.key]
            if (typeof i === 'number') {
                e.preventDefault()
                select(i)
                keys[i]?.focus()
            }
        })
        keys.push(key)
        strip.append(key)
        node.append(page)
    }
    select(0)
    return node
}

export function dialog(title: string, ...contents: HTMLElement[]) {
    const node = part('dialog', 'dialog')
    const close = button('Cancel')
    node.setAttribute('aria-label', title)
    node.setAttribute('closedby', 'any')
    close.autofocus = true
    close.addEventListener('click', () => node.close())
    node.append(part('h2', 'title', title), ...contents, close)
    return node
}

// Pass the game's existing workshop to share its mute switch.
export function cues(kit = workshop()) {
    function cloth() {
        kit.unlock()
        kit.sound(820, 0.14, 0.17, true)
        kit.sound(1850, 0.08, 0.13, true, 0.05)
    }
    function brass() {
        kit.unlock()
        kit.sound(298, 0.06, 0.14)
        kit.sound(1307, 0.025, 0.18)
        kit.sound(2800, 0.045, 0.12, true)
    }
    return { cloth, brass, toggle: kit.toggle }
}
