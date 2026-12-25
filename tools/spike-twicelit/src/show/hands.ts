/**
 * Keys, a controller or two thumbs, turned into the keys of a frame. The left thumb pushes from wherever it lands.
 * The right thumb has three round keys, and every spot on its half belongs to the nearest, so that it cannot miss
 * and can slide from one to the next.
 */
import { Key } from '../play/motion.ts'

export type Device = 'keys' | 'pad' | 'touch'

export interface Hands {
    /** The keys held now. */
    read: () => number
    /** What was last used, for the words on the screen. */
    device: () => Device
    /** Let go of everything. */
    release: () => void
}

const CODES: Readonly<Record<string, number>> = {
    ArrowLeft: Key.left,
    KeyA: Key.left,
    ArrowRight: Key.right,
    KeyD: Key.right,
    ArrowDown: Key.down,
    KeyS: Key.down,
    ArrowUp: Key.up,
    KeyW: Key.up,
    KeyZ: Key.jump,
    Space: Key.jump,
    KeyK: Key.jump,
    KeyX: Key.strike,
    KeyJ: Key.strike,
    KeyC: Key.dash,
    KeyL: Key.dash,
    ShiftLeft: Key.dash,
    ShiftRight: Key.dash,
}

/** Standard places of a controller: A, X, B and the shoulders, then the cross. */
const PAD: readonly (readonly [number, number])[] = [
    [0, Key.jump],
    [2, Key.strike],
    [3, Key.strike],
    [1, Key.dash],
    [5, Key.dash],
    [7, Key.dash],
    [12, Key.up],
    [13, Key.down],
    [14, Key.left],
    [15, Key.right],
]
const PAD_MENU = [8, 9]

/** How far the thumb goes before it counts, how far down is down, and where the middle begins to follow it. */
const NUDGE_PX = 9
const DOWN_PX = 28
const DRAG_PX = 26

const ICONS: Readonly<Record<string, string>> = {
    jump: 'M5 15 L12 8 L19 15',
    dash: 'M5 7 L11 12 L5 17 M12 7 L18 12 L12 17',
    strike: 'M6 18 L17 7 M13 6 L18 6 L18 11',
}

function icon(path: string): SVGSVGElement {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    line.setAttribute('d', path)
    svg.append(line)
    return svg
}

interface Round {
    readonly key: number
    readonly face: HTMLElement
}

function makeRounds(pads: HTMLElement): Round[] {
    return (['jump', 'strike', 'dash'] as const).map((name) => {
        const face = document.createElement('div')
        face.className = `round round-${name}`
        const word = document.createElement('span')
        word.textContent = name
        face.append(icon(ICONS[name] ?? ''), word)
        pads.append(face)
        return { key: Key[name], face }
    })
}

