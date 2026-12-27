/**
 * The page on a phone. The wave rides itself, and one button lets you ride it by tilting the phone. If the phone says
 * no, the page says so and the wave goes on riding itself.
 */
import { Tilt } from '../core/tilt.ts'
import type { Feel } from '../core/tilt.ts'
import { el, setText } from './dom.ts'
import type { Game } from './main.ts'
import { Awake, canTilt, feelMotion, keepChoice, readChoice } from './motion.ts'

/** For how long the middle follows the hand: at the start of a ride you fall through the air anyway. */
const START_S = 0.9
const TAP_S = 0.12
/** The hint leaves after this much leaning. */
const LEARNED_S = 4

const LEAN = 'Lean the phone to lean the board: into the wall and you climb, away and you drop.'
const COMPUTER = 'On a computer it is a mouse and a keyboard.'
const REFUSED =
    'The phone did not allow motion, so the wave goes on riding itself. To be asked again, close the browser all the way and open this page anew.'
const SILENT =
    'This browser does not say how the phone is tilted, so the wave goes on riding itself. Another browser may, or a computer with a mouse and a keyboard.'

const NAMES: Readonly<Record<Feel, string>> = { calm: 'Calm', normal: 'Normal', quick: 'Quick' }

const button = (className: string, text: string, press: () => void): HTMLButtonElement => {
    const node = el('button', className, text)
    node.type = 'button'
    node.addEventListener('click', (event) => {
        // A tap beside the buttons means something too.
        event.stopPropagation()
        press()
    })
    return node
}

/** To the phone's own share sheet, or the clipboard where there is none. True when it was copied. */
async function share(): Promise<boolean> {
    try {
        await navigator.share({ title: 'Breaker', url: location.href })
        return false
    } catch {
        await navigator.clipboard.writeText(location.href)
        return true
    }
}

export function openPhone(surface: HTMLElement, game: Game): void {
    let choice = readChoice()
    let stop: (() => void) | null = null
    let isAsking = false
    const tilt = new Tilt()
    const awake = new Awake()

    const words = el('p', '', canTilt() ? `${LEAN} ${COMPUTER}` : SILENT)
    words.setAttribute('role', 'status')
    const send = button('', 'Send the link to yourself', () => {
        void share().then((copied) => {
            setText(send, copied ? 'Link copied' : 'Send the link to yourself')
            return copied
        })
    })

    const start = async (): Promise<void> => {
        if (isAsking) {
            return
        }
        isAsking = true
        game.wake()
        const answer = await feelMotion(tilt, () => {
            tilt.setMiddle(START_S)
            if (game.mode === 'ride') {
                setText(paused, 'The screen turned')
                game.pause()
            }
        })
        isAsking = false
        if (typeof answer === 'string') {
            game.sleep()
            setText(words, answer === 'refused' ? REFUSED : SILENT)
            return
        }
        ;({ stop } = answer)
        choice = { ...choice, on: true }
        keepChoice(choice)
        surface.dataset['hands'] = 'tilt'
        tilt.setMiddle(START_S)
        game.takeTilt(tilt)
        if (document.hidden) {
            // Somebody looked elsewhere while the phone was asking.
            game.pause()
        }
    }
    const play = button('is-first', 'Tilt to play', () => void start())
    const box = el('div', 'br-phone')
    box.append(words)
    if (canTilt()) {
        box.append(play)
    }
    box.append(send)

    // During the ride: which way is which, and the way out.
    const hint = el('div', 'br-lean')
    const glass = el('i')
    const how = el('div')
    how.append(el('span', '', 'drop'), glass, el('span', '', 'climb'))
    const middle = el('small', '', 'Tap to make this the middle')
    hint.append(how, middle)
    const hold = button('br-hold', '', () => {
        setText(paused, 'Paused')
        game.pause()
    })
    hold.setAttribute('aria-label', 'Pause')

    const paused = el('b', '', 'Paused')
    const feels = el('div', 'br-feels')
    const showFeel = (): void => {
        tilt.feel = choice.feel
        for (const node of feels.children) {
            node.setAttribute('aria-pressed', String(node.textContent === NAMES[choice.feel]))
        }
    }
    const feelButton = (feel: Feel): HTMLButtonElement =>
        button('', NAMES[feel], () => {
            choice = { ...choice, feel }
            keepChoice(choice)
            showFeel()
        })
    feels.append(feelButton('calm'), feelButton('normal'), feelButton('quick'))
    showFeel()
    const panel = el('div', 'br-panel')
    const goOn = button('is-first', 'Go on', () => {
        tilt.setMiddle(START_S / 2)
        game.go()
    })
    const enough = button('', 'Stop tilting', () => {
        stop?.()
        choice = { ...choice, on: false }
        keepChoice(choice)
        delete surface.dataset['hands']
        setText(words, `${LEAN} ${COMPUTER}`)
        game.dropTilt()
    })
    panel.append(paused, el('span', '', 'How quickly the board answers a lean'), feels, goOn, enough)
    surface.append(box, hint, hold, panel)

    let leanedS = 0
    game.onMode = (mode) => {
        awake.set(mode === 'ride' && game.tilt !== null)
    }
    game.onFrame = (dtS) => {
        if (game.mode !== 'ride' || leanedS > LEARNED_S) {
            return
        }
        glass.style.rotate = `${tilt.roll.toFixed(3)}rad`
        leanedS += Math.abs(tilt.lean) > 0.1 ? dtS : 0
        hint.classList.toggle('is-gone', leanedS > LEARNED_S)
    }
    surface.addEventListener('click', () => {
        if (game.tilt === null) {
            // Who chose it once rides again with a tap anywhere. An iPhone still asks, and asks only after a tap.
            if (choice.on) {
                void start()
            }
        } else if (game.mode === 'ride') {
            // A question in front of the page may have stopped the sound.
            game.wake()
            tilt.setMiddle(TAP_S)
            setText(middle, 'This is the middle now')
            middle.classList.remove('is-set')
            middle.getBoundingClientRect()
            middle.classList.add('is-set')
        } else if (game.mode === 'home') {
            tilt.setMiddle(START_S)
            game.go()
        }
    })
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            setText(paused, 'Paused')
            game.pause()
            game.sleep()
        }
    })
}
