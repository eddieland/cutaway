// The simulation clock is independent of the display and audio sample rates.
export const beatSec = 0.6
export const tickMs = beatSec * 1000

// A missed frame must not age a pose, a hit or a result faster than the fight.
// Keep the full interval for the frame meter and discard the excess, even after a stall.
export class FrameClock {
    time = 0
    elapsedMs = 0
    private previous: number | undefined

    pause() {
        this.previous = undefined
    }

    advance(ms: number) {
        this.elapsedMs = Math.max(0, ms - (this.previous ?? ms))
        this.previous = ms
        const dt = Math.min(250, this.elapsedMs) / 1000
        this.time += dt
        return dt
    }
}
