/**
 * Two thumbs, each anywhere on its half of the glass. The left one steers: where it lands is the middle.
 * The right one is the pedal. Long, it is a fixed slider up the edge: where the thumb stands is how much. Short, it
 * begins where the thumb lands. Keys and a gamepad do the same.
 */
import { el } from '@cutaway/shell'

import { SHORT_PEDAL_PX, longPedal, longPedalHeight, steerCurve, steerWay } from './controls.ts'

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
    /** The long pedal or the short pad. */
    setLong: (long: boolean) => void
    /** Where on the long pedal the back begins to slide and the front wheels lock, each from 0 to 1. */
    markLimits: (gas: number, brake: number) => void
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
    // The long pedal: a thin bar at the very edge, so that the thumb stands beside it and the road stays free.
    const bar = el('div', 'oc-long')
    const fill = el('i', 'oc-fill')
    const slides = el('i', 'oc-limit')
    const locks = el('i', 'oc-limit')
    const coast = el('i', 'oc-coast')
    coast.style.bottom = `${longPedalHeight(0) * 100}%`
    const words = ['gas', 'coast', 'brake'].map((word, i) => {
        const label = el('span', '', word)
        label.style.bottom = `${longPedalHeight([0.94, 0, -0.9][i] ?? 0) * 100}%`
        return label
    })
    bar.append(fill, coast, slides, locks, ...words)
    surface.append(bar)
    let long = false
    let steerPx = 1
    const limits = { gas: 1, brake: 1 }
    const readLong = (clientY: number): void => {
        const { bottom, height } = bar.getBoundingClientRect()
        right.value = longPedal((bottom - clientY) / Math.max(1, height))
    }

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
            if (pad === right && long) {
                readLong(event.clientY)
            } else {
                place(pad, pad.x, pad.y)
            }
            steerPx = pad === left ? steerWay(event.clientX) : steerPx
            surface.setPointerCapture(event.pointerId)
        }
        onTouch()
    })
    surface.addEventListener('pointermove', (event) => {
        for (const pad of [left, right]) {
            if (pad.id !== event.pointerId) {
                continue
            }
            if (pad === right && long) {
                readLong(event.clientY)
                continue
            }
            const away = pad === left ? event.clientX - pad.x : pad.y - event.clientY
            const most = pad === left ? steerPx : SHORT_PEDAL_PX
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
            thumbs.steer = Math.max(-1, Math.min(1, steerCurve(-left.value) + keySteer * 0.8 + steerCurve(padSteer)))
            thumbs.pedal = Math.max(-1, Math.min(1, right.value + keyPedal + padPedal))
            const steerShown = left.id === -1 && show !== null ? -show.steer : left.value - keySteer
            const pedalShown = right.id === -1 && show !== null ? show.pedal : right.value + keyPedal
            left.knob.style.transform = `translate(${Math.max(-1, Math.min(1, steerShown)) * 58}px, 0)`
            right.knob.style.transform = `translate(0, ${-Math.max(-1, Math.min(1, pedalShown)) * 46}px)`
            right.ring.dataset['push'] = pedalShown > 0.05 ? 'gas' : pedalShown < -0.05 ? 'brake' : ''
            surface.classList.toggle('has-keys', keysUsed)
            if (long) {
                const amount = Math.max(-1, Math.min(1, pedalShown))
                const [zero, stands] = [longPedalHeight(0) * 100, longPedalHeight(amount) * 100]
                fill.style.bottom = `${Math.min(zero, stands)}%`
                fill.style.height = `${Math.abs(stands - zero)}%`
                bar.dataset['push'] = amount > limits.gas ? 'over' : amount < -limits.brake ? 'over' : ''
                bar.classList.toggle('is-brake', amount < 0)
            }
        },
        setLong(value) {
            long = value
            right.value = 0
            surface.classList.toggle('has-long', value)
        },
        markLimits(gas, brake) {
            limits.gas = gas
            limits.brake = brake
            slides.style.bottom = `${longPedalHeight(gas) * 100}%`
            locks.style.bottom = `${longPedalHeight(-brake) * 100}%`
            slides.style.opacity = gas < 0.95 ? '1' : '0'
            locks.style.opacity = brake < 0.95 ? '1' : '0'
        },
    }
    return thumbs
}
