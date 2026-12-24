/** What the page draws and the renderer does not: the clock, the sentence, the ladder of tenths and the stamps. */
import { cssHex } from '@cutaway/core'
import { el, setText } from '@cutaway/shell'

import { layCorner } from './corner.ts'
import { CORNERS } from './corners.ts'
import { POSTERS } from './posters.ts'

/** The ladder's length in seconds: a newcomer's first good try is about three behind. A rung is a tenth. */
export const LADDER_S = 4
const RUNGS = LADDER_S * 10

export interface Result {
    readonly name: string
    /** Null when the car left the road or was helped: such a time does not count. */
    readonly timeS: number | null
    readonly betterS: number
    /** The best before this drive, and after it. */
    readonly beforeS: number | null
    readonly bestS: number | null
    readonly past: readonly number[]
    /** Driven with the car easing off by itself. */
    readonly eased: boolean
}

function stampPicture(id: string): SVGSVGElement {
    const spec = CORNERS.find((one) => one.id === id)
    const poster = POSTERS[id]
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 40 56')
    svg.setAttribute('preserveAspectRatio', 'none')
    if (spec === undefined || poster === undefined) {
        return svg
    }
    const corner = layCorner(spec)
    const points: [number, number][] = []
    for (let s = spec.turnInM - 38; s <= spec.turnOutM + 38; s += 3) {
        // The car comes in from below, as it does on the big print.
        points.push([-(corner.y[s] ?? 0), -(corner.x[s] ?? 0)])
    }
    const xs = points.map(([x]) => x)
    const ys = points.map(([, y]) => y)
    const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const scale = Math.min(25 / (maxX - minX), 38 / (maxY - minY))
    const path = points
        .map(([x, y], i) => {
            const px = 20 + (x - (minX + maxX) / 2) * scale
            const py = 28 + (y - (minY + maxY) / 2) * scale
            return `${i === 0 ? 'M' : 'L'}${px.toFixed(1)} ${py.toFixed(1)}`
        })
        .join('')
    svg.innerHTML =
        `<rect width="40" height="56" fill="${cssHex(poster.landA)}"/>` +
        `<rect width="40" height="13" fill="${cssHex(poster.skyTop)}"/>` +
        `<circle cx="29" cy="12" r="6" fill="${cssHex(poster.sun)}"/>` +
        `<path d="${path}" fill="none" stroke="${cssHex(poster.road)}" stroke-width="7"/>` +
        `<path d="${path}" fill="none" stroke="${cssHex(poster.paper)}" stroke-width="1"/>`
    return svg
}

/** Three stars for a drive within a fifth of a second of the better driver, two within half, one within one. */
export function starsFor(gapS: number): number {
    return gapS < 0.2 ? 3 : gapS < 0.5 ? 2 : gapS < 1 ? 1 : 0
}

export interface Front {
    readonly root: HTMLElement
    setMode: (mode: 'show' | 'drive' | 'review') => void
    setClock: (timeS: number, speed: number, deltaS: number | null) => void
    /** Put a result on the page; the sentence comes later, when the coach knows it. */
    result: (result: Result) => void
    say: (text: string, worthS: number, praise?: string) => void
    /** A word at a place on the glass, -1 to 1 both ways; an empty word takes it away. */
    sign: (word: string, x: number, y: number, size: number) => void
    /** Move the ladder's marker. Returns how many tenths have fallen so far. */
    ladder: (gapS: number) => number
    /** Full stars were driven alone, hollow ones with help. */
    stamps: (here: string, stars: (id: string) => { full: number; hollow: number }, next: string | null) => void
    /** How the two switches stand. */
    switches: (long: boolean, help: boolean) => void
    ink: (id: string) => void
    wipe: (change: () => void) => Promise<void>
    sorry: (text: string) => void
}

function formatGap(gapS: number): string {
    return `${gapS < 0 ? '−' : '+'}${Math.abs(gapS).toFixed(2)}`
}

/** Where on the ladder a gap is, in percent from the top. */
function heightOf(gapS: number): number {
    return 100 - (Math.max(-0.12, Math.min(LADDER_S, gapS)) / LADDER_S) * 100
}

