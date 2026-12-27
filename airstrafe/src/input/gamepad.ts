import { FORWARD, JET, JUMP, LEFT, RIGHT, SKI } from '../core/move.ts'

/** The part of the browser's Gamepad this reads, so that a test can make one up. */
export interface Controller {
    index: number
    connected: boolean
    mapping: string
    axes: readonly number[]
    buttons: readonly { pressed: boolean; value: number }[]
}

export type ControllerAction = 'restart' | 'menu' | 'confirm' | 'checkpoint' | 'back' | Direction
/** For a menu: once for each push. */
export type Direction = 'up' | 'down' | 'left' | 'right'

export interface ControllerState {
    keys: number
    /** How far the look stick is pushed, -1 to 1 each way, right and down positive. */
    look: { x: number; y: number }
    /** Buttons that went down since the last read. */
    actions: ControllerAction[]
    /** Anything pushed at all: the player is using it. */
    used: boolean
}

/** Sticks do not come back to exactly 0. */
const REST = 0.14
const STRAFE_FROM = 0.35
/** Degrees a second at a full push. The square makes the middle of the stick fine and its edge fast. */
export const LOOK_DEG_PER_S = 190

/** The standard layout: A and the bumpers, the triggers, and so on, by their place and not their name. */
const FACE_DOWN = 0
const FACE_RIGHT = 1
const FACE_LEFT = 2
const FACE_UP = 3
const BUMPERS = [4, 5]
const LEFT_TRIGGER = 6
const RIGHT_TRIGGER = 7
const VIEW = 8
const START = 9
const DPAD = { up: 12, down: 13, left: 14, right: 15 }
/** Far enough to mean it, in a menu. */
const PUSHED = 0.6
const DIRECTIONS = ['up', 'down', 'left', 'right'] as const

/**
 * A real controller, or null. Some Android phones list their fingerprint reader as a gamepad: that has no sticks. And
 * only the standard layout says which axis is a stick: on a wheel, one that rests at -1 would spin the view.
 */
export const findController = (listed: readonly (Controller | null)[]): Controller | null =>
    listed.find(
        (one) =>
            one !== null &&
            one.connected &&
            one.mapping === 'standard' && one.axes.length >= 4,
    ) ?? null

const shaped = (value: number): number => {
    const size = Math.abs(value)
    return size < REST ? 0 : Math.sign(value) * ((Math.min(1, size) - REST) / (1 - REST)) ** 2
}

/** `inMenu` is whether the buttons press something else than the game. */
export const createControllerReader = (): ((
    controller: Controller,
    skiing: boolean,
    inMenu?: boolean,
) => ControllerState) => {
    let before = new Set<number>()
    /** A press made in the menu is still down: it must not hop as well. What was held before the menu counts on. */
    let spent = false
    let from = -1
    let pushedBefore = new Set<Direction>()

    return ({ index, axes, buttons }, skiing, inMenu = false) => {
        const down = new Set(buttons.flatMap((button, i) => (button.pressed || button.value > 0.4 ? [i] : [])))
        if (index !== from) {
            // A button held while the controller connects is how it connects, not a press.
            from = index
            before = down
        }
        const isDown = (...wanted: number[]): boolean => wanted.some((i) => down.has(i))
        const went = (...wanted: number[]): boolean => wanted.some((i) => down.has(i) && !before.has(i))
        const [steerX = 0, steerY = 0, lookX = 0, lookY = 0] = axes
        spent = down.has(FACE_DOWN) && (spent || (inMenu && went(FACE_DOWN)))
        const hop = spent ? BUMPERS : [FACE_DOWN, ...BUMPERS]
        let keys = 0
        if (steerX < -STRAFE_FROM || isDown(DPAD.left)) {
            keys |= LEFT
        } else if (steerX > STRAFE_FROM || isDown(DPAD.right)) {
            keys |= RIGHT
        }
        if (steerY < -STRAFE_FROM || isDown(DPAD.up)) {
            keys |= FORWARD
        }
        // The right thumb is on the look stick, so everything it would hold is on the index fingers too.
        if (skiing) {
            keys |= isDown(LEFT_TRIGGER, ...hop) ? SKI : 0
            keys |= isDown(RIGHT_TRIGGER) ? JET | SKI : 0
        } else {
            keys |= isDown(...hop) ? JUMP : 0
        }
        const actions: ControllerAction[] = []
        if (went(FACE_DOWN)) {
            actions.push('confirm')
        }
        if (went(FACE_UP, VIEW)) {
            actions.push('restart')
        }
        if (went(FACE_LEFT)) {
            actions.push('checkpoint')
        }
        if (went(START)) {
            actions.push('menu')
        }
        if (went(FACE_RIGHT)) {
            actions.push('back')
        }
        const stick = { up: -steerY, down: steerY, left: -steerX, right: steerX }
        const pushed = new Set(DIRECTIONS.filter((way) => stick[way] > PUSHED || down.has(DPAD[way])))
        actions.push(...[...pushed].filter((way) => !pushedBefore.has(way)))
        pushedBefore = pushed
        before = down
        const look = { x: shaped(lookX), y: shaped(lookY) }
        return { keys, look, actions, used: keys !== 0 || actions.length > 0 || look.x !== 0 || look.y !== 0 }
    }
}
