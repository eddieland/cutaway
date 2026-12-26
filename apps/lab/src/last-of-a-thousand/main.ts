import { FixedClock } from '@cutaway/core'
import { el } from '@cutaway/shell'

import { Controls } from './controls.ts'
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
clock.maxStepsPerFrame = 180 * 60
document.querySelector('#race')?.append(canvas, hud.root)
const picture = new Picture(canvas)
let race = new Race(seed)
let mode: Mode = 'grid'
let previousMs = 0
let muted = false
const controls = new Controls(hud)
let elapsedS = 0
let repaint = true
function show(next: Mode): void {
    controls.clear()
    repaint = true
    mode = next
    previousMs = 0
    hud.mode(next, race)
    sound.mute(muted || next !== 'running')
}

function start(restart = false): void {
    if (restart || mode === 'finished') {
        race = new Race(seed)
        clock.reset()
        elapsedS = 0
    }
    show('running')
    if (!muted) {
        sound.start()
    }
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

// A mouse click leaves the button focused. The next Space would activate it again instead of braking.
// Keyboard activation (detail zero) retains focus for tab navigation.
hud.root.addEventListener(
    'click',
    (event) => {
        if (event.detail && event.target instanceof Element) {
            event.target.closest('button')?.blur()
        }
    },
    true,
)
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

const driving = new Map([
    ['a', 'left'],
    ['arrowleft', 'left'],
    ['d', 'right'],
    ['arrowright', 'right'],
    ['s', 'brake'],
    ['arrowdown', 'brake'],
    [' ', 'brake'],
    ['w', ''],
    ['arrowup', ''],
    ['enter', ''],
])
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
        if (mode !== 'running') {
            start()
        }
        controls.set(k, driving.get(k), event.timeStamp)
    }
})
addEventListener('keyup', (event) => {
    controls.set(event.key.toLowerCase(), undefined, event.timeStamp)
})
function leave(): void {
    if (mode === 'running') {
        show('paused')
    }
}
addEventListener('blur', leave)
addEventListener('pagehide', leave)
document.addEventListener('freeze', leave)
document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        leave()
    }
})
let portrait = innerHeight > innerWidth
addEventListener('resize', () => {
    const tall = innerHeight > innerWidth
    if (tall !== portrait) {
        portrait = tall
        controls.clear()
    }
    picture.resize()
    repaint = true
})

let stick = 0
let pedal = 0
let lastReset = false
let lastPause = false
let lastStart = false

function input(): void {
    stick = 0
    pedal = 0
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
    const dt = previousMs ? Math.max(0, (nowMs - previousMs) / 1000) : 0
    previousMs = nowMs
    if (mode === 'running') {
        const steps = clock.beginFrame(dt)
        elapsedS += dt
        const pad = stick
        const trigger = pedal
        for (let i = 0; i < steps && race.timeS < 180; i++) {
            const remainingMs = (elapsedS - clock.timeS - clock.stepS) * 1000
            controls.sample(i === steps - 1 ? Infinity : nowMs - remainingMs)
            stick = pad || controls.steer
            pedal = Math.max(trigger, controls.brake)
            race.step(stick, pedal)
            clock.step()
        }
        if (steps || repaint) {
            hud.update(race)
            sound.update(race)
        }
        if (race.timeS >= 180) {
            show('finished')
        }
    }
    if (mode === 'running' || repaint) {
        repaint = false
        picture.draw(race, race.timeS, dt, mode === 'running' ? elapsedS - clock.timeS : 0)
    }
    requestAnimationFrame(frame)
}

show('grid')
requestAnimationFrame(frame)
