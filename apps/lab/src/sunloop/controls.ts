import type { Attempt } from './attempts.ts'
import { visit } from './attempts.ts'
import { pace } from './pace.ts'
import { Swim } from './swim.ts'
import type { View } from './view.ts'

interface Choice {
    at: number
    visit?: Attempt | null
    keys?: Partial<Pick<Swim, 'yaw' | 'pitch' | 'forward' | 'side' | 'diving' | 'guide' | 'turn' | 'tilt'>>
}

// All times use elapsed seconds except start(), which takes minutes.
export function controls(view: View, swim: Swim, begin: () => void, draw: () => void) {
    let script: Choice[] = []
    let index = 0
    function step(count = 1) {
        for (let i = 0; i < count; i++) {
            const event = script[index]
            if (event && event.at <= swim.clock.timeS) {
                if (event.visit !== undefined) {
                    visit(swim, event.visit)
                }
                Object.assign(swim, event.keys)
                index++
            }
            swim.tick()
        }
    }
    function until(seconds: number) {
        step(Math.round(seconds * pace.hz) - swim.clock.tick)
    }
    function pause(on = true) {
        swim.clock.paused = on
    }
    function start(minutes = 0, choices: Choice[] = []) {
        begin()
        pause()
        script = choices
        index = 0
        until(minutes * 60)
    }
    function frame(w: number, h: number) {
        view.resize(w, h, 1)
        draw()
        const { drawCalls, triangles, frameCalls } = view.gfx.renderer.info.render
        return { drawCalls, triangles, frameCalls, backend: view.gfx.backend, url: view.gfx.canvas.toDataURL() }
    }
    Object.assign(globalThis, { sunloop: { swim, step, until, pause, start, frame } })
    pause()
}
