import { createPad, layoutPad } from '../input/pad.ts'
import type { Button, ButtonId, Pad } from '../input/pad.ts'
import { BUTTON_NAMES } from './words.ts'

export interface TouchLook {
    size: number
    opacity: number
    oneThumb: boolean
    skiing: boolean
}

export interface TouchLayer {
    pad: Pad
    /** Put the buttons where they belong for this look, or take them away. */
    show: (look: TouchLook | null) => void
    /** Which buttons the coach wants pressed. */
    light: (wanted: ReadonlySet<ButtonId>) => void
}

const ICONS: Record<ButtonId, string> = {
    left: 'M15 5 8 12l7 7',
    right: 'm9 5 7 7-7 7',
    jump: 'm5 14 7-7 7 7',
    ski: 'M4 19 20 9M4 14 15 7',
    jet: 'M12 4c4 5 4 9 0 16-4-7-4-11 0-16Z',
    restart: 'M19 12a7 7 0 1 1-2-5m2-3v4h-4',
    menu: 'M9 6v12M15 6v12',
}

/** The picture of a button, where it belongs. */
export const drawButton = (element: HTMLElement, { id, x, y, r }: Button): HTMLElement => {
    if (element.dataset['button'] !== id) {
        element.dataset['button'] = id
        const corner = id === 'menu' || id === 'restart' ? ' corner' : ''
        element.className = `touch-button${corner}`
        const icon = `<svg viewBox="0 0 24 24"><path d="${ICONS[id]}"/></svg>`
        element.innerHTML = `${icon}<span>${BUTTON_NAMES[id]}</span>`
    }
    Object.assign(element.style, {
        left: `${x - r}px`,
        top: `${y - r}px`,
        width: `${r * 2}px`,
        height: `${r * 2}px`,
    })
    return element
}

/** What the notch, the corners and the home bar take, as the style sheet knows it. */
const safeSides = (probe: HTMLElement): { top: number; right: number; bottom: number; left: number } => {
    const style = getComputedStyle(probe)
    const side = (value: string): number => Number.parseFloat(value) || 0
    return {
        top: side(style.paddingTop),
        right: side(style.paddingRight),
        bottom: side(style.paddingBottom),
        left: side(style.paddingLeft),
    }
}

/**
 * Draws the buttons and hands every finger to the pad. One element takes all touches, and the buttons are only
 * pictures: a touch belongs to the element it began on, and is lost with it, so nothing that can go away may own one.
 */
export const createTouchLayer = (root: HTMLElement, onTap: (button: ButtonId) => void): TouchLayer => {
    const pad = createPad()
    let look: TouchLook | null = null
    let drawn = new Map<ButtonId, HTMLElement>()
    let wanted: ReadonlySet<ButtonId> = new Set()

    const paint = (): void => {
        const pressed = pad.pressed()
        for (const [id, element] of drawn) {
            element.classList.toggle('down', pressed.has(id))
            element.classList.toggle('lit', wanted.has(id) && !pressed.has(id))
        }
    }

    const draw = (button: Button): HTMLElement =>
        drawButton(drawn.get(button.id) ?? document.createElement('div'), button)

    const place = (): void => {
        const width = root.clientWidth
        const height = root.clientHeight
        if (look === null) {
            // Only out of sight. A thumb that stays down through a pause still holds its button after it.
            drawn = new Map()
            root.replaceChildren()
            return
        }
        const buttons = width === 0 ? [] : layoutPad({ width, height, safe: safeSides(root) }, look)
        pad.setButtons(buttons)
        drawn = new Map(buttons.map((button) => [button.id, draw(button)]))
        root.replaceChildren(...drawn.values())
        root.style.setProperty('--strength', String(look.opacity))
        // How far up from the bottom the thumbs' buttons reach, for what has to stay clear of them.
        const highest = Math.min(height, ...buttons.filter(({ keys }) => keys !== 0).map(({ y, r }) => y - r))
        document.documentElement.style.setProperty('--pad-height', `${height - highest}px`)
        paint()
    }
    new ResizeObserver(place).observe(root)

    const each = (event: TouchEvent, act: (touch: Touch) => void): void => {
        // Also what stops the page zooming, scrolling, selecting and showing its long-press menu.
        if (event.cancelable) {
            event.preventDefault()
        }
        for (const touch of event.changedTouches) {
            act(touch)
        }
        pad.keepOnly(new Set([...event.touches].map(({ identifier }) => identifier)))
        paint()
    }
    const listen = (type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel', act: (touch: Touch) => void): void =>
        root.addEventListener(type, (event) => each(event, act), { passive: false })
    listen('touchstart', (touch) => pad.down(touch.identifier, touch.clientX, touch.clientY))
    listen('touchmove', (touch) => pad.move(touch.identifier, touch.clientX, touch.clientY))
    listen('touchend', (touch) => {
        const tapped = pad.up(touch.identifier)
        if (tapped !== null) {
            onTap(tapped)
        }
    })
    listen('touchcancel', (touch) => pad.up(touch.identifier))
    // Fingers can lift unseen while something covers the page. A touch anywhere else tells which are left.
    for (const type of ['touchstart', 'touchend'] as const) {
        document.addEventListener(
            type,
            ({ target, touches }) => {
                if (target !== root) {
                    pad.keepOnly(new Set([...touches].map(({ identifier }) => identifier)))
                }
            },
            { capture: true, passive: true },
        )
    }

    return {
        pad,
        show(next) {
            look = next
            place()
        },
        light(next) {
            wanted = next
            paint()
        },
    }
}
