import type { Ride } from './breaker/room.ts'

export const manual = new URLSearchParams(location.search).has('step')

export interface Probe {
    frame: (elapsedS: number, draw?: boolean) => void
    state: () => {
        x: number
        y: number
        z: number
        time: number
        score: number
        hit: number
        color: number
        lean: number
        paused: boolean
    }
    firstMs: number
}

declare global {
    // oxlint-disable-next-line eslint/no-var, vars-on-top -- expose only the deterministic Playwright bridge.
    var study: Probe
}

// Only the bench opens ?step. Force completion of the first submitted scene before timing, then leave GL alone.
export function ready(canvas: HTMLCanvasElement, frame: Probe['frame'], ride: () => Ride, paused: () => boolean) {
    if (!manual) {
        return
    }
    const gl = canvas.getContext('webgl2')
    if (!gl) {
        throw new Error('Expected WebGL 2')
    }
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
    globalThis.study = {
        frame,
        firstMs: performance.now(),
        state() {
            const { rider, score, hit, color, lean } = ride()
            return { x: rider.x, y: rider.y, z: rider.z, time: rider.timeS, score, hit, color, lean, paused: paused() }
        },
    }
}
