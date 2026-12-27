import type { Against, Choices } from './choices.ts'
import { isHills, modeOf } from './choices.ts'
import { make, makeButton, makeOption } from './dom.ts'
import { MODES, PLACES } from './lists.ts'
import type { Row } from './rivals.ts'
import { createSheet } from './sheet.ts'
import { BOT, fastestOf, surfersOf } from './surfers.ts'
import type { Surfer } from './surfers.ts'

export interface PlaySheetActions {
    /** Fastest first, the player among them once they have a time. */
    rows: () => { rows: Row[]; next: Row | null }
    /** Whose ghost it is in fact: 'best' is the bot until there is a best. */
    against: () => Against
    /** The player's best with lights to collect, in words, or ''. */
    lights: () => string
    /** A mode or a rival was chosen. */
    chose: () => void
    play: () => void
    watch: (who: Against) => Promise<void>
}

/** Two doors on the first screen lead here: what Play plays, and whom to watch. */
export type Door = 'play' | 'watch'

export interface PlaySheet {
    open: (door: Door) => void
    /** Another number each time it opens, and null while it is closed. */
    opening: () => number | null
    /** Somebody on the board got faster. */
    refresh: () => void
}

const CURVE = { width: 64, height: 18, pad: 2 }
/** A best time coming down, try by try. No axis: it only says who is still getting faster. */
const drawCurve = (curve: readonly number[]): SVGSVGElement => {
    const space = 'http://www.w3.org/2000/svg'
    const svg = document.createElementNS(space, 'svg')
    const { width, height, pad } = CURVE
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
    svg.setAttribute('aria-hidden', 'true')
    const top = Math.max(...curve)
    const low = Math.min(...curve)
    if (top > low) {
        const line = document.createElementNS(space, 'polyline')
        const points = curve.map((ms, i) => {
            const x = pad + ((width - pad * 2) * i) / (curve.length - 1)
            const y = pad + ((height - pad * 2) * (top - ms)) / (top - low)
            return `${x.toFixed(1)},${y.toFixed(1)}`
        })
        line.setAttribute('points', points.join(' '))
        svg.append(line)
    }
    return svg
}

const NOBODY: Surfer = {
    who: 'nobody',
    name: 'Nobody',
    about: '',
    curve: [],
    timeMs: null,
    time: 'only you and the clock',
    ready: false,
}

/**
 * Everybody who surfs here, fastest first, each to watch or to race with one press. Over them, on the way to play, the
 * modes. Both lists scroll, so both can grow.
 */
