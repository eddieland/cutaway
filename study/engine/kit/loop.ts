import { FixedClock } from '@cutaway/core'

import { Audio } from './audio.ts'
import { direction } from './input.ts'
import { Quality } from './quality.ts'

interface Controls {
    canvas: HTMLCanvasElement
    pause: HTMLButtonElement
    restart: HTMLButtonElement
    resume: HTMLButtonElement
}
interface Game {
    stepS: number
    step: (axis: number, audio: AudioContext | null) => boolean
    draw: (dt: number, paused: boolean, axis: number) => void
    reset: () => void
    resize: (width: number, height: number, ratio: number) => void
}

// Borrow Cutaway's clock, Realgameplay's independent reasons and Ferrowind's timestamp reset.
export function mount(ui: Controls, game: Game, manual: boolean) {
    const scope = new AbortController()
    const options = { signal: scope.signal }
    const clock = new FixedClock(game.stepS)
    clock.maxStepsPerFrame = Math.round(0.1 / game.stepS)
    const audio = new Audio()
    const quality = new Quality()
    const holds = new Set(['menu'])
    const paused = () => holds.size > 0
    const input = direction(ui.canvas, scope.signal, () => !paused())
    let ended = false
    let raf = 0
    let last = -1
    function resize() {
        game.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, quality.ratio))
    }
    function pause() {
        holds.add('menu')
        audio.quiet()
        input.clear()
        last = -1
    }
    function resume(restart: boolean) {
        if (restart || ended) {
            input.clear()
            clock.reset()
            game.reset()
            ended = false
        }
        holds.delete('menu')
        last = -1
        if (!paused()) {
            audio.wake()
        }
    }
    function frame(dt: number, draw = true) {
        clock.paused = paused()
        const steps = clock.beginFrame(dt)
        for (let i = 0; i < steps; i++) {
            clock.step()
            if (!game.step(input.read(), audio.context)) {
                ended = true
                pause()
                break
            }
        }
        if (!draw) {
            return
        }
        game.draw(paused() ? 0 : dt, paused(), input.read())
    }
    function loop(now: number) {
        const ms = last < 0 ? 0 : Math.max(0, now - last)
        last = now
        if (!paused() && quality.sample(ms)) {
            resize()
        }
        frame(Math.min(0.1, ms / 1000))
        raf = requestAnimationFrame(loop)
    }
    ui.pause.addEventListener('click', pause, options)
    ui.resume.addEventListener('click', () => resume(false), options)
    ui.restart.addEventListener('click', () => resume(true), options)
    addEventListener(
        'keydown',
        (e) => {
            if (e.repeat) {
                return
            }
            if (e.code === 'KeyR') {
                resume(true)
            }
            if (e.code === 'Escape' || e.code === 'KeyP') {
                if (paused()) {
                    resume(false)
                } else {
                    pause()
                }
            }
        },
        options,
    )
    document.addEventListener(
        'visibilitychange',
        () => {
            if (document.hidden) {
                holds.add('hidden')
                pause()
            } else {
                holds.delete('hidden')
            }
        },
        options,
    )
    addEventListener('blur', pause, options)
    addEventListener('resize', resize, options)
    resize()
    frame(0)
    if (!manual) {
        raf = requestAnimationFrame(loop)
    }
    return {
        frame,
        paused,
        dispose() {
            cancelAnimationFrame(raf)
            scope.abort()
            audio.dispose()
        },
    }
}
