import './home.css'
import { make, makeButton, makeIconButton } from './dom.ts'
import { PLACES } from './lists.ts'

export interface HomeActions {
    /** The place that is chosen, as an index into PLACES. */
    at: () => number
    /** Another place was swiped to. */
    travel: (to: number) => void
    /** Who or what Play plays against. */
    line: () => string
    play: () => void
    openPlays: () => void
    openWatch: () => void
    /** Has never played nor watched: the line over Play offers a run to watch. */
    isNew: () => boolean
    watchFirst: () => void
}

export interface Home {
    show: (on: boolean) => void
    /** The line above Play changed. */
    refresh: () => void
    /** To the next place, or the one before. */
    turn: (by: 1 | -1) => void
    hidden: () => boolean
    /** Play was pressed and somebody is not ready yet. Null once they are. */
    wait: (why: string | null) => void
    waits: () => boolean
}

/** More places than this and the dots say less than a number does. */
const MOST_DOTS = 7
/** A finger that moved this far sideways is not a tap any more. */
const DRAG_FROM = 10
const TURN_FROM = 48
const EYE = 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6'

/**
 * The first screen. The game itself fills it, and it holds five things: a place, the way to the next one, a line that
 * says what Play plays, Play, and Watch. It has a fixed number of parts whatever the game grows to: see the README.
 */
export const createHome = (root: HTMLElement, actions: HomeActions): Home => {
    const name = make('h1')
    const about = make('p')
    const words = make('div', '', 'place-words')
    words.setAttribute('aria-live', 'polite')
    words.append(name, about)
    const pager = make('div', '', 'pager')
    const marks = make('div', '', 'marks')
    const turn = (by: 1 | -1): void => {
        const to = (actions.at() + by + PLACES.length) % PLACES.length
        actions.travel(to)
        draw()
        words.style.setProperty('--from', `${by * 48}px`)
        words.classList.remove('arrives')
        // Reading a size makes the browser start the animation again.
        void words.offsetWidth
        words.classList.add('arrives')
    }
    pager.append(
        makeIconButton('M15 5 8 12l7 7', 'The place before', 'icon', () => turn(-1)),
        marks,
        makeIconButton('m9 5 7 7-7 7', 'The next place', 'icon', () => turn(1)),
    )
    const place = make('section', '', 'place')
    place.append(words, pager)

    const line = makeButton('', 'line', () => (actions.isNew() ? actions.watchFirst() : actions.openPlays()))
    const said = make('span')
    line.append(said)
    line.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>')
    const play = makeButton('Play', 'play', actions.play)
    const watch = makeButton('Watch', 'watch-door', actions.openWatch)
    watch.setAttribute('aria-haspopup', 'dialog')
    watch.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${EYE}"/></svg>`)
    const both = make('div', '', 'both')
    both.append(play, watch)
    const start = make('section', '', 'start')
    start.append(line, both)
    root.append(place, start)

    const refresh = (): void => {
        const isNew = actions.isNew()
        const text = isNew ? 'First time? Watch a run first' : actions.line()
        line.classList.toggle('offer', isNew)
        if (said.textContent !== text) {
            said.textContent = text
        }
    }
    const draw = (): void => {
        const at = actions.at()
        const { name: title = '', about: says = '' } = PLACES[at] ?? {}
        name.textContent = title
        about.textContent = says
        marks.setAttribute('aria-label', `${at + 1} of ${PLACES.length}`)
        marks.setAttribute('role', 'img')
        if (PLACES.length <= MOST_DOTS) {
            marks.replaceChildren(...PLACES.map((_, i) => make('i', '', i === at ? 'here' : '')))
        } else {
            marks.textContent = `${at + 1} / ${PLACES.length}`
        }
        refresh()
    }

    // A swipe anywhere, buttons included. The words follow the finger, so that it is seen to work before it is done.
    let from: { id: number; x: number; y: number } | null = null
    let dragged = false
    let seen = false
    const settle = (): void => {
        from = null
        words.style.removeProperty('translate')
        words.style.removeProperty('opacity')
    }
    root.addEventListener('pointerdown', (event) => {
        if (event.isPrimary && event.button === 0) {
            from = { id: event.pointerId, x: event.clientX, y: event.clientY }
            dragged = false
        }
    })
    root.addEventListener('pointermove', (event) => {
        if (from === null || event.pointerId !== from.id) {
            return
        }
        const x = event.clientX - from.x
        if (!dragged && Math.abs(x) > DRAG_FROM && Math.abs(x) > Math.abs(event.clientY - from.y)) {
            dragged = true
            root.setPointerCapture(event.pointerId)
        }
        if (dragged) {
            words.style.translate = `${x * 0.6}px`
            words.style.opacity = String(Math.max(0.25, 1 - Math.abs(x) / 260))
        }
    })
    root.addEventListener('pointerup', (event) => {
        if (from !== null && event.pointerId !== from.id) {
            return
        }
        const x = from === null ? 0 : event.clientX - from.x
        settle()
        if (dragged && Math.abs(x) > TURN_FROM) {
            turn(x < 0 ? 1 : -1)
        }
    })
    root.addEventListener('pointercancel', (event) => {
        if (event.pointerId === from?.id) {
            settle()
        }
    })
    // The click that ends a swipe is not a press.
    root.addEventListener(
        'click',
        (event) => {
            if (dragged && event.detail !== 0) {
                event.preventDefault()
                event.stopPropagation()
            }
            dragged = false
        },
        { capture: true },
    )

    return {
        show(on) {
            root.hidden = !on
            if (on) {
                settle()
                draw()
                // Not on the first look: a frame around it would puzzle whoever has no keyboard. Enter plays anyway.
                if (seen) {
                    play.focus({ preventScroll: true })
                }
                seen = true
            }
        },
        refresh,
        turn,
        hidden: () => root.hidden !== false,
        wait(why) {
            play.textContent = why ?? 'Play'
            play.classList.toggle('waits', why !== null)
        },
        waits: () => play.classList.contains('waits'),
    }
}
