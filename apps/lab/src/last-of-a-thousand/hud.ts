import { el, setText } from '@cutaway/shell'

import { icon, title } from './lettering.ts'
import type { icons } from './lettering.ts'
import type { Race } from './race.ts'

export type Mode = 'grid' | 'running' | 'paused' | 'finished'

function button(name: keyof typeof icons, label: string): HTMLButtonElement {
    const b = el('button', name)
    b.type = 'button'
    b.ariaLabel = label
    b.title = label
    b.innerHTML = icon(name)
    return b
}

const two = (value: number): string => String(value).padStart(2, '0')
const digits = Array.from({ length: 1001 }, (_, i) => (i === 1000 ? '1,000' : String(i)))
const times = Array.from({ length: 181 }, (_, i) => `${Math.floor(i / 60)}:${two(i % 60)}`)

export class Hud {
    readonly root = el('div', 'hud')
    readonly sound = button('sound', 'Sound (M)')
    readonly restart = button('restart', 'Restart (R)')
    readonly pause = button('pause', 'Pause (P)')
    readonly left = button('left', 'Steer left')
    readonly right = button('right', 'Steer right')
    readonly brake = button('brake', 'Brake')
    readonly play = button('play', 'Race (Enter)')
    private readonly wordmark = el('h1', 'wordmark')
    private readonly cue = el('div', 'cue')
    private readonly place = el('strong')
    private readonly timer = el('strong')
    private readonly speed = el('strong')
    private readonly gear = el('span', 'gear')
    private readonly fill = el('div', 'fill')
    private readonly streak = el('div', 'streak')
    private readonly summary = el('section', 'summary')
    private readonly launch = el('span')
    private readonly dial = el('div', 'dial')
    private previous = 1000
    private lastPass = -2
    private gained = 0

    constructor() {
        const position = el('div', 'position')
        const label = el('div', 'label', 'Position')
        position.append(label, this.place, el('span', 'total', ' / 1,000'))
        const clock = el('div', 'clock')
        clock.innerHTML = icon('clock')
        clock.append(this.timer)
        this.wordmark.innerHTML = title
        const tools = el('div', 'tools')
        tools.append(this.pause, this.sound, this.restart)
        const speedometer = el('div', 'speed')
        speedometer.append(this.gear, this.speed, el('span', 'unit', 'KM/H'))
        const draft = el('div', 'draft')
        const track = el('div', 'track')
        track.append(this.fill)
        draft.innerHTML = icon('slip')
        draft.append(track)
        this.dial.append(speedometer, draft)
        const touch = el('div', 'thumbs')
        touch.append(this.left, this.right, this.brake)
        this.cue.innerHTML = icon('slip') + icon('slip')
        this.cue.ariaHidden = 'true'
        this.root.append(this.cue)
        this.play.append(this.launch)
        this.root.append(this.wordmark, position, this.streak, clock, tools, this.dial, touch, this.play, this.summary)
    }

    mode(mode: Mode, race: Race): void {
        this.root.dataset.mode = mode
        this.previous = race.place
        this.gained = 0
        this.lastPass = -2
        this.streak.hidden = true
        const finished = mode === 'finished'
        const paused = mode === 'paused'
        this.summary.hidden = !finished && !paused
        if (finished) {
            const rank = el('strong', 'result', digits[race.place])
            const delta = el('div', 'count', `${1000 - race.place} places gained`)
            this.summary.replaceChildren(el('div', 'label', 'Final position'), rank, delta)
        } else if (paused) {
            this.summary.replaceChildren(el('strong', 'result', 'Paused'))
        }
        this.launch.textContent = finished ? 'Again' : paused ? 'Resume' : 'Race'
        this.play.ariaLabel = this.launch.textContent
        this.play.title = `${this.launch.textContent} (Enter)`
        this.update(race)
    }

    update(race: Race): void {
        const { place, player, timeS } = race
        setText(this.place, digits[place] ?? '')
        const left = Math.ceil(180 - timeS)
        setText(this.timer, times[left] ?? '')
        this.timer.classList.toggle('urgent', left < 11)
        setText(this.speed, digits[Math.round(player.speed * 3.6)] ?? '')
        setText(this.gear, digits[Math.ceil(player.speed / 17)] ?? '')
        this.dial.classList.toggle('lit', race.boost > 0)
        this.dial.classList.toggle('towing', race.draft > 0.34)
        this.cue.hidden =
            race.timeS > 10 || race.draft <= 0.34 || race.boost > 0 || this.root.dataset.mode !== 'running'
        this.fill.style.transform = `scaleX(${Math.max(race.boost, race.draft)})`
        if (place < this.previous) {
            this.gained += this.previous - place
            this.lastPass = timeS
            this.streak.hidden = false
            setText(this.streak, `▲ ${this.gained}`)
        } else if (place > this.previous || timeS - this.lastPass > 0.85) {
            this.streak.hidden = true
            this.gained = 0
        }
        this.previous = place
    }
}
