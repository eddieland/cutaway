import './shown-hands.css'
import { FORWARD, JET, JUMP, LEFT, RIGHT, SKI } from '../core/move.ts'
import { LOOK_DEG_PER_S } from '../input/gamepad.ts'
import { layoutPad } from '../input/pad.ts'
import type { ButtonId } from '../input/pad.ts'
import { DRAG_DEG_PER_PX } from '../input/steer.ts'
import { make } from './dom.ts'
import { drawButton } from './touch.ts'
import type { Hand } from './words.ts'

export interface HandsLook {
    hand: Hand
    skiing: boolean
    size: number
    dragSpeed: number
}

export interface ShownHands {
    /** Whose hands they would be. Null takes them away. */
    show: (look: HandsLook | null) => void
    /** `turnDeg` is what the view turned since the last picture, to the left positive. */
    draw: (keys: number, turnDeg: number, elapsedMs: number) => void
}

const BITS: Partial<Record<ButtonId, number>> = { left: LEFT, right: RIGHT, ski: SKI, jet: JET, jump: JUMP }
/** As far as a thumb slides before it lifts and starts again, and how long that takes. */
const STROKE_PX = 62
const LIFT_MS = 150
/** Half a thumb. */
const THUMB_REACH = 26
/** How far a stick is drawn to move. */
const STICK_PX = 20
const STICK_EASE_MS = 90
const byThumbs = (hand: Hand): boolean => hand === 'touch' || hand === 'thumb'
/** The bar has room for the speed on top. The hands stand on either side of it. */
const BAR_ROOM = 40
const LOW_BAR_ROOM = 10

/**
 * The hands of whoever is watched, as the viewer's own would be: thumbs on the buttons where they really are, or keys
 * and a mouse, or two sticks. They are pictures and take no press. They stand on the bar, to the left and the right, and
 * the middle, where the way goes, stays free.
 */
