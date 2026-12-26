/** A stick under the thumb, in points of the screen: set down anywhere, drag, hold, and turn without lifting. */

/** How far the thumb goes before anything moves, from small to large. */
export const DEAD_STEPS = [12, 16, 20, 26, 34] as const
export const USUAL_STEP = 2
/** A full push ends this far beyond the edge, whatever the size. Past it the foot follows, so turning back is short. */
const PUSH = 32
/** Once it moves, it stops only this far inside the edge, as a share, so that a thumb on the edge does not flicker. */
const STOPS_AT = 0.6
/** How much farther across than along the thumb must lean before it turns, so that a shaking one keeps its way. */
const TURNS_AT = 1.7

export class Stick {
    dead: number
    held = false
    footX = 0
    footY = 0
    /** The thumb, from the foot. */
    leanX = 0
    leanY = 0
    /** The way it says to go: one of four, or none. */
    dx = 0
    dy = 0

    constructor(dead: number) {
        this.dead = dead
    }

    get leash(): number {
        return this.dead + PUSH
    }

    down(x: number, y: number): void {
        this.held = true
        this.footX = x
        this.footY = y
        this.leanX = 0
        this.leanY = 0
        this.dx = 0
        this.dy = 0
    }

    move(x: number, y: number): void {
        let leanX = x - this.footX
        let leanY = y - this.footY
        const far = Math.hypot(leanX, leanY)
        if (far > this.leash) {
            const held = this.leash / far
            this.footX += leanX * (1 - held)
            this.footY += leanY * (1 - held)
            leanX *= held
            leanY *= held
        }
        this.leanX = leanX
        this.leanY = leanY
        const moving = this.dx !== 0 || this.dy !== 0
        if (far < this.dead * (moving ? STOPS_AT : 1)) {
            this.dx = 0
            this.dy = 0
            return
        }
        const across = Math.abs(leanX) * (this.dy === 0 ? 1 : 1 / TURNS_AT)
        const along = Math.abs(leanY) * (this.dx === 0 ? 1 : 1 / TURNS_AT)
        this.dx = across > along ? Math.sign(leanX) : 0
        this.dy = across > along ? 0 : Math.sign(leanY)
    }

    up(): void {
        this.held = false
        this.dx = 0
        this.dy = 0
    }
}

/** The ring as large as the stick really is: a dark middle where nothing moves, and the thumb. */
export class Ring {
    readonly element = document.createElement('div')
    readonly #knob = document.createElement('i')

    constructor(parent: HTMLElement) {
        this.element.className = 'stick'
        this.element.append(document.createElement('b'), this.#knob)
        parent.append(this.element)
    }

    show(stick: Stick): void {
        const { style } = this.element
        this.element.classList.toggle('on', stick.held)
        this.element.classList.toggle('moves', stick.dx !== 0 || stick.dy !== 0)
        style.setProperty('--dead', `${stick.dead}px`)
        style.setProperty('--leash', `${stick.leash}px`)
        style.transform = `translate(${stick.footX}px, ${stick.footY}px)`
        this.#knob.style.transform = `translate(${stick.leanX}px, ${stick.leanY}px)`
    }
}
