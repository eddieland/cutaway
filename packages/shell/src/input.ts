import { createIntents } from '@cutaway/core'
import type { Intents } from '@cutaway/core'

import { el } from './dom.ts'

export interface InputOptions {
    /**
     * Passive mode is for the gallery hero: track the pointer for the Lens but never capture
     * it, so a swipe on the canvas still scrolls the page.
     */
    readonly passive?: boolean
}

export interface Input {
    readonly intents: Intents
    /** Show the virtual stick. Exhibits that walk ask for it; orbit-only exhibits do not. */
    setStickVisible: (visible: boolean) => void
    dispose: () => void
}

const TAP_SLOP_PX = 8
const STICK_RADIUS_PX = 44

/**
 * Turns touch, mouse and keyboard into the same plain intents.
 *
 *   one finger / left drag        look (orbit, or turn the head)
 *   two fingers / right or shift  pan, and pinch or wheel to zoom
 *   stick / WASD or arrows        move
 *   tap / click                   tap
 */
export function createInput(surface: HTMLElement, overlay: HTMLElement, options: InputOptions = {}): Input {
    const intents = createIntents()
    const passive = options.passive === true
    const abort = new AbortController()
    const listen = { signal: abort.signal }
    const pointers = new Map<number, { x: number; y: number }>()
    let downX = 0
    let downY = 0
    let moved = false
    let secondary = false
    let pinchDistance = 0
    const keys = new Set<string>()

    const local = (event: PointerEvent | WheelEvent): { x: number; y: number } => {
        const rect = surface.getBoundingClientRect()
        return { x: event.clientX - rect.left, y: event.clientY - rect.top }
    }

    const centroid = (): { x: number; y: number; spread: number } => {
        let x = 0
        let y = 0
        for (const p of pointers.values()) {
            x += p.x
            y += p.y
        }
        x /= pointers.size
        y /= pointers.size
        let spread = 0
        for (const p of pointers.values()) {
            spread += Math.hypot(p.x - x, p.y - y)
        }
        return { x, y, spread: spread / pointers.size }
    }

    surface.addEventListener(
        'pointerdown',
        (event) => {
            const p = local(event)
            intents.touched = true
            intents.pointerX = p.x
            intents.pointerY = p.y
            intents.pointerActive = true
            if (passive) {
                return
            }
            surface.setPointerCapture(event.pointerId)
            pointers.set(event.pointerId, p)
            if (pointers.size === 1) {
                downX = p.x
                downY = p.y
                moved = false
                secondary = event.button === 2 || event.button === 1 || event.shiftKey
            } else {
                moved = true
                pinchDistance = centroid().spread
            }
        },
        listen,
    )

    surface.addEventListener(
        'pointermove',
        (event) => {
            const p = local(event)
            const previous = pointers.get(event.pointerId)
            if (previous === undefined) {
                // Hover (mouse only): the Lens follows without a button held.
                if (event.pointerType === 'mouse' || passive) {
                    intents.pointerX = p.x
                    intents.pointerY = p.y
                    intents.pointerActive = true
                }
                return
            }
            if (pointers.size === 1) {
                const dx = p.x - previous.x
                const dy = p.y - previous.y
                if (!moved && Math.hypot(p.x - downX, p.y - downY) > TAP_SLOP_PX) {
                    moved = true
                }
                if (moved) {
                    if (secondary) {
                        intents.panDxPx += dx
                        intents.panDyPx += dy
                    } else {
                        intents.lookDxPx += dx
                        intents.lookDyPx += dy
                    }
                }
                intents.pointerX = p.x
                intents.pointerY = p.y
                pointers.set(event.pointerId, p)
            } else {
                const before = centroid()
                pointers.set(event.pointerId, p)
                const after = centroid()
                intents.panDxPx += after.x - before.x
                intents.panDyPx += after.y - before.y
                if (pinchDistance > 0 && after.spread > 0) {
                    intents.zoomSteps += Math.log(after.spread / pinchDistance) / Math.log(1.12)
                }
                pinchDistance = after.spread
            }
        },
        listen,
    )

    const release = (event: PointerEvent): void => {
        if (!pointers.has(event.pointerId)) {
            return
        }
        pointers.delete(event.pointerId)
        if (pointers.size === 0 && !moved && event.type === 'pointerup') {
            intents.tapCount += 1
            intents.tapX = downX
            intents.tapY = downY
        }
        if (pointers.size === 1) {
            moved = true
        }
        if (pointers.size === 0 && event.pointerType !== 'mouse') {
            // A lifted finger leaves the Lens where it was; pointerActive stays true on purpose.
        }
    }
    surface.addEventListener('pointerup', release, listen)
    surface.addEventListener('pointercancel', release, listen)
    surface.addEventListener(
        'pointerleave',
        (event) => {
            if (event.pointerType === 'mouse' && pointers.size === 0) {
                intents.pointerActive = false
            }
        },
        listen,
    )

    if (!passive) {
        surface.addEventListener('contextmenu', (event) => event.preventDefault(), listen)
        surface.addEventListener(
            'wheel',
            (event) => {
                event.preventDefault()
                intents.touched = true
                intents.zoomSteps += -event.deltaY / 100
            },
            { signal: abort.signal, passive: false },
        )
    }

    // Keyboard. WASD and arrows share the stick's axes, so rigs see one kind of input.
    let stickX = 0
    let stickY = 0
    const applyMove = (): void => {
        let x = stickX
        let y = stickY
        if (keys.has('a') || keys.has('arrowleft')) {
            x -= 1
        }
        if (keys.has('d') || keys.has('arrowright')) {
            x += 1
        }
        if (keys.has('w') || keys.has('arrowup')) {
            y += 1
        }
        if (keys.has('s') || keys.has('arrowdown')) {
            y -= 1
        }
        intents.moveX = Math.max(-1, Math.min(1, x))
        intents.moveY = Math.max(-1, Math.min(1, y))
    }
    const MOVE_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'])
    if (!passive) {
        addEventListener(
            'keydown',
            (event) => {
                const key = event.key.toLowerCase()
                const target = event.target
                if (target instanceof HTMLInputElement || event.metaKey || event.ctrlKey) {
                    return
                }
                if (!MOVE_KEYS.has(key)) {
                    return
                }
                event.preventDefault()
                keys.add(key)
                intents.touched = true
                applyMove()
            },
            listen,
        )
        addEventListener(
            'keyup',
            (event) => {
                keys.delete(event.key.toLowerCase())
                applyMove()
            },
            listen,
        )
        addEventListener(
            'blur',
            () => {
                keys.clear()
                applyMove()
            },
            listen,
        )
    }

    // Virtual stick: a fixed pad in the thumb's arc. Sideways turns, forward walks.
    const stick = el('div', 'cw-stick')
    const knob = el('div', 'cw-stick-knob')
    stick.append(knob)
    stick.hidden = true
    overlay.append(stick)
    let stickPointer = -1
    const moveStick = (event: PointerEvent): void => {
        const rect = stick.getBoundingClientRect()
        let dx = event.clientX - (rect.left + rect.width / 2)
        let dy = event.clientY - (rect.top + rect.height / 2)
        const length = Math.hypot(dx, dy)
        if (length > STICK_RADIUS_PX) {
            dx *= STICK_RADIUS_PX / length
            dy *= STICK_RADIUS_PX / length
        }
        knob.style.transform = `translate(${dx}px, ${dy}px)`
        const nx = dx / STICK_RADIUS_PX
        const ny = -dy / STICK_RADIUS_PX
        // Dead zone, so a resting thumb does not creep.
        stickX = Math.abs(nx) < 0.15 ? 0 : nx
        stickY = Math.abs(ny) < 0.15 ? 0 : ny
        applyMove()
    }
    stick.addEventListener(
        'pointerdown',
        (event) => {
            event.preventDefault()
            stickPointer = event.pointerId
            stick.setPointerCapture(event.pointerId)
            stick.classList.add('is-held')
            intents.touched = true
            moveStick(event)
        },
        listen,
    )
    stick.addEventListener(
        'pointermove',
        (event) => {
            if (event.pointerId === stickPointer) {
                moveStick(event)
            }
        },
        listen,
    )
    const releaseStick = (event: PointerEvent): void => {
        if (event.pointerId !== stickPointer) {
            return
        }
        stickPointer = -1
        stickX = 0
        stickY = 0
        knob.style.transform = ''
        stick.classList.remove('is-held')
        applyMove()
    }
    stick.addEventListener('pointerup', releaseStick, listen)
    stick.addEventListener('pointercancel', releaseStick, listen)

    return {
        intents,
        setStickVisible(visible) {
            stick.hidden = !visible
        },
        dispose() {
            abort.abort()
            stick.remove()
        },
    }
}