export const createShownHands = (root: HTMLElement, bar: HTMLElement): ShownHands => {
    let look: HandsLook | null = null
    let lamps: { element: HTMLElement; bit: number }[] = []
    let held = -1
    const thumb = make('div', '', 'shown-thumb')
    const trail = make('div', '', 'shown-trail')
    const stick = make('i')
    const strafeStick = make('i')
    let x = 0
    let liftMs = 0
    let pushed = 0
    /** Written only when it changes: a style that is set again costs a phone something, and says nothing. */
    let written = ''

    const lamp = (element: HTMLElement, bit: number): HTMLElement => {
        lamps.push({ element, bit })
        return element
    }
    const caps = (skiing: boolean): HTMLElement => {
        const row = make('div', '', 'shown-caps')
        const names: [string, number][] = [
            ['A', LEFT],
            ['W', FORWARD],
            ['D', RIGHT],
            ...(skiing ? ([['space', SKI], ['shift', JET]] as [string, number][]) : ([['space', JUMP]] as [string, number][])),
        ]
        row.append(...names.map(([name, bit]) => lamp(make('b', name), bit)))
        return row
    }

    const place = (): void => {
        const width = root.clientWidth
        const height = root.clientHeight
        lamps = []
        held = -1
        written = ''
        root.replaceChildren()
        if (look === null || width === 0) {
            return
        }
        const { hand, skiing, size } = look
        root.dataset['of'] = hand
        const floor = bar.offsetHeight - (height < 300 ? LOW_BAR_ROOM : BAR_ROOM)
        root.style.setProperty('--floor', `${floor}px`)
        root.style.removeProperty('--thumb')
        root.style.removeProperty('--thumb-up')
        if (hand === 'gamepad') {
            const left = make('div', '', 'shown-stick')
            const right = make('div', '', 'shown-stick')
            left.append(strafeStick)
            right.append(stick)
            root.append(left, right)
            if (skiing) {
                const triggers = make('div', '', 'shown-caps')
                triggers.append(lamp(make('b', 'left trigger'), SKI), lamp(make('b', 'right trigger'), JET))
                root.append(triggers)
            }
            return
        }
        root.append(trail, thumb)
        if (hand === 'keys') {
            root.append(caps(skiing))
            return
        }
        const upright = height > width
        const edge = (name: string): number => Number.parseFloat(getComputedStyle(root).getPropertyValue(name)) || 0
        // On the bar and not under it. The layout keeps its own distance to the bottom, which the bar has already.
        const safe = {
            top: 0,
            right: edge('padding-right'),
            bottom: floor - (upright ? 56 : 14) + 4,
            left: edge('padding-left'),
        }
        // On skis the pushes to the side are under the thumb that looks. It is drawn beside them.
        const byGame = hand === 'thumb'
        const buttons = layoutPad(
            { width, height, safe },
            { size: Math.min(size, height < 300 ? 0.8 : 1), skiing, oneThumb: byGame && skiing },
        )
        for (const button of buttons) {
            const bit = BITS[button.id]
            if (bit !== undefined) {
                const element = lamp(drawButton(make('div'), button), bit)
                // A picture of a button, and not one to press.
                delete element.dataset['button']
                // There only while it is pressed: nobody has to look for it.
                element.classList.toggle('tapped', button.id === 'jump')
                element.classList.toggle('by-game', byGame && button.group === 'strafe')
                root.append(element)
            }
        }
        const strafe = buttons.filter(({ group }) => group === 'strafe')
        const inItsWay = skiing ? buttons.filter(({ x: at, keys }) => at > width / 2 && keys !== 0) : []
        const others = buttons.filter(({ x: at }) => at <= width / 2)
        const beside = Math.min(width * 0.74, ...inItsWay.map(({ x: at, r }) => at - r - 56))
        const room = beside - THUMB_REACH > Math.max(0, ...others.map(({ x: at, r }) => at + r))
        // Held upright there is no room beside them: above them then.
        const above = height - floor - Math.min(...inItsWay.map(({ y, r }) => y - r))
        root.style.setProperty('--thumb', `${room ? beside : width * 0.74}px`)
        root.style.setProperty('--thumb-up', `${room ? 8 : above + 10}px`)
        if (byGame && strafe.length > 0) {
            const note = make('em', 'the game holds it')
            const top = Math.min(...strafe.map(({ y, r }) => y - r))
            const from = Math.min(...strafe.map(({ x: at, r }) => at - r))
            note.style.left = `${from}px`
            note.style.top = `${top - 24}px`
            root.append(note)
        }
    }
    for (const element of [root, bar]) {
        new ResizeObserver(place).observe(element)
    }

    const slideThumb = (turnDeg: number, elapsedMs: number): void => {
        // On a phone as far as a drag that gets no help: with help the viewer's own goes further for the same turn.
        const perPx = DRAG_DEG_PER_PX * (look?.hand === 'keys' ? 1 : (look?.dragSpeed ?? 1))
        if (liftMs > 0) {
            liftMs -= elapsedMs
        } else {
            x -= turnDeg / perPx
        }
        if (Math.abs(x) > STROKE_PX) {
            // Off the glass, and down again on the other side, to have room.
            x = -Math.sign(x) * STROKE_PX * 0.5
            liftMs = LIFT_MS
        }
        const at = Math.round(x)
        const state = `${at} ${liftMs > 0}`
        if (state !== written) {
            written = state
            thumb.style.transform = `translateX(${at}px)`
            thumb.classList.toggle('lifted', liftMs > 0)
            trail.style.transform = `scaleX(${(at / STROKE_PX).toFixed(3)})`
        }
    }
    const pushSticks = (keys: number, turnDeg: number, elapsedMs: number): void => {
        const share = Math.min(1, Math.abs(turnDeg / Math.max(1, elapsedMs)) * (1000 / LOOK_DEG_PER_S))
        // A stick turns by the square of how far it is pushed.
        const goal = -Math.sign(turnDeg) * Math.sqrt(share)
        pushed += (goal - pushed) * (1 - Math.exp(-elapsedMs / STICK_EASE_MS))
        const side = (keys & LEFT) === 0 ? ((keys & RIGHT) === 0 ? 0 : 1) : -1
        const at = Math.round(pushed * STICK_PX)
        const state = `${at} ${side}`
        if (state !== written) {
            written = state
            stick.style.transform = `translateX(${at}px)`
            strafeStick.style.transform = `translateX(${side * STICK_PX}px)`
            strafeStick.classList.toggle('on', side !== 0)
        }
    }

    return {
        show(next) {
            look = next
            root.hidden = next === null
            x = 0
            liftMs = 0
            pushed = 0
            place()
        },
        draw(keys, turnDeg, elapsedMs) {
            if (look === null) {
                return
            }
            if (keys !== held) {
                held = keys
                // One thumb has both buttons, and it is on one of them.
                const seen = byThumbs(look.hand) && (keys & JET) !== 0 ? keys & ~SKI : keys
                for (const { element, bit } of lamps) {
                    element.classList.toggle('on', (seen & bit) !== 0)
                }
            }
            if (look.hand === 'gamepad') {
                pushSticks(keys, turnDeg, elapsedMs)
            } else {
                slideThumb(turnDeg, elapsedMs)
            }
        },
    }
}
