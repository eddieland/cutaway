/** Somebody who walks, jumps and does one thing at a time. No page and no pictures in here, so Node can test it. */

export const RUN_SPEED = 88
const GRAVITY = 620
const JUMP_SPEED = 215
/** Seconds to full speed, and to a stop. */
const START_S = 0.09

export interface Wish {
    /** -1 to the left, 1 to the right, 0 to stand. */
    readonly go: number
    readonly jump: boolean
}

export interface Walker {
    x: number
    /** Above the ground. */
    up: number
    speed: number
    rise: number
    left: boolean
    /** What he is doing besides walking, and for how long he has done what he does now. */
    act: string | null
    since: number
    looks: 'stand' | 'run' | 'jump'
}

export function newWalker(x: number): Walker {
    return { x, up: 0, speed: 0, rise: 0, left: false, act: null, since: 0, looks: 'stand' }
}

/** Starts an act. He stands still for it, unless he is in the air. */
export function begin(walker: Walker, act: string): void {
    walker.act = act
    walker.since = 0
}

/** `actS` is how long the act takes: when it is over he goes back to standing or running. */
export function step(walker: Walker, wish: Wish, dt: number, actS: number, bounds: readonly [number, number]): void {
    walker.since += dt
    if (walker.act !== null && walker.since >= actS) {
        walker.act = null
        walker.since = 0
    }
    const grounded = walker.up <= 0 && walker.rise <= 0
    const go = walker.act !== null && grounded ? 0 : wish.go
    const wanted = go * RUN_SPEED
    const most = (RUN_SPEED / START_S) * dt
    walker.speed += Math.max(-most, Math.min(most, wanted - walker.speed))
    walker.x = Math.max(bounds[0], Math.min(bounds[1], walker.x + walker.speed * dt))
    if (go !== 0) {
        walker.left = go < 0
    }
    if (wish.jump && grounded && walker.act === null) {
        walker.rise = JUMP_SPEED
    }
    walker.up += walker.rise * dt
    walker.rise -= GRAVITY * dt
    if (walker.up <= 0) {
        walker.up = 0
        walker.rise = Math.max(0, walker.rise)
    }
    if (walker.act !== null) {
        return
    }
    const looks = walker.up > 0 ? 'jump' : Math.abs(walker.speed) > 12 ? 'run' : 'stand'
    if (looks !== walker.looks) {
        walker.looks = looks
        walker.since = 0
    }
}
