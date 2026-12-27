import { beatSec, tickMs } from '../clock.ts'
import { stress } from './cost.ts'
import { rate } from './forge.ts'
import { note } from './mix.ts'
import type { Note } from './mix.ts'
import { describe, Output } from './output.ts'
import { places, PlaceScore } from './place.ts'
import type { Place } from './place.ts'
import { bands, curve, wave } from './plots.ts'
import { render } from './render.ts'
import { pictures } from './sheet.ts'
import { trial } from './trial.ts'
import { cues, instrument, signal } from './voices.ts'
import type { Cue } from './voices.ts'
import { crowd, threeSeconds, walk, where } from './walk.ts'

function find<T extends HTMLElement>(selector: string, kind: new () => T) {
    const item = document.querySelector(selector)
    if (!(item instanceof kind)) {
        throw new TypeError(selector)
    }
    return item
}
function el(selector: string) {
    return find(selector, HTMLElement)
}
function ink(id: string) {
    const c = find(id, HTMLCanvasElement).getContext('2d')
    if (!c) {
        throw new Error('Canvas unavailable')
    }
    c.clearRect(0, 0, c.canvas.width, c.canvas.height)
    return c
}
const audio = new Output()
const panel = find('dialog', HTMLDialogElement)
el('#settings').addEventListener('click', () => panel.showModal())
for (const id of ['effects', 'music'] as const) {
    const input = find(`#${id}`, HTMLInputElement)
    input.value = String(audio.levels[id] * 100)
    input.addEventListener('input', () => {
        audio.levels[id] = input.valueAsNumber / 100
        audio.save()
        if (audio.awake) {
            audio.wake()
        }
    })
}
for (const id of ['phone', 'captions'] as const) {
    const input = find(`#${id}`, HTMLInputElement)
    input.checked = audio.levels[id]
    input.addEventListener('change', () => {
        audio.levels[id] = input.checked
        audio.save()
    })
}

const tour = el('#tour')
const bar = el('aside')
const caption = el('#caption')
const current = el('#current')
const counter = el('time')
const progress = find('progress', HTMLProgressElement)
const needle = el('#needle')
const tabBar = el('#tabs')
const bank = el('#sounds')
const strip = threeSeconds()
el('#tick-length').textContent = String(tickMs)
for (let i = 0; i <= strip.length; i++) {
    const label = document.createElement('span')
    label.textContent = (i * beatSec).toFixed(1) + (i === strip.length ? ' s' : '')
    el('.ruler').append(label)
}
el('#frames').innerHTML = pictures()
wave(ink('#fight'), render(strip), '#ebb95e', 1.65)
let timer: ReturnType<typeof setInterval> | undefined
const endTrial = trial(el('#trial'), audio, stop)

function stop() {
    endTrial()
    clearInterval(timer)
    audio.clear()
    bar.hidden = true
    needle.hidden = true
    tour.setAttribute('aria-pressed', 'false')
    el('#tour span').textContent = 'Play the walk'
}
function clock(s: number) {
    return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
}

// Schedule ahead of the paint clock. A hidden tab skips missed ticks instead of catching up in a burst.
function play(title: string, next: () => Note[], length: number, mode: 'walk' | 'strip' | 'cue' | 'place') {
    stop()
    audio.wake()
    bar.hidden = false
    caption.textContent = ''
    current.textContent = title
    if (mode === 'walk') {
        tour.setAttribute('aria-pressed', 'true')
        el('#tour span').textContent = 'Stop the walk'
    }
    needle.hidden = mode !== 'strip'
    const start = Number(document.timeline.currentTime) / 1000
    const origin = audio.now
    const silentClock = audio.silentClock
    let sent = -1
    let shown = -1
    let line = ''
    let silent = 0
    const update = () => {
        const elapsed =
            silentClock || audio.failed ? Number(document.timeline.currentTime) / 1000 - start : audio.now - origin
        if (elapsed >= length) {
            stop()
            return
        }
        const beat = Math.floor(elapsed / beatSec)
        if (sent < beat || (sent === beat && elapsed + 0.115 >= (beat + 1) * beatSec)) {
            const at = Math.floor((elapsed + 0.115) / beatSec)
            if (at * beatSec < length) {
                let events: Note[] = []
                while (sent < at) {
                    events = next()
                    sent++
                }
                audio.send(events, Math.max(0, sent * beatSec - elapsed), false)
                line = describe(events)
            }
        }
        if (shown !== beat) {
            shown = beat
            if (mode === 'walk') {
                current.textContent = places[where(beat)]
            }
            if (line || ++silent > 2) {
                caption.textContent = line || 'Rest'
                silent = 0
            }
        }
        if (audio.failed) {
            caption.textContent = 'Audio unavailable · try HTTPS or localhost'
        }
        if (!audio.levels.effects && !audio.levels.music) {
            caption.textContent = `Silent · ${line || 'Rest'}`
        }
        progress.value = Number.isFinite(length) ? elapsed / length : (elapsed % beatSec) / beatSec
        counter.textContent = clock(elapsed) + (Number.isFinite(length) ? ` / ${clock(length)}` : '')
        if (mode === 'strip') {
            needle.style.left = `${(elapsed / length) * 100}%`
        }
    }
    update()
    timer = setInterval(update, 25)
}
function sequence(label: string, rows: Note[][], mode: 'strip' | 'walk' | 'cue', duration = rows.length * beatSec) {
    let at = 0
    play(label, () => rows[at++] ?? [], duration, mode)
}
tour.addEventListener('click', () => {
    if (tour.getAttribute('aria-pressed') === 'true') {
        stop()
    } else {
        sequence('The crossing', walk(), 'walk')
    }
})
el('#stop').addEventListener('click', stop)
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.open) {
        stop()
    }
})
el('#sheet').addEventListener('click', () => sequence('Malt rook', strip, 'strip'))
el('#crowd').addEventListener('click', () =>
    sequence(
        'Twelve swings',
        [
            crowd(),
            [...crowd(), note('nip', 'warning', 0.113)],
            [...crowd(), note('answer', 'ready')],
            [...crowd(), note('crush', 'warning', 0.113)],
            [note('miss')],
            [],
        ],
        'cue',
    ),
)