export function createHands(pads: HTMLElement, onMenu: () => void): Hands {
    let device: Device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys'
    const down = new Set<string>()
    /** Pressed since the last look: a tap shorter than a frame counts too. */
    let tapped = 0
    const rounds = makeRounds(pads)
    const ring = document.createElement('div')
    ring.className = 'stick'
    const knob = document.createElement('i')
    ring.append(knob)
    pads.append(ring)

    let stickId = -1
    let middleX = 0
    let middleY = 0
    let stick = 0
    const thumbs = new Map<number, Round>()

    const show = (used: Device): void => {
        device = used
        document.documentElement.dataset['hands'] = used
    }
    show(device)

    addEventListener('keydown', (event) => {
        if (event.metaKey || event.ctrlKey || event.altKey) {
            return
        }
        if (['Escape', 'KeyP', 'KeyM', 'Tab'].includes(event.code)) {
            event.preventDefault()
            if (!event.repeat) {
                onMenu()
            }
        } else if (event.target instanceof HTMLButtonElement && ['Space', 'Enter'].includes(event.code)) {
            // The browser presses the button.
        } else if (CODES[event.code] !== undefined) {
            event.preventDefault()
            down.add(event.code)
            tapped |= CODES[event.code] ?? 0
            show('keys')
        }
    })
    addEventListener('keyup', (event) => {
        down.delete(event.code)
    })
    addEventListener('blur', () => {
        down.clear()
    })

    const nearest = (x: number, y: number): Round | undefined => {
        let best: Round | undefined
        let least = Infinity
        for (const round of rounds) {
            const { left, top, width, height } = round.face.getBoundingClientRect()
            const far = Math.hypot(x - left - width / 2, y - top - height / 2) - width / 2
            if (far < least) {
                least = far
                best = round
            }
        }
        return best
    }
    const paintRounds = (): void => {
        const held = new Set(thumbs.values())
        for (const round of rounds) {
            round.face.classList.toggle('is-held', held.has(round))
        }
    }
    const push = (x: number, y: number): void => {
        const dx = x - middleX
        if (Math.abs(dx) > NUDGE_PX * 1.5 || y < middleY) {
            // A thumb that runs also slides down, bit by bit. Only one near the middle can mean it.
            middleY = y
        }
        const dy = y - middleY
        stick = Math.abs(dx) < NUDGE_PX ? 0 : dx < 0 ? Key.left : Key.right
        if (dy > DOWN_PX) {
            stick = Key.down
        }
        if (Math.abs(dx) > DRAG_PX) {
            // The middle comes along, so that turning round answers at once.
            middleX = x - Math.sign(dx) * DRAG_PX
        }
        ring.style.transform = `translate(${middleX}px, ${middleY}px)`
        const kx = Math.max(-DRAG_PX, Math.min(DRAG_PX, x - middleX))
        knob.style.transform = `translate(${kx}px, ${Math.max(-10, Math.min(DRAG_PX, dy))}px)`
    }

    pads.addEventListener('pointerdown', (event) => {
        event.preventDefault()
        show('touch')
        const box = pads.getBoundingClientRect()
        if (event.clientX < box.left + box.width * 0.45) {
            if (stickId === -1) {
                stickId = event.pointerId
                middleX = event.clientX - box.left
                middleY = event.clientY - box.top
                ring.classList.add('is-held')
                push(middleX, middleY)
            }
        } else {
            const round = nearest(event.clientX, event.clientY)
            if (round !== undefined) {
                thumbs.set(event.pointerId, round)
                tapped |= round.key
            }
            paintRounds()
        }
        pads.setPointerCapture(event.pointerId)
    })
    pads.addEventListener('pointermove', (event) => {
        if (event.pointerId === stickId) {
            const box = pads.getBoundingClientRect()
            push(event.clientX - box.left, event.clientY - box.top)
        } else if (thumbs.has(event.pointerId)) {
            const round = nearest(event.clientX, event.clientY)
            if (round !== undefined) {
                thumbs.set(event.pointerId, round)
            }
            paintRounds()
        }
    })
    const lift = (event: PointerEvent): void => {
        if (event.pointerId === stickId) {
            stickId = -1
            stick = 0
            ring.classList.remove('is-held')
        }
        thumbs.delete(event.pointerId)
        paintRounds()
    }
    pads.addEventListener('pointerup', lift)
    pads.addEventListener('pointercancel', lift)
    // Safari zooms and selects on touches that only a touch listener can refuse.
    for (const kind of ['touchstart', 'touchmove'] as const) {
        pads.addEventListener(
            kind,
            (event) => {
                event.preventDefault()
            },
            { passive: false },
        )
    }

    let menuHeld = false
    const readPad = (): number => {
        let keys = 0
        let menu = false
        for (const pad of navigator.getGamepads()) {
            if (pad === null) {
                continue
            }
            for (const [index, key] of PAD) {
                keys |= pad.buttons[index]?.pressed === true ? key : 0
            }
            const [x = 0, y = 0] = pad.axes
            keys |= x < -0.35 ? Key.left : x > 0.35 ? Key.right : 0
            keys |= y > 0.7 ? Key.down : 0
            menu ||= PAD_MENU.some((index) => pad.buttons[index]?.pressed === true)
        }
        if (keys !== 0 && device !== 'pad') {
            show('pad')
        }
        if (menu && !menuHeld) {
            onMenu()
        }
        menuHeld = menu
        return keys
    }

    return {
        read: () => {
            let keys = readPad() | stick | tapped
            tapped = 0
            for (const code of down) {
                keys |= CODES[code] ?? 0
            }
            for (const round of thumbs.values()) {
                keys |= round.key
            }
            // Both ways at once is neither.
            return (keys & 3) === 3 ? keys & ~3 : keys
        },
        device: () => device,
        release: () => {
            down.clear()
            tapped = 0
            thumbs.clear()
            stick = 0
            stickId = -1
            ring.classList.remove('is-held')
            paintRounds()
        },
    }
}
