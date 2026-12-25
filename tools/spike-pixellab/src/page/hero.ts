/** The hero on a stage: what he looks like while he walks, and how a finger or the keys move him. */
import { begin, newWalker, step } from '../play/walk.ts'
import type { Walker } from '../play/walk.ts'
import { frameAt, put, stripOf } from './art.ts'
import type { Paint } from './art.ts'
import type { Stage } from './stage.ts'

/** The frames of `hand/jump` for going up and for coming down. */
const RISING = 3
const FALLING = 6

export interface Hero {
    readonly walker: Walker
    readonly act: (name: string) => void
    /** `offset` is where in the room the left edge of the stage is. */
    readonly move: (dt: number, offset: number) => void
    readonly draw: (paint: Paint, x: number, ground: number) => void
    /** Where he is on the stage, for the thing that follows a finger. */
    readonly listen: (stage: Stage) => void
}

export function newHero(x: number, bounds: readonly [number, number]): Hero {
    const walker = newWalker(x)
    const held = new Set<string>()
    let finger: number | null = null
    let jumps = false
    let clip = 'hand/stand'

    const lasts = (): number => {
        const { n, fps } = stripOf(clip)
        return n / fps + 0.15
    }
    const letGo = (): void => {
        finger = null
    }
    const act = (name: string): void => {
        clip = name
        begin(walker, name)
    }
    return {
        walker,
        act,
        move: (dt, offset) => {
            const keys = Number(held.has('ArrowRight')) - Number(held.has('ArrowLeft'))
            const far = finger === null ? 0 : finger + offset - walker.x
            const go = keys === 0 ? (Math.abs(far) > 6 ? Math.sign(far) : 0) : keys
            step(walker, { go, jump: jumps }, dt, lasts(), bounds)
            jumps = false
        },
        draw: (paint, at, ground) => {
            const { looks, since, rise, left, up } = walker
            if (walker.act !== null) {
                put(paint, clip, frameAt(clip, since), at, ground - up, { flip: left })
            } else if (looks === 'jump') {
                put(paint, 'hand/jump', rise > 0 ? RISING : FALLING, at, ground - up + (rise > 0 ? -18 : 4), {
                    flip: left,
                })
            } else {
                const name = looks === 'run' ? 'hand/run' : 'hand/stand'
                put(paint, name, frameAt(name, since), at, ground, { flip: left })
            }
        },
        listen: (stage) => {
            const { canvas } = stage
            canvas.tabIndex = 0
            canvas.classList.add('walk')
            let downAt = 0
            canvas.addEventListener('pointerdown', (event) => {
                ;[finger] = stage.at(event)
                downAt = event.timeStamp
            })
            canvas.addEventListener('pointermove', (event) => {
                if (finger !== null) {
                    ;[finger] = stage.at(event)
                }
            })
            canvas.addEventListener('pointerup', (event) => {
                jumps = event.timeStamp - downAt < 180
            })
            for (const end of ['pointerup', 'pointercancel', 'pointerleave'] as const) {
                canvas.addEventListener(end, letGo)
            }
            canvas.addEventListener('keydown', (event) => {
                if (['ArrowLeft', 'ArrowRight', 'ArrowUp', ' '].includes(event.key)) {
                    event.preventDefault()
                    held.add(event.key)
                    jumps ||= !event.repeat && (event.key === ' ' || event.key === 'ArrowUp')
                }
            })
            canvas.addEventListener('keyup', (event) => {
                held.delete(event.key)
            })
            canvas.addEventListener('blur', () => held.clear())
        },
    }
}
