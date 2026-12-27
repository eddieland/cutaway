import { JET, JUMP, LEFT, RIGHT, SKI } from '../core/move.ts'

/**
 * The on-screen buttons, without the screen: where they sit, and what a set of fingers holds. The app feeds it touch
 * events and the thumb bot feeds it a made-up thumb, so what the bot measures is what a player touches.
 * Lengths are CSS pixels.
 */
export type ButtonId = 'left' | 'right' | 'jump' | 'ski' | 'jet' | 'restart' | 'menu'

/** A finger that lands on one button of a group may slide to another, and always holds one of them. */
type Group = 'strafe' | 'skis' | 'jump' | 'restart' | 'menu'

export interface Button {
    id: ButtonId
    x: number
    y: number
    /** Half its width. */
    r: number
    /** What it holds down. 0 for a button that does something once, when let go. */
    keys: number
    group: Group
    /** Under the steering thumb: a drag that begins here turns the view as well, so the thumb is never stuck. */
    turns: boolean
}

export interface Screen {
    width: number
    height: number
    /** What the notch, the rounded corners and the home bar take from each side. */
    safe: { top: number; right: number; bottom: number; left: number }
}

export interface PadOptions {
    /** 1 is the normal size. */
    size: number
    skiing: boolean
    /** The game picks the strafe key (or holds the skis), so those buttons are not there. */
    oneThumb: boolean
}

/** Clear of the edge, where phones listen for their own swipes. */
const EDGE = 16
const GAP = 10
const SMALLEST = 34
const LARGEST = 42
/** The buttons for the steering thumb are a little smaller, to leave it room to drag. */
const RIGHT_HAND = 0.86
/** A fingertip needs 44 pixels. */
const CORNER = 22

export const layoutPad = ({ width, height, safe }: Screen, { size, skiing, oneThumb }: PadOptions): Button[] => {
    const upright = height > width
    const left = safe.left + EDGE
    const right = width - safe.right - EDGE
    // A thumb rests higher up a phone held upright.
    const bottom = height - Math.max(safe.bottom, 8) - (upright ? 56 : 14)
    const across = skiing && !oneThumb ? 4 + 4 * RIGHT_HAND : 4 + 2 * RIGHT_HAND
    const most = Math.min((right - left - GAP * 4) / across, height * 0.17)
    const r = Math.min(most, Math.min(LARGEST, Math.max(SMALLEST, Math.min(width, height) * 0.1)) * size)
    const small = r * RIGHT_HAND
    const corner = CORNER * Math.min(1.4, Math.max(1, size))
    const top = Math.max(safe.top, 8) + corner

    const near = { x: left + r, y: bottom - r, r }
    // A step up, along the arc the thumb swings through.
    const far = { x: left + r * 3 + GAP, y: bottom - r * 1.35, r }
    const nearRight = { x: right - small, y: bottom - small, r: small, turns: true }
    const farRight = { x: right - small * 3 - GAP, y: bottom - small, r: small, turns: true }

    const buttons: Button[] = [
        { id: 'menu', x: left + corner, y: top, r: corner, keys: 0, group: 'menu', turns: false },
        { id: 'restart', x: right - corner, y: top, r: corner, keys: 0, group: 'restart', turns: false },
    ]
    if (skiing && oneThumb) {
        buttons.push({ ...nearRight, id: 'jet', r, x: right - r, y: bottom - r, keys: JET | SKI, group: 'skis' })
    } else if (skiing) {
        // The jet keeps the skis on: a thumb that slides over to it must not land on bare feet.
        buttons.push(
            { ...near, id: 'ski', keys: SKI, group: 'skis', turns: false },
            { ...far, id: 'jet', keys: JET | SKI, group: 'skis', turns: false },
            { ...farRight, id: 'left', keys: LEFT, group: 'strafe' },
            { ...nearRight, id: 'right', keys: RIGHT, group: 'strafe' },
        )
    } else {
        if (!oneThumb) {
            buttons.push(
                { ...near, id: 'left', keys: LEFT, group: 'strafe', turns: false },
                { ...far, id: 'right', keys: RIGHT, group: 'strafe', turns: false },
            )
        }
        buttons.push({ ...nearRight, id: 'jump', keys: JUMP, group: 'jump' })
    }
    return buttons
}

