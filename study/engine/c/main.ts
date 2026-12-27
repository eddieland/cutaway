import { PointerEventTypes } from '@babylonjs/core/Events/pointerEvents.js'

import { ResolutionGovernor } from '../breaker/core/governor.ts'
import { STEP_S } from '../breaker/core/rider.ts'
import { Eye } from '../breaker/eye.ts'
import { deck } from '../breaker/hud.ts'
import { AMBER, SAVE, blocks, crack, Ride } from '../breaker/room.ts'
import { manual, ready } from '../probe.ts'
import { water } from './water.ts'

const hud = deck()
const { engine, scene, draw } = water(hud.canvas, () => AMBER)
const governor = new ResolutionGovernor(Math.min(1.5, devicePixelRatio))
function fit() {
    engine.setSize(Math.round(innerWidth * governor.ratio), Math.round(innerHeight * governor.ratio))
}

let ride = new Ride()
let eye = new Eye()
let paused = true
let restS = 0
let audio: AudioContext | null = null
let best = 0
try {
    const saved: unknown = JSON.parse(localStorage.getItem(SAVE) ?? '0')
    if (typeof saved === 'number' && Number.isInteger(saved) && saved >= 0 && saved <= blocks.length) {
        best = saved
    }
} catch {
    // No local score.
}
let finger = 0
const keys = new Set<string>()

function pause() {
    paused = true
    finger = 0
    keys.clear()
    void audio?.suspend().catch(() => null)
}
function go(restart: boolean) {
    if (restart || ride.done) {
        pause()
        ride = new Ride()
        eye = new Eye()
        eye.move(ride)
        restS = 0
    }
    paused = false
    try {
        audio ??= new AudioContext()
        void audio.resume().catch(() => null)
    } catch {
        // Keep controls alive if audio fails.
    }
}
scene.onPrePointerObservable.add(({ type, event }) => {
    if (paused) {
        return
    }
    if (event instanceof PointerEvent && !event.isPrimary) {
        return
    }
    if (type === PointerEventTypes.POINTERDOWN || (type === PointerEventTypes.POINTERMOVE && finger !== 0)) {
        finger = event.clientX < innerWidth / 2 ? -1 : 1
    } else if (type === PointerEventTypes.POINTERUP) {
        finger = 0
    }
})
hud.canvas.addEventListener('pointercancel', () => {
    finger = 0
})
hud.resume.addEventListener('click', () => go(false))
hud.pause.addEventListener('click', pause)
hud.restart.addEventListener('click', () => go(true))
addEventListener('keydown', (e) => {
    if (e.repeat) {
        return
    }
    if (e.code === 'KeyR') {
        go(true)
    } else if (e.code === 'Escape' || e.code === 'KeyP') {
        if (paused) {
            go(false)
        } else {
            pause()
        }
    } else if (!paused) {
        keys.add(e.code)
    }
})
addEventListener('keyup', (e) => {
    keys.delete(e.code)
})
engine.onCanvasBlurObservable.add(() => {
    if (document.hidden) {
        pause()
    }
})
addEventListener('blur', pause)
document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        pause()
    }
})
addEventListener('resize', fit)

function score() {
    ride.color = AMBER
    if (audio) {
        crack(audio, 740, 'triangle')
    }
    if (ride.score <= best) {
        return
    }
    best = ride.score
    try {
        localStorage.setItem(SAVE, JSON.stringify(best))
    } catch {
        // This record lasts for the current visit.
    }
}

function frame(dt: number, render = true) {
    const right = keys.has('KeyD') || keys.has('ArrowRight')
    const left = keys.has('KeyA') || keys.has('ArrowLeft')
    const steer = finger || Number(right) - Number(left)
    if (!paused) {
        restS = Math.min(restS + dt, 0.1)
        while (restS >= STEP_S - 1e-10) {
            restS -= STEP_S
            if (ride.step(steer) !== -1) {
                score()
            }
            eye.move(ride)
            if (ride.done) {
                pause()
                break
            }
        }
    }
    if (!render) {
        return
    }
    hud.show(ride, paused, best, steer)
    draw(ride, eye, paused ? 0 : dt)
}

fit()
eye.move(ride)
await scene.whenReadyAsync()
frame(0)
ready(
    hud.canvas,
    frame,
    () => ride,
    () => paused,
)
if (!manual) {
    engine.runRenderLoop(() => {
        const ms = engine.getDeltaTime()
        if (governor.update(ms)) {
            fit()
        }
        frame(Math.min(100, ms) / 1000)
    })
}
