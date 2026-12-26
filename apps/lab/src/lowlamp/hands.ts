/** Thumbs and keys. A thumb set down anywhere is a stick: drag, hold, and turn without lifting. */
import { LINES } from './shop.ts'
import type { Line } from './shop.ts'

const DEAD_PX = 12
/** Past this the stick's foot follows the thumb, so that turning back is always a short way. */
const LEASH_PX = 44

const KEYS: Readonly<Record<string, readonly [number, number]>> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
    a: [-1, 0],
    d: [1, 0],
    w: [0, -1],
    s: [0, 1],
}

export interface Calls {
    first: () => void
    bomb: () => void
    home: () => void
    shed: () => void
    balloon: () => void
    map: () => void
    buy: (line: Line) => void
}

export class HandsOnPage {
    dx = 0
    dy = 0
    /** True once keys were used: the hints then speak of keys. */
    keys = matchMedia('(hover: hover) and (pointer: fine)').matches
    #held: string[] = []
    #thumb: number | null = null
    #footX = 0
    #footY = 0
    readonly #ring: HTMLElement

    constructor(ground: HTMLElement, root: HTMLElement, calls: Calls) {
        this.#ring = document.createElement('div')
        this.#ring.className = 'stick'
        this.#ring.append(document.createElement('i'))
        root.append(this.#ring)

        ground.addEventListener('pointerdown', (event) => {
            calls.first()
            this.#thumb = event.pointerId
            this.#footX = event.clientX
            this.#footY = event.clientY
            ground.setPointerCapture(event.pointerId)
            this.keys = event.pointerType === 'mouse'
            this.#showRing(0, 0)
        })
        ground.addEventListener('pointermove', (event) => {
            if (event.pointerId !== this.#thumb) {
                return
            }
            let x = event.clientX - this.#footX
            let y = event.clientY - this.#footY
            const far = Math.hypot(x, y)
            if (far > LEASH_PX) {
                this.#footX += x * (1 - LEASH_PX / far)
                this.#footY += y * (1 - LEASH_PX / far)
                x *= LEASH_PX / far
                y *= LEASH_PX / far
            }
            this.#lean(x, y)
            this.#showRing(x, y)
        })
        const lift = (event: PointerEvent): void => {
            if (event.pointerId === this.#thumb) {
                this.#thumb = null
                this.#ring.classList.remove('on')
                this.#fromKeys()
            }
        }
        ground.addEventListener('pointerup', lift)
        ground.addEventListener('pointercancel', lift)
        ground.addEventListener('contextmenu', (event) => {
            event.preventDefault()
        })

        addEventListener('keydown', (event) => {
            if (event.metaKey || event.ctrlKey || event.altKey) {
                return
            }
            calls.first()
            const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
            if (KEYS[key] !== undefined) {
                event.preventDefault()
                this.keys = true
                if (!event.repeat) {
                    this.#held.push(key)
                    this.#fromKeys()
                }
                return
            }
            if (event.repeat) {
                return
            }
            const line = LINES[Number(key) - 1]
            if (line !== undefined) {
                calls.buy(line)
            } else if (key === ' ' || key === 'b') {
                event.preventDefault()
                calls.bomb()
            } else if (key === 'h' || key === 'e') {
                calls.home()
            } else if (key === 'x' || key === 'q') {
                calls.shed()
            } else if (key === 'f') {
                calls.balloon()
            } else if (key === 'm' || key === 'Escape') {
                calls.map()
            }
        })
        addEventListener('keyup', (event) => {
            const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
            this.#held = this.#held.filter((one) => one !== key)
            this.#fromKeys()
        })
        addEventListener('blur', () => {
            this.#held = []
            this.#fromKeys()
        })
    }

    /** The key pressed last wins, and the one before it takes over again when it is let go. */
    #fromKeys(): void {
        if (this.#thumb === null) {
            ;[this.dx, this.dy] = KEYS[this.#held.at(-1) ?? ''] ?? [0, 0]
        }
    }

    #lean(x: number, y: number): void {
        if (Math.hypot(x, y) < DEAD_PX) {
            this.dx = 0
            this.dy = 0
            return
        }
        // The way it already leans is held a little longer, so that a diagonal thumb does not flutter.
        const across = Math.abs(x) * (this.dx === 0 ? 1 : 1.35)
        const along = Math.abs(y) * (this.dy === 0 ? 1 : 1.35)
        this.dx = across > along ? Math.sign(x) : 0
        this.dy = across > along ? 0 : Math.sign(y)
    }

    #showRing(x: number, y: number): void {
        this.#ring.classList.add('on')
        this.#ring.style.transform = `translate(${this.#footX}px, ${this.#footY}px)`
        const knob = this.#ring.firstElementChild
        if (knob instanceof HTMLElement) {
            knob.style.transform = `translate(${x}px, ${y}px)`
        }
    }
}
