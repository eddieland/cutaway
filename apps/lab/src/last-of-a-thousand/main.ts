import { FixedClock } from '@cutaway/core'
import { el } from '@cutaway/shell'

import { Hud } from './hud.ts'
import type { Mode } from './hud.ts'
import { icon } from './lettering.ts'
import { Picture } from './picture.ts'
import { Race } from './race.ts'
import { Sound } from './sound.ts'

import './style.css'

const seed = Number(new URLSearchParams(location.search).get('seed') ?? 8)
const canvas = el('canvas')
const hud = new Hud()
const sound = new Sound()
const clock = new FixedClock()
clock.maxStepsPerFrame = 30
document.querySelector('#race')?.append(canvas, hud.root)
const picture = new Picture(canvas)
let race = new Race(seed)
let mode: Mode = 'grid'
let previousMs = 0
let muted = false
const keys = new Set<string>()
const fingers = new Map<number, string>()
function show(next: Mode): void {
    mode = next
    previousMs = 0
    hud.mode(next, race)
    sound.mute(muted || next !== 'running')
}

function start(restart = false): void {
    if (restart || mode === 'finished') {
        race = new Race(seed)
        clock.reset()
    }
    show('running')
    sound.start()
}

function togglePause(): void {
    if (mode === 'running') {
        show('paused')
    } else {
        start()
    }
}

function toggleSound(): void {
    muted = !muted
    hud.sound.innerHTML = icon(muted ? 'muted' : 'sound')
    hud.sound.ariaPressed = String(!muted)
    if (!muted && mode === 'running') {
        sound.start()
    }
    sound.mute(muted || mode !== 'running')
}

hud.sound.addEventListener('click', toggleSound)
hud.play.addEventListener('click', () => start())
hud.pause.addEventListener('click', togglePause)
hud.restart.addEventListener('click', () => start(true))
hud.root.addEventListener('pointerdown', (event) => {
    const node = event.target
    if (node instanceof Element && node.closest('button')) {
        return
    }
    if (mode !== 'running') {
        start()
    }
})

function bind(control: HTMLButtonElement, key: string): void {
    control.addEventListener('pointerdown', (event) => {
        event.preventDefault()
        control.setPointerCapture(event.pointerId)
        control.classList.add('held')
        fingers.set(event.pointerId, key)
        keys.add(key)
    })
    control.addEventListener('lostpointercapture', (event) => {
        fingers.delete(event.pointerId)
        for (const held of fingers.values()) {
            if (held === key) {
                return
            }
        }
        control.classList.remove('held')
        keys.delete(key)
    })
}
bind(hud.left, 'left')
bind(hud.right, 'right')
bind(hud.brake, 'brake')

const driving = new Set(['a', 'd', 'w', 's', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'enter'])
addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) {
        return
    }
    const k = event.key.toLowerCase()
    if (
        (k === 'enter' || k === ' ') &&
        event.target instanceof HTMLButtonElement &&
        event.target.matches(':focus-visible')
    ) {
        return
    }
    if (driving.has(k)) {
        event.preventDefault()
    }
    if (event.repeat) {
        return
    }
    if (k === 'r') {
        start(true)
    }
    if (k === 'p' || k === 'escape') {
        togglePause()
    }
    if (k === 'm') {
        toggleSound()
    }
    if (driving.has(k)) {
        keys.add(k)
        if (mode !== 'running') {
            start()
        }
    }
})
addEventListener('keyup', (event) => {
    keys.delete(event.key.toLowerCase())
})
addEventListener('blur', () => {
    keys.clear()
    fingers.clear()
    if (mode === 'running') {
        show('paused')
    }
})
document.addEventListener('visibilitychange', () => {
    if (document.hidden && mode === 'running') {
        show('paused')
    }
})
addEventListener('resize', () => {
    picture.resize()
    previousMs = 0
})

let stick = 0
let pedal = 0
let lastReset = false
let lastPause = false
let lastStart = false

function input(): void {
    const left = keys.has('a') || keys.has('arrowleft') || keys.has('left')
    const right = keys.has('d') || keys.has('arrowright') || keys.has('right')
    stick = Number(right) - Number(left)
    pedal = keys.has('s') || keys.has('arrowdown') || keys.has(' ') || keys.has('brake') ? 1 : 0
    if (typeof navigator.getGamepads !== 'function') {
        return
    }
    for (const pad of navigator.getGamepads()) {
        if (!pad) {
            continue
        }
        const { buttons } = pad
        const axis = pad.axes[0] ?? 0
        if (Math.abs(axis) > 0.13) {
            stick = (Math.sign(axis) * (Math.abs(axis) - 0.13)) / 0.87
        }
        if (buttons[14]?.pressed) {
            stick = -1
        }
        if (buttons[15]?.pressed) {
            stick = 1
        }
        pedal = Math.max(pedal, buttons[6]?.value ?? 0, buttons[1]?.value ?? 0)
        const reset = buttons[3]?.pressed ?? false
        const pause = buttons[9]?.pressed ?? false
        const launch = buttons[0]?.pressed ?? false
        if (reset && !lastReset) {
            start(true)
        } else if (pause && !lastPause) {
            togglePause()
        } else if (launch && !lastStart && mode !== 'running') {
            start()
        }
        lastReset = reset
        lastPause = pause
        lastStart = launch
        break
    }
}

function frame(nowMs: number): void {
    input()
    const dt = previousMs ? (nowMs - previousMs) / 1000 : 0
    previousMs = nowMs
    if (mode === 'running') {
        const steps = clock.beginFrame(dt)
        for (let i = 0; i < steps; i++) {
            race.step(stick, pedal)
            clock.step()
        }
        hud.update(race)
        sound.update(race)
        if (race.timeS >= 180) {
            show('finished')
        }
    }
    if (mode === 'running' || mode === 'grid' || previousMs === 0 || dt === 0) {
        picture.draw(race, mode === 'grid' ? nowMs / 1000 : race.timeS, dt)
    }
    requestAnimationFrame(frame)
}

show('grid')
requestAnimationFrame(frame)
