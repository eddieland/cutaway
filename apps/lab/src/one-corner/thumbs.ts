/**
 * Two thumbs, anywhere on their half of the glass. Where a thumb lands is its middle; how far it moves is how much. The
 * left one steers sideways, the right one gives gas upward and brake downward. Keys and a gamepad do the same on a desk.
 */
import { el } from '@cutaway/shell'

const STEER_PX = 74
const PEDAL_PX = 66
const KEY_PER_S = 4.2

export interface Thumbs {
    /** -1 right .. 1 left, as the car wants it. */
    steer: number
    /** -1 full brake .. 1 full gas. */
    pedal: number
    /** False until something has touched the pedal in this drive. */
    pedalUsed: boolean
    /** Read keys and pads, and draw the thumbs. With `show`, the rings move by themselves to show how it is done. */
    frame: (dtS: number, show: { steer: number; pedal: number } | null) => void
    newDrive: () => void
}

interface Pad {
    readonly ring: HTMLElement
    readonly knob: HTMLElement
    id: number
    x: number
    y: number
    value: number
}

function place(pad: Pad, x: number, y: number): void {
    pad.ring.style.left = `${x}px`
    pad.ring.style.top = `${y}px`
}

function toward(value: number, goal: number, dtS: number, quick: number): number {
    return value + Math.max(-quick * dtS, Math.min(quick * dtS, goal - value))
}

/** Fine near the middle, everything at the end. */
function curve(value: number): number {
    return value * (0.55 + 0.45 * Math.abs(value))
}

export function createThumbs(surface: HTMLElement, onTouch: () => void): Thumbs {
    const makePad = (side: string): Pad => {
        const ring = el('div', `oc-pad oc-pad-${side}`)
        const knob = el('div', 'oc-knob')
        ring.append(knob)
        surface.append(ring)
        return { ring, knob, id: -1, x: 0, y: 0, value: 0 }
    }
    const left = makePad('steer')
    const right = makePad('pedal')
    const keys = new Set<string>()
    const held = (...names: string[]): number => (names.some((name) => keys.has(name)) ? 1 : 0)
    let keySteer = 0
    let keyPedal = 0
    let keysUsed = false

    surface.addEventListener('pointerdown', (event) => {
        if (event.target instanceof Element && event.target.closest('button') !== null) {
            return
        }
        event.preventDefault()
        const pad = event.clientX < surface.clientWidth / 2 ? left : right
        if (pad.id === -1) {
            pad.id = event.pointerId
            pad.x = event.clientX
            pad.y = event.clientY
            pad.value = 0
            pad.ring.classList.add('is-held')
            place(pad, pad.x, pad.y)
            surface.setPointerCapture(event.pointerId)
        }
        onTouch()
    })
    surface.addEventListener('pointermove', (event) => {
        for (const pad of [left, right]) {
            if (pad.id !== event.pointerId) {
                continue
            }
            const away = pad === left ? event.clientX - pad.x : pad.y - event.clientY
            const most = pad === left ? STEER_PX : PEDAL_PX
            pad.value = Math.max(-1, Math.min(1, away / most))
            // A thumb that goes past the end drags the middle with it, so that turning back answers at once.
            const over = Math.abs(away) - most
            if (over > 0) {
                if (pad === left) {
                    pad.x += Math.sign(away) * over
                } else {
                    pad.y -= Math.sign(away) * over
                }
                place(pad, pad.x, pad.y)
            }
        }
    })
    const release = (event: PointerEvent): void => {
        for (const pad of [left, right]) {
            if (pad.id === event.pointerId) {
                pad.id = -1
                pad.value = 0
                pad.ring.classList.remove('is-held')
                pad.ring.style.left = ''
                pad.ring.style.top = ''
            }
        }
    }
    surface.addEventListener('pointerup', release)
    surface.addEventListener('pointercancel', release)
    surface.addEventListener('contextmenu', (event) => event.preventDefault())

    const known = new Set(['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's', ' '])
    addEventListener('keydown', (event) => {
        const key = event.key.toLowerCase()
        if (known.has(key)) {
            event.preventDefault()
            keysUsed = true
            keys.add(key)
            if (!event.repeat) {
                onTouch()
            }
        }
    })
    addEventListener('keyup', (event) => {
        keys.delete(event.key.toLowerCase())
    })
    addEventListener('blur', () => keys.clear())

    const thumbs: Thumbs = {
        steer: 0,
        pedal: 0,
        pedalUsed: false,
        newDrive() {
            thumbs.pedalUsed = right.id !== -1
            keySteer = 0
            keyPedal = 0
        },
        frame(dtS, show) {
            keySteer = toward(keySteer, held('arrowleft', 'a') - held('arrowright', 'd'), dtS, KEY_PER_S)
            keyPedal = toward(keyPedal, held('arrowup', 'w') - held('arrowdown', 's', ' ') * 0.86, dtS, 7)
            const gamepad = navigator.getGamepads().find((one) => one !== null) ?? null
            let padSteer = 0
            let padPedal = 0
            if (gamepad !== null) {
                const axis = gamepad.axes[0] ?? 0
                padSteer = Math.abs(axis) > 0.06 ? -axis : 0
                padPedal = (gamepad.buttons[7]?.value ?? 0) - (gamepad.buttons[6]?.value ?? 0)
                if (padPedal !== 0) {
                    keysUsed = true
                }
            }
            if (right.id !== -1 || (keysUsed && (Math.abs(keyPedal) > 0.02 || Math.abs(padPedal) > 0.02))) {
                thumbs.pedalUsed = true
            }
            thumbs.steer = Math.max(-1, Math.min(1, curve(-left.value) + keySteer * 0.8 + curve(padSteer)))
            thumbs.pedal = Math.max(-1, Math.min(1, right.value + keyPedal + padPedal))
            const steerShown = left.id === -1 && show !== null ? -show.steer : left.value - keySteer
            const pedalShown = right.id === -1 && show !== null ? show.pedal : right.value + keyPedal
            left.knob.style.transform = `translate(${Math.max(-1, Math.min(1, steerShown)) * 46}px, 0)`
            right.knob.style.transform = `translate(0, ${-Math.max(-1, Math.min(1, pedalShown)) * 46}px)`
            right.ring.dataset['push'] = pedalShown > 0.05 ? 'gas' : pedalShown < -0.05 ? 'brake' : ''
            surface.classList.toggle('has-keys', keysUsed)
        },
    }
    return thumbs
}
