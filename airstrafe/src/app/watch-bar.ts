import './watch-bar.css'
import { make, makeButton, makeIconButton } from './dom.ts'

export interface WatchActions {
    leave: () => void
    /** Another surfer on this course, or this surfer on another course. */
    surfer: (by: 1 | -1) => void
    place: (by: 1 | -1) => void
    /** The run goes on from here, with the viewer's hands on it. */
    take: () => void
    play: () => void
    /** The hands and the words, on or off. */
    help: () => void
}

export interface Watched {
    name: string
    /** Their time here, and whether it is the fastest. */
    time: string
    place: string
    /** Whether the hands and the words are on, or null where there are none to show. */
    help: boolean | null
}

export interface WatchBar {
    bar: HTMLElement
    show: (on: boolean) => void
    say: (now: Watched) => void
}

/** A hand that points at the glass. */
const HAND = 'M9 13V5.6a1.6 1.6 0 0 1 3.2 0V11l5 1a2.2 2.2 0 0 1 1.8 2.5l-.7 4a3 3 0 0 1-3 2.5h-3a4 4 0 0 1-3-1.4l-3.9-4.2a1.5 1.5 0 0 1 2.2-2L9 13.6'

/** Over a run that somebody else surfs: who it is and where, and one press to change either or to play it yourself. */
export const createWatchBar = (root: HTMLElement, actions: WatchActions): WatchBar => {
    const name = make('strong')
    const time = make('span')
    const place = make('strong')
    const step = (what: string, parts: HTMLElement[], act: (by: 1 | -1) => void): HTMLElement => {
        const row = make('div', '', 'step')
        row.setAttribute('role', 'group')
        row.setAttribute('aria-label', what)
        const middle = make('div')
        middle.setAttribute('aria-live', 'polite')
        middle.append(...parts)
        row.append(
            makeIconButton('M15 5 8 12l7 7', `The ${what} before`, 'icon', () => act(-1)),
            middle,
            makeIconButton('m9 5 7 7-7 7', `The next ${what}`, 'icon', () => act(1)),
        )
        return row
    }
    const leave = makeIconButton('M6 6l12 12M18 6 6 18', 'Stop watching', 'icon watch-leave', actions.leave)
    const help = makeIconButton(HAND, 'Show how it is done', 'icon watch-help', actions.help)
    // Side by side, so that the bar keeps its height. What the second word says goes where there is no room for it.
    const twoWords = (first: string, second: string, className: string, act: () => void): HTMLButtonElement => {
        const button = makeButton(first, className, act)
        button.append(make('i', ` ${second}`))
        button.setAttribute('aria-label', `${first} ${second}`)
        return button
    }
    const both = make('div', '', 'watch-both')
    both.append(
        twoWords('Take over', 'here', 'watch-take', actions.take),
        twoWords('Play', 'this course', 'watch-play', actions.play),
    )
    const bar = make('div', '', 'watch-bar')
    bar.append(step('surfer', [name, time], actions.surfer), step('course', [place], actions.place), both)
    root.append(leave, bar, help)
    // What the run says has to stay clear of it.
    new ResizeObserver(() => {
        if (!root.hidden) {
            document.documentElement.style.setProperty('--watch-height', `${bar.offsetHeight}px`)
        }
    }).observe(bar)
    return {
        bar,
        show(on) {
            root.hidden = !on
        },
        say(now) {
            name.textContent = now.name
            time.textContent = now.time
            place.textContent = now.place
            help.hidden = now.help === null
            help.setAttribute('aria-pressed', String(now.help === true))
        },
    }
}
