import { CLOSED_M, FINISH_M, createSlice, sliceAt } from '../core/wave.ts'
/** What the page draws: the time, the speed, and the whole wave as one small line with you on it. */
import { el, setText } from './dom.ts'

const NS = 'http://www.w3.org/2000/svg'
const WIDE = 1000
const TALL = 60

function svg(name: string, attributes: Record<string, string>): SVGElement {
    const node = document.createElementNS(NS, name)
    for (const [key, value] of Object.entries(attributes)) {
        node.setAttribute(key, value)
    }
    return node
}

const acrossOf = (x: number): number => Math.max(0, Math.min(1, x / FINISH_M)) * WIDE

export function createHud(root: HTMLElement, phone: boolean) {
    const hud = el('div', 'br-hud')
    const title = el('div', 'br-title', 'Breaker')
    const time = el('div', 'br-time')
    const clock = el('b', '', '0.00')
    const gap = el('span')
    time.append(clock, gap)
    const speed = el('div', 'br-speed')
    const speedText = el('b', '', '0')
    speed.append(speedText, el('span', '', 'km/h'))

    // The course as a line, eaten from the left by the break.
    const map = svg('svg', { viewBox: `0 -6 ${WIDE} ${TALL + 14}`, class: 'br-map', preserveAspectRatio: 'none' })
    const slice = createSlice()
    const points: string[] = []
    for (let x = 0; x <= FINISH_M; x += 14) {
        sliceAt(x, -1e6, slice)
        const y = TALL - (slice.heightM / 104) * TALL
        points.push(`${acrossOf(x).toFixed(1)},${y.toFixed(1)}`)
    }
    const shape = `0,${TALL} ${points.join(' ')} ${WIDE},${TALL}`
    const clip = svg('clipPath', { id: 'br-eaten' })
    const eaten = svg('rect', { x: '0', y: '-6', width: '0', height: String(TALL + 14) })
    clip.append(eaten)
    map.append(
        clip,
        svg('polygon', { points: shape, class: 'br-wave' }),
        svg('polygon', { points: shape, class: 'br-foam', 'clip-path': 'url(#br-eaten)' }),
    )
    const mapBox = el('div', 'br-mapbox')
    const you = el('i', 'br-you')
    const ghost = el('i', 'br-ghost')
    mapBox.append(map, ghost, you)

    const keys = el('div', 'br-keys')
    const away = el('kbd', '', 'A')
    const into = el('kbd', 'is-into', 'D')
    const mouse = el('i', 'br-mouse')
    keys.append(away, mouse, into)

    const end = el('div', 'br-end')
    const endTime = el('b')
    const endMore = el('span')
    const endAgain = el('em', '', phone ? 'tap to ride again' : 'click to ride again')
    end.append(endTime, endMore, endAgain)
    const mist = el('div', 'br-mist')
    const flash = el('div', 'br-flash')
    const why = el('div', 'br-why')
    hud.append(mist, title, time, speed, mapBox, keys, end, flash, why)
    root.append(hud)

    let shown = ''
    let paceMs = 0
    return {
        root,
        setMode(mode: 'wait' | 'ride' | 'home' | 'pause' | 'phone'): void {
            root.dataset['mode'] = mode
        },
        frame(
            timeS: number,
            speedMs: number,
            x: number,
            breakX: number,
            ghostX: number | null,
            gapS: number | null,
        ): void {
            setText(clock, timeS.toFixed(2))
            setText(speedText, String(Math.round(speedMs * 3.6)))
            // Against its own slow follower: is the board gaining or losing?
            paceMs += (speedMs - paceMs) * 0.05
            speed.classList.toggle('is-gaining', speedMs - paceMs > 1.6)
            speed.classList.toggle('is-losing', speedMs - paceMs < -1.6)
            setText(gap, gapS === null ? '' : `${gapS < 0 ? '−' : '+'}${Math.abs(gapS).toFixed(1)}`)
            gap.className = gapS !== null && gapS < 0 ? 'is-good' : 'is-bad'
            // The foam on the map is where the wave has closed: touch it and the ride is over.
            eaten.setAttribute('width', acrossOf(breakX - CLOSED_M).toFixed(1))
            you.style.left = `${acrossOf(x) / 10}%`
            ghost.hidden = ghostX === null
            ghost.style.left = `${acrossOf(ghostX ?? 0) / 10}%`
            const near = Math.max(0, Math.min(1, (70 - (x - breakX)) / 150))
            const next = near.toFixed(2)
            if (next !== shown) {
                shown = next
                mist.style.opacity = next
            }
        },
        press(side: number): void {
            into.classList.toggle('is-down', side > 0)
            away.classList.toggle('is-down', side < 0)
        },
        /** The keys leave once the hands know them. */
        learned(): void {
            keys.classList.add('is-gone')
        },
        fell(reason: string): void {
            setText(why, reason)
            flash.className = 'br-flash'
            why.className = 'br-why'
            // Reading a size makes the browser start the animation afresh.
            flash.getBoundingClientRect()
            flash.className = 'br-flash is-on'
            why.className = 'br-why is-on'
        },
        home(timeS: number, bestS: number | null, falls: number): void {
            setText(endTime, timeS.toFixed(2))
            const better = bestS === null || timeS < bestS
            const words = [
                better
                    ? bestS === null
                        ? 'first ride'
                        : `best by ${(bestS - timeS).toFixed(2)}`
                    : `best ${bestS.toFixed(2)}`,
                falls === 0 ? 'never fell' : `fell ${falls === 1 ? 'once' : `${falls} times`}`,
            ]
            setText(endMore, words.join(' · '))
        },
    }
}
