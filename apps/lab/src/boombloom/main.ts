import { audible, calibration, position } from './clock.ts'
import { colors } from './ink.ts'
import { createMusic } from './music.ts'
import { draw, scene } from './picture.ts'
import { Round } from './round.ts'
import { queue } from './transport.ts'

import './style.css'

function element(id: string) {
    const node = document.querySelector<HTMLElement>(`#${id}`)
    if (!node) {
        throw new Error(id)
    }
    return node
}
function slider(id: string) {
    const node = element(id)
    if (!(node instanceof HTMLInputElement)) {
        throw new TypeError(id)
    }
    return node
}

const pads = [...document.querySelectorAll('#pads button')]
const keys = 'asjk'
const offset = slider('offset')
const volume = slider('volume')
const intro = element('intro')
const shade = element('shade')
const tap = element('tap')
let muted = false
let paused = false
let round: Round | undefined
let ctx: AudioContext | undefined
let bus: GainNode | undefined
let band: ReturnType<typeof createMusic> | undefined
let stopClicks: (() => void) | undefined
let clickStart = 0
let lastClick = -1
const taps: number[] = []

function level(): void {
    element('sound').classList.toggle('muted', muted)
    bus?.gain.setTargetAtTime(muted ? 0 : volume.valueAsNumber / 100, bus.context.currentTime, 0.01)
}
function adjust(): void {
    element('ms').textContent = `${offset.value} ms`
    try {
        localStorage.setItem('boombloom-timing', offset.value)
    } catch {
        // This tab can still use the correction with storage disabled.
    }
}
offset.value = '0'
try {
    offset.value = localStorage.getItem('boombloom-timing') ?? '0'
} catch {
    offset.value = '0'
}
adjust()
offset.addEventListener('input', adjust)
volume.addEventListener('input', () => {
    muted = false
    level()
})
function audio() {
    ctx ??= new AudioContext({ latencyHint: 'interactive' })
    void ctx.resume()
    if (!bus) {
        bus = ctx.createGain()
        bus.connect(ctx.destination)
    }
    band ??= createMusic(ctx, bus)
    level()
    return { audioCtx: ctx, music: band }
}
function silence(): void {
    round?.stop()
    round = undefined
    stopClicks?.()
    stopClicks = undefined
    if (ctx) {
        void ctx.close()
        ctx = undefined
        bus = undefined
        band = undefined
    }
}
function heard(context: AudioContext, ms: number): number {
    const fallback = context.currentTime - (context.outputLatency || 0) - (context.baseLatency || 0)
    if (typeof context.getOutputTimestamp !== 'function') {
        return fallback
    }
    return Math.min(context.currentTime, audible(context.getOutputTimestamp(), ms, fallback))
}
function calibrate(ms: number): void {
    if (!stopClicks || !ctx) {
        const { audioCtx, music } = audio()
        muted = false
        level()
        clickStart = audioCtx.currentTime + 0.33
        taps.length = 0
        lastClick = -1
        stopClicks = queue(
            audioCtx,
            (i) => clickStart + 0.6 * i,
            (_, t) => {
                music.tick(t)
                return true
            },
            0,
        )
        tap.textContent = 'Tap · 0 / 8'
        return
    }
    const elapsed = heard(ctx, ms) - clickStart
    const nearest = Math.round(elapsed / 0.6)
    if (nearest <= lastClick) {
        return
    }
    lastClick = nearest
    taps.push(elapsed - nearest * 0.6)
    tap.textContent = `Tap · ${taps.length} / 8`
    if (taps.length === 8) {
        offset.value = String(calibration(taps))
        adjust()
        silence()
        tap.textContent = 'Check again'
    }
}