export function createFront(
    root: HTMLElement,
    onStamp: (id: string) => void,
    onSwitch: (which: 'pedal' | 'help') => void,
): Front {
    const front = el('div', 'oc-front')
    const title = el('div', 'oc-title')
    title.append(el('span', '', 'One'), el('span', '', 'Corner'))
    const clock = el('div', 'oc-time')
    const clockText = el('div', '', '0.00')
    const delta = el('div', 'oc-delta')
    const pace = el('div', 'oc-pace')
    clock.append(clockText, pace, delta)

    const review = el('div', 'oc-review')
    const head = el('div', 'oc-head')
    const name = el('div', 'oc-name')
    const line = el('div', 'oc-result')
    const time = el('b')
    const against = el('span')
    const eased = el('em', '', 'with help')
    line.append(time, against, eased)
    head.append(name, line)
    const key = el('div', 'oc-key')
    const words = el('div')
    words.append(el('span', '', 'sliding'), el('span', '', 'at the limit'), el('span', '', 'grip to spare'))
    key.append(el('i'), words)
    const ladder = el('div', 'oc-ladder')
    const rungs = Array.from({ length: RUNGS + 1 }, (_, i) => {
        const rung = el('div', i % 5 === 0 ? 'oc-rung is-half' : 'oc-rung')
        rung.style.top = `${100 - (i / RUNGS) * 100}%`
        return rung
    })
    const dots = el('div', 'oc-dots')
    const you = el('div', 'oc-you')
    const goal = el('div', 'oc-goal')
    goal.style.top = '100%'
    ladder.append(...rungs, dots, goal, you)
    const sayBox = el('div', 'oc-say')
    const sayText = el('p')
    sayBox.append(sayText)
    review.append(head, key, ladder, sayBox)
    const stampRow = el('div', 'oc-stamps')
    const stampButtons = CORNERS.map((spec) => {
        const button = el('button')
        button.type = 'button'
        button.setAttribute('aria-label', spec.name)
        const stars = el('div', 'oc-stars')
        button.append(stampPicture(spec.id), stars)
        button.addEventListener('click', () => onStamp(spec.id))
        stampRow.append(button)
        return { id: spec.id, button, stars }
    })
    review.append(stampRow)
    const switchRow = el('div', 'oc-switches')
    const makeSwitch = (which: 'pedal' | 'help'): HTMLButtonElement => {
        const button = el('button', `oc-switch-${which}`)
        button.type = 'button'
        button.addEventListener('click', () => onSwitch(which))
        switchRow.append(button)
        return button
    }
    const pedalSwitch = makeSwitch('pedal')
    const helpSwitch = makeSwitch('help')
    const sign = el('div', 'oc-sign')
    sign.hidden = true
    const wipe = el('div', 'oc-wipe')
    front.append(title, clock, sign, review, switchRow, wipe)
    root.append(front)

    let ladderFrom = 0

    return {
        root,
        setMode(mode) {
            root.classList.toggle('is-show', mode === 'show')
            root.classList.toggle('is-drive', mode === 'drive')
            root.classList.toggle('is-review', mode === 'review')
            if (mode !== 'review') {
                sayBox.classList.remove('is-in')
            }
        },
        setClock(timeS, speed, deltaS) {
            setText(pace, `${Math.round(speed * 3.6)} km/h`)
            setText(clockText, timeS.toFixed(2))
            setText(delta, deltaS === null ? '' : formatGap(deltaS))
            delta.className = `oc-delta ${deltaS === null ? '' : deltaS <= 0 ? 'is-good' : 'is-bad'}`
        },
        result(result) {
            setText(name, result.name)
            setText(time, result.timeS === null ? 'off' : result.timeS.toFixed(2))
            const { beforeS, timeS } = result
            eased.hidden = !result.eased
            setText(against, timeS !== null && beforeS !== null ? formatGap(timeS - beforeS) : '')
            against.style.color = timeS !== null && beforeS !== null && timeS < beforeS ? '#7dffb0' : ''
            goal.replaceChildren(el('small', '', 'better driver'), result.betterS.toFixed(2))
            dots.replaceChildren(
                ...result.past.map((past) => {
                    const dot = el('i')
                    dot.style.top = `${heightOf(past - result.betterS)}%`
                    return dot
                }),
            )
            ladderFrom = Math.min(LADDER_S, beforeS === null ? LADDER_S : beforeS - result.betterS)
            you.hidden = result.bestS === null
        },
        sign(word, x, y, size) {
            sign.hidden = word === ''
            if (word !== '') {
                setText(sign, word)
                sign.style.left = `${50 + x * 50}%`
                sign.style.top = `${50 - y * 50}%`
                sign.style.scale = size.toFixed(2)
            }
        },
        say(text, worthS, praise) {
            sayText.replaceChildren(...(praise === undefined ? [] : [el('strong', '', praise)]), text)
            if (worthS >= 0.02) {
                sayText.append(el('em', '', `worth ${worthS.toFixed(2)} s`))
            }
            sayBox.classList.add('is-in')
        },
        ladder(gapS) {
            you.style.top = `${heightOf(gapS)}%`
            setText(you, formatGap(gapS))
            for (const [i, rung] of rungs.entries()) {
                rung.classList.toggle('is-passed', i / 10 <= ladderFrom + 1e-6 && i / 10 > gapS)
            }
            return Math.max(0, Math.floor((ladderFrom - gapS) * 10 + 1e-6))
        },
        stamps(here, stars, next) {
            for (const stamp of stampButtons) {
                stamp.button.classList.toggle('is-here', stamp.id === here)
                stamp.button.classList.toggle('is-next', stamp.id === next)
                const { full, hollow } = stars(stamp.id)
                setText(stamp.stars, '★'.repeat(full) + '☆'.repeat(Math.max(0, hollow - full)))
            }
        },
        switches(long, help) {
            setText(pedalSwitch, long ? 'long pedal' : 'short pedal')
            setText(helpSwitch, help ? 'help is on' : 'help is off')
            helpSwitch.classList.toggle('is-off', !help)
        },
        ink(id) {
            const poster = POSTERS[id]
            if (poster === undefined) {
                return
            }
            root.style.setProperty('--paper', cssHex(poster.paper))
            root.style.setProperty('--dark', cssHex(poster.shade))
            root.style.setProperty('--hot', cssHex(poster.curb))
            root.style.setProperty('--mark', cssHex(poster.mark))
        },
        async wipe(change) {
            wipe.className = 'oc-wipe is-on'
            await new Promise((resolve) => {
                setTimeout(resolve, 180)
            })
            change()
            wipe.className = 'oc-wipe is-off'
            setTimeout(() => {
                wipe.className = 'oc-wipe'
            }, 240)
        },
        sorry(text) {
            front.append(el('div', 'oc-sorry', text))
        },
    }
}