export const createPlaySheet = (choices: Choices, actions: PlaySheetActions): PlaySheet => {
    const sheet = createSheet('', 'plays')
    const modes = make('div', '', 'modes')
    const board = make('section', '', 'board')
    const play = makeButton('Play', 'play', () => {
        sheet.close()
        actions.play()
    })
    sheet.body.append(modes, board)

    let door: Door = 'play'
    let openings = 0
    let drawn = ''
    /** Who is where in the list. It stays while the sheet is open: a row that moves would take somebody else's press. */
    let order: Against[] = []
    /** Tries come in several times a second while everybody catches up. A list swapped under a thumb eats the tap. */
    let pressed = false
    let late = false
    /** Whose run is on its way. */
    let coming: Against | null = null
    board.addEventListener('pointerdown', () => {
        pressed = true
    })
    for (const type of ['pointerup', 'pointercancel']) {
        globalThis.addEventListener(type, () => {
            // After the click, which comes right behind.
            setTimeout(() => {
                pressed = false
                if (late) {
                    refresh()
                }
            }, 50)
        })
    }

    const drawModes = (): void => {
        // On skis there is only the race, and one is no choice.
        modes.hidden = door === 'watch' || isHills(choices.course)
        const now = modeOf(choices)
        modes.replaceChildren(
            ...MODES.map(({ id, name, about }) =>
                makeOption(name, about, id === now, () => {
                    choices.mode = id
                    actions.chose()
                    draw()
                }),
            ),
        )
        const on = modes.querySelector<HTMLElement>('[aria-pressed="true"]')
        modes.scrollLeft = on === null ? 0 : on.offsetLeft - (modes.clientWidth - on.offsetWidth) / 2
    }

    const watchButton = ({ who, name, ready }: Surfer, label: string): HTMLButtonElement => {
        // Their run is played again first. That is quick, but not always.
        const button = makeButton(coming === who ? 'Wait' : label, 'watch', () => {
            coming = who
            pressed = false
            refresh()
            void actions.watch(who).finally(() => {
                coming = null
                refresh()
            })
        })
        button.disabled = !ready || coming !== null
        button.setAttribute('aria-label', `Watch ${who === 'bot' ? 'the bot' : name}`)
        return button
    }
    const raceButton = ({ who, name, ready }: Surfer): HTMLButtonElement => {
        const button = makeButton(who === 'nobody' ? 'Play' : 'Race', 'race', () => {
            choices.against = who
            choices.mode = null
            actions.chose()
            sheet.close()
            actions.play()
        })
        button.disabled = !ready && who !== 'nobody'
        button.setAttribute('aria-label', who === 'nobody' ? 'Play alone' : `Race ${who === 'bot' ? 'the bot' : name}`)
        return button
    }

    const drawSurfer = (one: Surfer, tags: string[], chosen: boolean): HTMLElement => {
        const item = make('li', '', 'rival')
        item.dataset['who'] = one.who
        const words = make('div')
        const name = make('strong', one.name)
        if (door === 'play') {
            name.append(drawCurve(one.curve))
        }
        const time = make('span', one.time)
        time.append(...tags.map((tag) => make('em', tag)), ...(chosen ? [make('em', 'your rival', 'yours')] : []))
        words.append(name, time)
        item.append(words)
        if (one.who !== 'nobody') {
            item.append(watchButton(one, 'Watch'))
        }
        item.append(raceButton(one))
        return item
    }

    const refresh = (): void => {
        if (!sheet.root.open) {
            return
        }
        late = pressed
        if (pressed) {
            return
        }
        const collects = door === 'play' && modeOf(choices) !== null
        sheet.foot.replaceChildren(...(collects ? [play] : []))
        if (collects) {
            drawn = ''
            const best = actions.lights()
            const watch = make('div', '', 'watch-lights')
            watch.append(watchButton(BOT, 'Watch the bot'))
            board.replaceChildren(
                make('h3', 'Against'),
                make('p', best === '' ? 'Your own best, once you have one.' : `Your own best: ${best}.`, 'lights-best'),
                watch,
            )
            return
        }
        const { rows, next } = actions.rows()
        const against = door === 'play' ? actions.against() : null
        const state = JSON.stringify([rows, next?.id, against, coming])
        if (state === drawn) {
            return
        }
        drawn = state
        const surfers = [...surfersOf(rows), ...(door === 'play' ? [NOBODY] : [])]
        order.push(...surfers.map(({ who }) => who).filter((who) => !order.includes(who)))
        const fastest = fastestOf(surfers)?.who
        const held = document.activeElement?.getAttribute('aria-label') ?? ''
        const list = make('ol')
        for (const who of order) {
            const one = surfers.find((other) => other.who === who)
            if (one !== undefined) {
                const tags = [who === fastest ? 'fastest here' : '', next?.id === who ? 'next to beat' : '']
                list.append(drawSurfer(one, tags.filter(Boolean), who === against))
            }
        }
        const now = surfers.find(({ who }) => who === against)
        const heading = make('h3', 'Against')
        if (now !== undefined) {
            // Their row can be further down than a phone shows.
            heading.append(make('span', `now ${now.who === 'best' ? 'your best' : now.name.replace(/^(The|Nobody)/u, (word) => word.toLowerCase())}`))
        }
        board.replaceChildren(...(door === 'play' ? [heading] : []), list)
        board.dataset['busy'] = String(rows.some(({ busy }) => busy))
        if (held !== '') {
            board.querySelector<HTMLElement>(`[aria-label="${held}"]`)?.focus({ preventScroll: true })
        }
    }

    const draw = (): void => {
        drawModes()
        refresh()
    }

    return {
        open(through) {
            door = through
            openings += 1
            drawn = ''
            order = []
            pressed = false
            coming = null
            const place = PLACES.find(({ id }) => id === choices.course)?.name ?? ''
            sheet.title(door === 'watch' ? `Watch a run on ${place}` : 'What do you play?')
            sheet.root.dataset['door'] = door
            sheet.open()
            draw()
            // The fastest is the first thing under a thumb, a key or a stick.
            board.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true })
        },
        opening: () => (sheet.root.open ? openings : null),
        refresh,
    }
}