export interface Pad {
    /** The phone turned, or a setting changed. A finger that is down keeps what it holds. */
    setButtons: (buttons: readonly Button[]) => void
    down: (finger: number, x: number, y: number) => void
    move: (finger: number, x: number, y: number) => void
    /** A finger left the glass. The button it lets go, if that button acts once. */
    up: (finger: number) => ButtonId | null
    /** Forget every finger that is not in this list: some browsers lose a lift. */
    keepOnly: (fingers: ReadonlySet<number>) => void
    release: () => void
    /** The keys held right now. */
    keys: () => number
    /** The buttons under a finger, to light them. */
    pressed: () => ReadonlySet<ButtonId>
    /** Any finger that steers or holds something. One on the menu or restart button is not playing. */
    touching: () => boolean
    /** How far the view was dragged since this was last asked. */
    takeDrag: () => { x: number; y: number }
}

interface Finger {
    x: number
    y: number
    /** Null for a finger that only turns the view. */
    button: Button | null
    turns: boolean
}

/** A thumb is wide and does not look: a touch this many button widths out still counts. */
const REACH = 1.3
/** Between two buttons, this much nearer to the other one before it switches: a resting thumb must not flicker. */
const SWITCH = 6

const distance = (button: Button, x: number, y: number): number => Math.hypot(button.x - x, button.y - y)

export const createPad = (): Pad => {
    let buttons: readonly Button[] = []
    // In the order they landed. The last one on the strafe buttons wins: both at once would push nowhere.
    const fingers = new Map<number, Finger>()
    const drag = { x: 0, y: 0 }

    const nearest = (x: number, y: number, among: readonly Button[]): Button | null => {
        let best: Button | null = null
        for (const button of among) {
            if (best === null || distance(button, x, y) < distance(best, x, y)) {
                best = button
            }
        }
        return best
    }
    const holding = (): Button[] => {
        const held = [...fingers.values()].flatMap(({ button }) => (button === null ? [] : [button]))
        const strafe = held.findLast((button) => button.group === 'strafe')
        return held.filter((button) => button.group !== 'strafe' || button === strafe)
    }

    return {
        setButtons(next) {
            buttons = next
            for (const [id, finger] of fingers) {
                const { button } = finger
                if (button === null) {
                    continue
                }
                finger.button = next.find((one) => one.id === button.id) ?? null
                if (finger.button === null) {
                    // Its button has gone away. It holds nothing, and it does not start to steer by surprise.
                    fingers.delete(id)
                }
            }
        },
        down(id, x, y) {
            const button = nearest(
                x,
                y,
                buttons.filter((one) => distance(one, x, y) <= one.r * REACH),
            )
            // Set again, a finger goes to the end of the order.
            fingers.delete(id)
            fingers.set(id, { x, y, button, turns: button?.turns ?? true })
        },
        move(id, x, y) {
            const finger = fingers.get(id)
            if (finger === undefined) {
                return
            }
            if (finger.turns) {
                drag.x += x - finger.x
                drag.y += y - finger.y
            }
            finger.x = x
            finger.y = y
            const { button } = finger
            if (button === null || button.keys === 0 || finger.turns) {
                return
            }
            const other = nearest(
                x,
                y,
                buttons.filter(({ group }) => group === button.group),
            )
            if (other !== null && distance(other, x, y) < distance(button, x, y) - SWITCH) {
                finger.button = other
            }
        },
        up(id) {
            const finger = fingers.get(id)
            fingers.delete(id)
            const button = finger?.button
            if (finger === undefined || button === null || button === undefined || button.keys !== 0) {
                return null
            }
            // Sliding off before letting go takes it back.
            return distance(button, finger.x, finger.y) <= button.r * REACH ? button.id : null
        },
        keepOnly(down) {
            for (const id of fingers.keys()) {
                if (!down.has(id)) {
                    fingers.delete(id)
                }
            }
        },
        release() {
            fingers.clear()
            drag.x = 0
            drag.y = 0
        },
        keys: () => holding().reduce((keys, button) => keys | button.keys, 0),
        pressed: () => new Set(holding().map(({ id }) => id)),
        touching: () => [...fingers.values()].some(({ button }) => button === null || button.keys !== 0),
        takeDrag() {
            const taken = { ...drag }
            drag.x = 0
            drag.y = 0
            return taken
        },
    }
}
