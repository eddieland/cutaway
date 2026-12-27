import './finish.css'
import type { Course } from '../core/course.ts'
import { mapOf, partName, seconds } from './arrival.ts'
import type { Line, Other, Part } from './arrival.ts'
import type { Against } from './choices.ts'
import { make, makeButton, makeTapButton } from './dom.ts'
import { clockText } from './hud.ts'
import { createSheet } from './sheet.ts'

export interface FinishActions {
    again: () => void
    leave: () => void
    /** Somebody's run at one ramp or gate. */
    watch: (who: Against, section: number) => Promise<void>
}

export interface Arrival {
    course: Course
    timeMs: number
    /** Against the best, and against the rival. */
    lines: Line[]
    parts: Part[]
    /** Who was faster, and where the most went. Null when nobody was. */
    learned: { teacher: Other; spot: Part } | null
}

export interface FinishScreen {
    /** Null takes it away. */
    /** `again` when the player comes back to it: then nothing arrives. */
    show: (arrival: Arrival | null, again?: boolean) => void
    shown: () => boolean
    /** Whether a press is meant for it by now. */
    settled: () => boolean
}

/** A thumb that was still surfing, or a key that hopped, lands on a screen that has only just come. */
const SETTLED_MS = 600

const drawMap = (course: Course, spot: number): SVGSVGElement => {
    const space = 'http://www.w3.org/2000/svg'
    const { width, height, sections } = mapOf(course)
    const svg = document.createElementNS(space, 'svg')
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
    svg.setAttribute('aria-hidden', 'true')
    // The spot last, so that it lies on top.
    for (const at of [...sections.keys()].toSorted((a, b) => Number(a === spot) - Number(b === spot))) {
        const line = document.createElementNS(space, 'polyline')
        line.setAttribute('points', sections[at]?.trim() ?? '')
        line.classList.toggle('here', at === spot)
        svg.append(line)
    }
    return svg
}

const lostText = ({ falls, lostMs }: Part): string => {
    const fell = falls === 0 ? '' : falls === 1 ? 'one fall, ' : `${falls} falls, `
    return `${fell}${seconds(lostMs ?? 0)}\u00A0s\u00A0lost`
}

/**
 * The end of the player's own run. Like the first screen it has a fixed number of parts: the time and two lines about
 * it, the one spot that cost the most, the way back into a run, and two doors. What else there is to know about the run
 * goes behind the first of them, ramp by ramp.
 */
export const createFinishScreen = (root: HTMLElement, actions: FinishActions): FinishScreen => {
    let since = 0
    const isSettled = (): boolean => performance.now() - since > SETTLED_MS
    const settled =
        (act: () => void): (() => void) =>
        () => {
            if (isSettled()) {
                act()
            }
        }
    const time = make('h2')
    const lines = [make('p'), make('p')]
    const words = make('div', '', 'finish-words')
    words.setAttribute('aria-live', 'polite')
    words.append(time, ...lines)

    let now: Arrival | null = null
    const sayOffer = (): void => {
        offer.textContent = now?.learned == null ? '' : `Watch ${now.learned.teacher.label} take it`
    }
    const watchAt = (section: number): void => {
        if (now?.learned != null) {
            sheet.close()
            // Their run is played again first, which can take a moment.
            offer.textContent = `${now.learned.teacher.label} gets ready`
            // Back to the offer when nobody came.
            void actions.watch(now.learned.teacher.who, section).then(sayOffer)
        }
    }
    const spot = makeTapButton('', 'finish-spot', settled(() => watchAt(now?.learned?.spot.section ?? 0)))
    const map = make('div', '', 'finish-map')
    const where = make('strong')
    const offer = make('span')
    const spotWords = make('div')
    spotWords.append(where, offer)
    spot.append(map, spotWords)

    const go = makeTapButton('Again', 'finish-again', settled(actions.again))
    const others = make('div', '', 'finish-others')
    const every = makeTapButton('', '', settled(() => openSheet()))
    every.setAttribute('aria-haspopup', 'dialog')
    others.append(every, makeTapButton('Leave', '', settled(actions.leave)))
    const next = make('div', '', 'finish-next')
    next.append(spot, go, others)
    root.append(words, next)
    // Space may still be down from the run. Its repeats must not press what has the focus now.
    root.addEventListener('keydown', (event) => {
        if (event.repeat) {
            event.preventDefault()
        }
    })

    const sheet = createSheet('', 'ramps')
    const openSheet = (): void => {
        if (now === null) {
            return
        }
        const { course, parts, learned } = now
        const list = make('ol')
        for (const part of parts) {
            const name = partName(course, part.section)
            const row = make('li', '', part.section === learned?.spot.section ? 'here' : '')
            const text = make('div')
            const { falls, lostMs } = part
            const took = make('span', clockText(part.ms))
            if (falls > 0) {
                took.append(make('em', falls === 1 ? 'one fall' : `${falls} falls`))
            }
            text.append(make('strong', name), took)
            row.append(text)
            if (learned !== null && lostMs !== null) {
                // After taking over, the ramps before it are the very same.
                const same = Math.abs(lostMs) < 5
                const by = make('b', same ? '' : `${lostMs > 0 ? '+' : '−'}${seconds(lostMs)}`, lostMs > 0 ? 'behind' : 'ahead')
                const watch = makeButton('Watch', 'watch', () => watchAt(part.section))
                watch.setAttribute('aria-label', `Watch ${learned.teacher.label} at ${name.toLowerCase()}`)
                row.append(by, watch)
            }
            list.append(row)
        }
        sheet.title(learned === null ? every.textContent : `Against ${learned.teacher.label}`)
        sheet.body.replaceChildren(list)
        sheet.open()
    }

    return {
        show(arrival, again = false) {
            now = arrival
            root.hidden = arrival === null
            if (arrival === null) {
                sheet.close()
                return
            }
            since = performance.now()
            root.classList.toggle('back', again)
            const { course, timeMs, learned } = arrival
            time.textContent = clockText(timeMs)
            time.classList.toggle('long', timeMs >= 60_000)
            for (const [i, line] of lines.entries()) {
                const { text = '', good = true } = arrival.lines[i] ?? {}
                line.textContent = text
                line.className = good ? 'ahead' : 'behind'
            }
            spot.hidden = learned === null
            if (learned !== null) {
                map.replaceChildren(drawMap(course, learned.spot.section))
                where.textContent = `${partName(course, learned.spot.section)}: ${lostText(learned.spot)}`
                sayOffer()
            }
            every.textContent = course.terrain === null ? 'Ramp by ramp' : 'Gate by gate'
            go.focus({ preventScroll: true })
        },
        shown: () => !root.hidden,
        settled: isSettled,
    }
}