const hints: Record<Place, string> = {
    dusk: 'The tower lets go. A small bell holds the fifth above the last work on the bank.',
    noon: 'A long A over the square. Wood and stone answer it across the market.',
    night: 'Try the gaps. A distant cracked bell and reeds carry across the sleeping town.',
    island: 'A line draws tight, a sail fills and water strikes the hull.',
    river: 'Listen for stone and the glass flask over the washing water.',
    yard: 'Boots on paving, wooden practice blades and the occasional glancing edge.',
    road: 'Loose bells travel ahead of the hoof. Listen for the change in distance.',
}
function inspect(label: string, pcm: Float32Array, hint: string) {
    el('#title').textContent = label
    el('#seconds').textContent = `${(pcm.length / rate).toFixed(2)} s`
    wave(ink('#wave'), pcm, '#efbd69', 1.15)
    bands(ink('#bands'), pcm, '#77c2b0')
    curve(ink('#curve'), pcm, '#e98d63')
    el('#hint').textContent = hint
}
function showPlace(id: Place, sound: boolean) {
    const score = new PlaceScore()
    const next = () => score.beat(id, false, -1, true)
    if (sound) {
        play(places[id], next, Infinity, 'place')
    }
    const preview = new PlaceScore()
    inspect(
        places[id],
        render(Array.from({ length: 16 }, () => preview.beat(id, false, -1, true))),
        `${hints[id]} Plots show the opening only. Plays until stopped.`,
    )
}
function showCue(id: Cue, sound: boolean) {
    const raw = signal(id)
    const label = instrument(id).label
    if (sound) {
        sequence(label, [[note(id)]], 'cue', Math.max(0.75, raw.length / rate))
    }
    const hint =
        id === 'cast'
            ? 'Listen for the 110 Hz hum below the 220 Hz prime, the minor third and the fifth.'
            : id === 'hand'
              ? 'The hand touches the rim at 370 ms. Compare the open tower.'
              : 'One isolated voice at its original level, before the mix.'
    inspect(label, raw, hint)
}
function choose(parent: HTMLElement, button: HTMLElement) {
    for (const child of parent.children) {
        child.setAttribute('aria-pressed', String(child === button))
    }
}
let replay = () => {}
function add(label: string, duration: string, show: (sound: boolean) => void) {
    const button = document.createElement('button')
    button.innerHTML = `<i></i>${label}<span>${duration}</span>`
    bank.append(button)
    const select = (audible: boolean) => {
        choose(bank, button)
        replay = () => show(true)
        show(audible)
    }
    if (bank.childElementCount === 1) {
        select(false)
    }
    button.addEventListener('click', () => select(true))
}
el('#replay').addEventListener('click', () => replay())
function selectTab(button: HTMLElement, group: string) {
    choose(tabBar, button)
    bank.replaceChildren()
    bank.scrollTop = 0
    if (group === 'Places') {
        for (const id of Object.keys(places).filter((k): k is Place => Object.hasOwn(places, k))) {
            add(places[id], 'Live', (sound) => showPlace(id, sound))
        }
    } else {
        for (const id of cues) {
            const item = instrument(id)
            if (item.group === group) {
                add(item.label, `${(signal(id).length / rate).toFixed(2)} s`, (sound) => showCue(id, sound))
            }
        }
    }
}
for (const group of new Set([...cues.map((id) => instrument(id).group), 'Places'])) {
    const button = document.createElement('button')
    button.textContent = group
    tabBar.append(button)
    button.addEventListener('click', () => selectTab(button, group))
}
const first = el('#tabs button')
selectTab(first, first.textContent)
el('#cost').addEventListener('click', () => {
    stop()
    const result = el('#reading')
    result.textContent = 'Rendering ten seconds of the busy yard…'
    setTimeout(() => {
        const { run, mix } = stress()
        run(2)
        const start = performance.now()
        run(17)
        const cost = (performance.now() - start) / 102
        result.textContent =
            `${mix.peak} voices · ${cost.toFixed(2)}% of one core by offline wall time. ` +
            '10.2 s of a 48 kHz mix. Excludes synthesis, scheduling, graphics and audio hardware.'
    }, 30)
})
