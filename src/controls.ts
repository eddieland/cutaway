import type { Attempt } from './attempts.ts'
import { visit } from './attempts.ts'
import { pace } from './pace.ts'
import type { Swim } from './swim.ts'
import type { View } from './view.ts'

// Estimated texture storage after visiting the surface and the deep. Excludes
// browser presentation, geometry, row padding, drivers and shader caches.
function pixels(image: { width: number; height: number }) {
    return image.width * image.height
}
function textureMiB(view: View) {
    const { optics, sunlight, focus } = view.light
    const film = view.film
    const mipmaps = 4 / 3
    const paintings = 1774 * 887 + 1254 * 1254
    const generated = 2 * 256 ** 2 + 512 ** 2
    const maps = (paintings + generated) * 4 * mipmaps
    const shadows = (pixels(sunlight.close.target) + pixels(sunlight.far.target)) * 8
    const reflections =
        (pixels(optics.reflection) + pixels(optics.contact)) * (4 * mipmaps + 4) + pixels(optics.bed) * 8
    const hdr = view.low ? 0 : pixels(film.frame) * (8 + 4) * (4 + 1) + pixels(film.bloom) * 8
    return Math.round(((maps + shadows + reflections + pixels(focus.tex) * 4 + hdr) * 10) / 2 ** 20) / 10
}

interface Choice {
    at: number
    pull?: boolean
    visit?: Attempt | null
    keys?: Partial<Pick<Swim, 'yaw' | 'pitch' | 'forward' | 'side' | 'diving' | 'guide' | 'turn' | 'tilt'>>
}

// All times use elapsed seconds except start(), which takes minutes.
export function controls(view: View, swim: Swim, begin: () => void, draw: () => void, audible: () => void) {
    let script: Choice[] = []
    let index = 0
    function step(count = 1) {
        for (let i = 0; i < count; i++) {
            let event = script[index]
            while (event && event.at <= swim.clock.timeS) {
                if (event.visit !== undefined) {
                    visit(swim, event.visit)
                }
                Object.assign(swim, event.keys)
                if (event.pull) {
                    swim.hand.take(swim)
                }
                event = script[++index]
            }
            swim.tick()
        }
    }
    function until(seconds: number) {
        step(Math.round(seconds * pace.hz) - swim.clock.tick)
    }
    function pause(on = true) {
        swim.clock.paused = on
        audible()
    }
    function start(minutes = 0, choices: Choice[] = []) {
        begin()
        pause()
        script = choices.toSorted((a, b) => a.at - b.at)
        index = 0
        until(minutes * 60)
    }
    function frame(w: number, h: number, simple = view.low) {
        view.low = simple
        view.resize(w, h, 1)
        draw()
        const { drawCalls, triangles, frameCalls } = view.gfx.renderer.info.render
        return {
            drawCalls,
            triangles,
            frameCalls,
            textureMiB: textureMiB(view),
            simple,
            backend: view.gfx.backend,
            url: view.gfx.canvas.toDataURL(),
        }
    }
    Object.assign(globalThis, { sunloop: { swim, step, until, pause, start, frame } })
    pause()
    return step
}
