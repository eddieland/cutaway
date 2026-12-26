/** Thumbs and keys. A thumb set down anywhere is a stick: see stick.ts. */
import { LINES } from './shop.ts'
import type { Line } from './shop.ts'
import { Ring, Stick } from './stick.ts'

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
    readonly #stick: Stick
    readonly #ring: Ring

    constructor(ground: HTMLElement, root: HTMLElement, dead: number, calls: Calls) {
        this.#stick = new Stick(dead)
        this.#ring = new Ring(root)

        ground.addEventListener('pointerdown', (event) => {
            calls.first()
            this.#thumb = event.pointerId
            this.#stick.down(event.clientX, event.clientY)
            this.#follow()
            ground.setPointerCapture(event.pointerId)
            this.keys = event.pointerType === 'mouse'
        })
        ground.addEventListener('pointermove', (event) => {
            if (event.pointerId !== this.#thumb) {
                return
            }
            this.#stick.move(event.clientX, event.clientY)
            this.#follow()
        })
        const lift = (event: PointerEvent): void => {
            if (event.pointerId === this.#thumb) {
                this.#thumb = null
                this.#stick.up()
                this.#follow()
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

    setDead(dead: number): void {
        this.#stick.dead = dead
    }

    #follow(): void {
        this.dx = this.#stick.dx
        this.dy = this.#stick.dy
        this.#ring.show(this.#stick)
    }
}
