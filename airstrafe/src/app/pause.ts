import './pause.css'
import { makeTapButton } from './dom.ts'

export interface PauseActions {
    resume: () => void
    restart: () => void
    leave: () => void
}

export interface PauseScreen {
    /** `at` is the clock, as text. */
    show: (on: boolean, at?: string) => void
    shown: () => boolean
}

/** Over the picture of a run that stands still: one way back into it that nobody can miss, and two ways out. */
export const createPauseScreen = (root: HTMLElement, { resume, restart, leave }: PauseActions): PauseScreen => {
    const title = document.createElement('h2')
    const go = makeTapButton('Resume', 'pause-resume', resume)
    const others = document.createElement('div')
    others.className = 'pause-others'
    others.append(makeTapButton('Restart', '', restart), makeTapButton('Leave', '', leave))
    root.append(title, go, others)
    // Space may still be down from the run. Its repeats must not press what has the focus now.
    root.addEventListener('keydown', (event) => {
        if (event.repeat) {
            event.preventDefault()
        }
    })
    return {
        show(on, at = '') {
            root.hidden = !on
            if (on) {
                title.textContent = `Paused at ${at}`
                go.focus({ preventScroll: true })
            }
        },
        shown: () => !root.hidden,
    }
}

/** Three beats to find the buttons again. */
const BEATS = 3
const BEAT_MS = 700
export const COUNT_IN_MS = BEATS * BEAT_MS
/** What the count says with this much of it left. */
export const beatAt = (leftMs: number): number => Math.ceil(leftMs / BEAT_MS)