function panel(name: string): void {
    paused = true
    shade.hidden = false
    intro.inert = true
    element('pads').inert = true
    document.querySelector('nav')?.setAttribute('inert', '')
    for (const id of ['guide', 'mix', 'break', 'end']) {
        element(id).hidden = id !== name
    }
    if (round) {
        if (name !== 'end') {
            void ctx?.suspend()
        }
        element('back').textContent = 'Resume'
    } else {
        element('back').textContent = 'Done'
    }
    element('back').hidden = name === 'end'
    element('restart').hidden = !round
    element('home').hidden = !round
    element(name === 'end' ? 'restart' : name === 'mix' ? 'tap' : 'back').focus({ preventScroll: true })
}
function closePanel(): void {
    shade.hidden = true
    paused = false
    intro.inert = false
    element('pads').inert = false
    document.querySelector('nav')?.removeAttribute('inert')
}
function resume(): void {
    if (element('end').hidden === false) {
        return
    }
    closePanel()
    if (round) {
        void ctx?.resume()
    } else {
        silence()
        tap.textContent = 'Start clicks'
    }
}
function menu(playing: boolean): void {
    silence()
    intro.hidden = playing
    for (const id of ['settings', 'help']) {
        element(id).hidden = playing
    }
    element('pause').hidden = !playing
    element('pads').hidden = !playing
    closePanel()
    if (playing) {
        const { audioCtx, music } = audio()
        round = new Round(
            audioCtx,
            music,
            crypto.getRandomValues(new Uint32Array(1))[0] ?? 0,
            offset.valueAsNumber / 1000,
        )
    } else {
        draw()
    }
}
function pause(): void {
    if (round && ctx) {
        const i = Math.floor(Math.max(0, position(ctx.currentTime - round.epoch)) / 8)
        element('progress').textContent = `Call ${i + 1} of 66`
        panel('break')
    }
}
function press(index: number, ms: number, secondFinger = false): void {
    if (ctx?.state === 'running' && round && !paused && !document.hidden) {
        const sec = heard(ctx, ms) - round.epoch - offset.valueAsNumber / 1000
        round.drums.hit(index, sec, secondFinger)
        band?.drum('live', index)
    }
}
for (const [i, button] of pads.entries()) {
    if (button instanceof HTMLButtonElement) {
        button.style.setProperty('--tone', colors[i] ?? '')
        button.addEventListener('click', (e) => {
            if (e.detail === 0) {
                press(i, e.timeStamp)
            }
        })
        const held = new Set<number>()
        button.addEventListener('pointerdown', (e) => {
            e.preventDefault()
            press(i, e.timeStamp, e.pointerType === 'touch' && !e.isPrimary)
            if (e.pointerType === 'touch') {
                button.setPointerCapture(e.pointerId)
                held.add(e.pointerId)
                button.classList.add('held')
            }
        })
        button.addEventListener('lostpointercapture', (e) => {
            held.delete(e.pointerId)
            button.classList.toggle('held', held.size > 0)
        })
    }
}
element('sound').addEventListener('click', () => {
    muted = !muted
    level()
})
element('play').addEventListener('click', () => menu(true))
element('restart').addEventListener('click', () => menu(true))
element('home').addEventListener('click', () => menu(false))
element('pause').addEventListener('click', pause)
element('settings').addEventListener('click', () => panel('mix'))
element('back').addEventListener('click', resume)
element('guideButton').addEventListener('click', () => panel('guide'))
element('help').addEventListener('click', () => panel('guide'))
tap.addEventListener('click', (e) => {
    if (e.detail === 0) {
        calibrate(e.timeStamp)
    }
})
tap.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    calibrate(e.timeStamp)
})
globalThis.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) {
        return
    }
    const k = e.key.toLowerCase()
    if (k === 'r' && round) {
        menu(true)
    } else if (k === 'm') {
        element('sound').click()
    } else if (k === 'escape') {
        if (paused) {
            resume()
        } else {
            pause()
        }
    } else if (k === ' ' || k === 'enter') {
        if ((e.target instanceof HTMLButtonElement && e.target !== tap) || e.target instanceof HTMLInputElement) {
            return
        }
        e.preventDefault()
        if (shade.hidden === false && element('mix').hidden === false) {
            calibrate(e.timeStamp)
        } else if ((!round && shade.hidden === true) || (round && element('end').hidden === false)) {
            menu(true)
        } else if (paused) {
            resume()
        }
    } else if (k.length === 1 && keys.includes(k)) {
        press(keys.indexOf(k), e.timeStamp)
    }
})

document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        void ctx?.suspend()
    } else if (!paused || stopClicks) {
        void ctx?.resume().catch(pause)
    }
})
globalThis.addEventListener('resize', () => {
    if (!round) {
        draw()
    }
})

function frame(ms: number): void {
    requestAnimationFrame(frame)
    if (ctx?.state !== 'running' || !round || paused || document.hidden) {
        return
    }
    const sec = heard(ctx, ms) - round.epoch
    const t = position(sec)
    if (t >= round.end) {
        const s = round.phrases.at(-1)?.after
        if (s) {
            element('result').textContent = s.hp === 0 ? 'Band down' : s.crowns === 3 ? 'Full bloom!' : 'Journey over'
            element('total').textContent = `${s.crowns} / 3 crowns · ${s.kills} foes · ${s.score} points`
            panel('end')
        }
        return
    }
    const hint = scene(round, t)

    for (let i = 0; i < 4; i++) {
        const el = pads[i]
        const struck = Math.abs(sec - (round.drums.lastHit[i] ?? -10)) < 0.12
        el?.classList.toggle('struck', struck)
        el?.classList.toggle('beckon', i === hint)
    }
}
draw()
requestAnimationFrame(frame)
