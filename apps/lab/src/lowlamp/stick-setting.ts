/** How far the thumb goes before the figure moves: five sizes to tap, and a place to try the one you have. */
import { DEAD_STEPS, Ring, Stick } from './stick.ts'

const ARROWS = [
    ['up', 0, -1],
    ['right', 1, 0],
    ['down', 0, 1],
    ['left', -1, 0],
] as const

export class StickSetting {
    readonly #box = document.createElement('section')
    readonly #sizes: HTMLButtonElement[] = []
    readonly #stick = new Stick(DEAD_STEPS[0])
    readonly #ring: Ring
    readonly #pad = document.createElement('div')
    readonly #arrows: HTMLElement[]

    /** `chose` is told the step, from 0. */
    constructor(root: HTMLElement, chose: (step: number) => void) {
        this.#box.className = 'tuner'
        this.#box.hidden = true
        this.#pad.className = 'pad'
        this.#ring = new Ring(this.#pad)
        this.#arrows = ARROWS.map(([name]) => {
            const arrow = document.createElement('span')
            arrow.className = `arrow to-${name}`
            this.#pad.append(arrow)
            return arrow
        })
        const row = document.createElement('div')
        row.className = 'sizes'
        for (const [step, dead] of DEAD_STEPS.entries()) {
            const button = document.createElement('button')
            button.setAttribute('aria-label', `Stick size ${step + 1} of ${DEAD_STEPS.length}`)
            const dot = document.createElement('i')
            dot.style.width = `${dead}px`
            dot.style.height = `${dead}px`
            button.append(dot)
            button.addEventListener('click', () => {
                this.#pick(step)
                chose(step)
            })
            row.append(button)
            this.#sizes.push(button)
        }
        const done = document.createElement('button')
        done.className = 'down'
        done.textContent = 'Done'
        done.addEventListener('click', () => {
            this.close()
        })
        this.#box.append(this.#pad, row, done)
        root.append(this.#box)
        this.#listen()
    }

    get open(): boolean {
        return this.#box.hidden === false
    }

    close(): void {
        this.#box.hidden = true
    }

    show(step: number): void {
        this.#box.hidden = false
        this.#pick(step)
    }

    #pick(step: number): void {
        this.#stick.dead = DEAD_STEPS[step] ?? DEAD_STEPS[0]
        for (const [n, button] of this.#sizes.entries()) {
            button.classList.toggle('on', n === step)
            button.setAttribute('aria-pressed', String(n === step))
        }
        this.#rest()
    }

    /** With no thumb on it the ring waits in the middle, so that its size is seen before it is felt. */
    #rest(): void {
        this.#stick.up()
        this.#stick.footX = this.#pad.clientWidth / 2
        this.#stick.footY = this.#pad.clientHeight / 2
        this.#stick.leanX = 0
        this.#stick.leanY = 0
        this.#show()
    }

    #show(): void {
        this.#ring.show(this.#stick)
        for (const [n, [, dx, dy]] of ARROWS.entries()) {
            this.#arrows[n]?.classList.toggle('on', this.#stick.dx === dx && this.#stick.dy === dy)
        }
    }

    #listen(): void {
        const pad = this.#pad
        const at = (event: PointerEvent): [number, number] => {
            const box = pad.getBoundingClientRect()
            return [event.clientX - box.left, event.clientY - box.top]
        }
        let thumb = -1
        pad.addEventListener('pointerdown', (event) => {
            thumb = event.pointerId
            pad.setPointerCapture(thumb)
            this.#stick.down(...at(event))
            this.#show()
        })
        pad.addEventListener('pointermove', (event) => {
            if (event.pointerId === thumb) {
                this.#stick.move(...at(event))
                this.#show()
            }
        })
        const lift = (event: PointerEvent): void => {
            if (event.pointerId === thumb) {
                thumb = -1
                this.#rest()
            }
        }
        pad.addEventListener('pointerup', lift)
        pad.addEventListener('pointercancel', lift)
    }
}
