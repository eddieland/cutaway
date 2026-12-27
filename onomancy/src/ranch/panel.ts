/** The page around the picture: the name and the life at the top, and one question at a time at the bottom. */
import { Color, SRGBColorSpace } from 'three'

import type { Looks } from '@stage/looks/looks.ts'

type Child = Node | string | null | false
type Props = Partial<{
    class: string
    onclick: () => void
    disabled: boolean
    title: string
    style: string
    type: string
    id: string
    role: string
    src: string
    alt: string
    'data-face': string
    'data-lesson': string
    'aria-label': string
    'aria-hidden': string
    'aria-valuemin': string
    'aria-valuemax': string
    'aria-valuenow': string
}>

export function h<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    props: Props = {},
    ...children: Child[]
): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag)
    const { onclick, disabled, ...attributes } = props
    for (const [key, value] of Object.entries(attributes)) {
        node.setAttribute(key, value)
    }
    if (onclick) {
        node.addEventListener('click', onclick)
    }
    if (disabled === true) {
        node.setAttribute('disabled', '')
    }
    node.append(...children.filter((child): child is Node | string => child !== null && child !== false))
    return node
}

/** Beside a way to the notice board that has something new. */
export function newDot(): HTMLElement {
    return h('i', { class: 'dot', role: 'img', 'aria-label': 'something new' })
}

/** A strip that is full at 1. With a name, a screen reader says the name and the value. */
export function bar(share: number, bad = false, name = ''): HTMLElement {
    const width = Math.round(Math.min(1, Math.max(0, share)) * 100)
    const said: Props =
        name === ''
            ? { 'aria-hidden': 'true' }
            : {
                  role: 'meter',
                  'aria-label': name,
                  'aria-valuemin': '0',
                  'aria-valuemax': '100',
                  'aria-valuenow': String(width),
              }
    return h('div', { class: 'bar', ...said }, h('i', { class: bad ? 'bad' : '', style: `width:${String(width)}%` }))
}

export interface Who {
    name: string
    line: string
    /** None for a player who has not heard of them yet. */
    coins: number | null
    /** The row of months, for a player who has heard of it. */
    ticks: boolean
    lived: number
    /** Months that bad care took. */
    lost: number
    left: number
}

function required(selector: string): HTMLElement {
    const node = document.querySelector<HTMLElement>(selector)
    if (!node) {
        throw new Error(`index.html has no ${selector}`)
    }
    return node
}

/** As long as the `print` animation in `ranch.css`. */
const PRINT_MS = 2300

export class Panel {
    private readonly top = required('#top')
    private readonly sheet = required('#sheet')
    private readonly dark = h('div', { id: 'dark', class: 'display' })
    private readonly hurryButton = h('button', { id: 'hurry', type: 'button' }, 'Faster')
    /** The face of whoever speaks, on the edge of the page. */
    private readonly face = h('img', { id: 'face', alt: '' })
    private readonly hand = h('div', { id: 'hand', 'aria-hidden': 'true' }, h('i'))
    private flapping: ReturnType<typeof setInterval> | undefined = undefined
    /** Each face twice: with a shut mouth, and with an open one. */
    faces: Record<string, readonly [shut: string, open: string]> = {}
    private settle: (() => void) | null = null
    /** The last thing used was a key, so the next question takes the focus. */
    private keyed = false
    /** A question is open, so the menu may act. */
    asking = false
    /** The notice board has something new, and the way to it is behind About. */
    news = false
    onHurry: ((on: boolean) => void) | null = null
    onCover: ((px: number) => void) | null = null
    onTap: (() => void) | null = null
    /** A tap on a line that is being shown: on to the next one. */
    onSkim: ((on: boolean) => void) | null = null

    constructor() {
        this.dark.setAttribute('aria-live', 'polite')
        this.sheet.setAttribute('aria-live', 'polite')
        document.body.append(this.hand, this.face, this.hurryButton, this.dark)
        this.hand.hidden = true
        this.face.hidden = true
        this.hurryButton.hidden = true
        this.hurryButton.addEventListener('click', () => {
            const on = this.hurryButton.getAttribute('aria-pressed') !== 'true'
            this.hurryButton.setAttribute('aria-pressed', String(on))
            this.onHurry?.(on)
        })
        this.sheet.addEventListener('click', (event) => {
            if (event.target instanceof Element && event.target.closest('button')) {
                this.onTap?.()
            } else if (!this.asking) {
                this.onSkim?.(true)
            }
        })
        addEventListener('keydown', () => {
            this.keyed = true
        })
        addEventListener('pointerdown', () => {
            this.keyed = false
        })
        const cover = (): void => {
            document.documentElement.style.setProperty('--sheet', `${String(this.sheet.offsetHeight)}px`)
            // On a wide page the panel stands beside the picture and covers nothing that matters.
            this.onCover?.(
                innerWidth < 800 && innerWidth < innerHeight * 1.3
                    ? Math.min(this.sheet.offsetHeight, innerHeight * 0.55)
                    : 0,
            )
        }
        new ResizeObserver(cover).observe(this.sheet)
        addEventListener('resize', cover)
    }

    /** Dark enough behind light text for any palette: the coat gives the hue, and the page keeps the lightness. */
    wear(looks: Looks): void {
        const { palette } = looks
        const hsl = { h: 0, s: 0, l: 0 }
        new Color(palette.base).getHSL(hsl, SRGBColorSpace)
        const shade = (l: number, s: number): string =>
            `#${new Color().setHSL(hsl.h, Math.min(hsl.s, s), l, SRGBColorSpace).getHexString()}`
        const glow = new Color(palette.accent).getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace)
        const { style } = document.documentElement
        style.setProperty('--deep', shade(0.115, 0.42))
        style.setProperty('--deeper', shade(0.065, 0.42))
        style.setProperty('--ink', shade(0.09, 0.5))
        style.setProperty('--coat', shade(0.45, 0.6))
        style.setProperty(
            '--glow',
            `#${new Color().setHSL(glow.h, Math.max(0.6, glow.s), Math.max(0.64, glow.l), SRGBColorSpace).getHexString()}`,
        )
    }

    /** The menus are buttons beside the name. A guest has none: it is somebody else's. */
    who(who: Who | null, menus: Readonly<Record<string, () => void>> = {}): void {
        if (!who) {
            this.top.replaceChildren()
            return
        }
        const span = `${String(who.lived)} months lived, about ${String(who.left)} left`
        const life = h('div', { class: 'life', title: span, role: 'img', 'aria-label': span })
        const total = who.lived + who.left + who.lost
        for (let month = 0; month < total; month++) {
            const lost = month >= who.lived + who.left
            const kind = month < who.lived ? 'lived' : month === who.lived && who.left > 0 ? 'now' : lost ? 'lost' : ''
            life.append(h('i', { class: kind }))
        }
        const buttons = Object.entries(menus).map(([label, onclick]) =>
            h(
                'button',
                { onclick, type: 'button', id: `top-${label.toLowerCase()}` },
                label,
                // The way to the notice board is on the About page.
                label === 'About' && this.news && newDot(),
            ),
        )
        this.top.replaceChildren(
            h('div', { class: 'row' }, h('h1', {}, who.name), ...buttons),
            who.coins === null
                ? h('p', {}, who.line)
                : h('p', {}, who.line, ' · ', h('span', { class: 'coins' }, `${String(who.coins)} coins`)),
            ...(who.ticks ? [life] : []),
        )
    }

    /** A hand over the picture, there where a finger can go. Nowhere hides it. */
    point(at: { x: number; y: number } | null): void {
        this.hand.hidden = at === null
        if (at) {
            this.hand.style.translate = `${at.x.toFixed(1)}px ${at.y.toFixed(1)}px`
        }
    }

    /** A line and no question, while something happens in the picture. */
    say(text: string, ...more: Child[]): void {
        this.asking = false
        this.onSkim?.(false)
        this.hurryButton.hidden = false
        this.onHurry?.(this.hurryButton.getAttribute('aria-pressed') === 'true')
        this.sheet.className = 'slim'
        this.sheet.replaceChildren(
            ...(text === '' ? [] : [h('p', { class: 'said' }, text)]),
            ...more.filter((node) => node !== null && node !== false),
        )
        this.showFace()
    }

    hide(): void {
        this.sheet.replaceChildren()
        this.hurryButton.hidden = true
        this.showFace()
    }

    /** Shows a question and waits for its answer. `null` means that the menu changed the farm. */
    ask<T>(build: (pick: (answer: T) => void) => readonly Child[], full = false): Promise<T | null> {
        this.asking = true
        this.onSkim?.(false)
        this.hurryButton.hidden = true
        // Nobody is in a hurry while there is a question.
        this.onHurry?.(false)
        return new Promise((resolve) => {
            const pick = (answer: T | null): void => {
                this.settle = null
                this.asking = false
                // An answer is given once. The page stays until the story has something to say.
                for (const button of this.sheet.querySelectorAll('button')) {
                    button.disabled = true
                }
                resolve(answer)
            }
            this.settle = () => {
                pick(null)
            }
            this.sheet.className = full ? 'full' : ''
            this.sheet.replaceChildren(...build(pick).filter((node) => node !== null && node !== false))
            this.sheet.scrollTop = 0
            this.showFace()
            if (this.keyed) {
                this.sheet.querySelector<HTMLElement>('input, button.main, button')?.focus()
            }
        })
    }

    /** A print slides into the picture, and then into the book. */
    showPrint(url: string): void {
        const print = h('img', { class: 'print', src: url, alt: 'A picture for the book' })
        document.body.append(print)
        // The clock and not the end of the animation: with less motion there is no animation.
        setTimeout(() => {
            print.remove()
        }, PRINT_MS)
    }

    /** Shows the face of a spoken line on the page, or none. */
    private showFace(): void {
        const face = this.faces[this.sheet.querySelector<HTMLElement>('.spoken')?.dataset['face'] ?? '']
        clearInterval(this.flapping)
        this.face.hidden = !face
        this.sheet.classList.toggle('faced', face !== undefined)
        if (face) {
            ;[this.face.src] = face
        }
    }

    /** The mouth on the page moves for as long as the voice does. */
    talk(seconds: number): void {
        const face = this.faces[this.sheet.querySelector<HTMLElement>('.spoken')?.dataset['face'] ?? '']
        clearInterval(this.flapping)
        if (!face) {
            return
        }
        const end = performance.now() + seconds * 1000
        let open = false
        this.flapping = globalThis.setInterval(() => {
            open = !open && performance.now() < end
            this.face.src = face[open ? 1 : 0]
            if (performance.now() >= end) {
                clearInterval(this.flapping)
            }
        }, 130)
    }

    /** Answers the open question with `null`. */
    interrupt(): void {
        this.settle?.()
    }

    /** A dark page with a few words, between two times. */
    curtain(text: string | null, note = ''): void {
        if (text !== null) {
            this.dark.replaceChildren(h('div', {}, text, note === '' ? null : h('p', { class: 'said' }, note)))
        }
        this.dark.classList.toggle('on', text !== null)
    }
}
