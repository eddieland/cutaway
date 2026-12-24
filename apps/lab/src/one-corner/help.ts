/**
 * The one help, on at first: the car eases off by itself when it is too fast for the road ahead, and does not let the
 * thumb spin or lock the wheels. It only ever takes pedal away or brakes a little; steering is never touched, and the
 * car itself stays the same. It is slower than a good driver, which is the reason to switch it off.
 */
import { pedalLimits } from './car.ts'
import type { Car } from './car.ts'
import { gripAt, readAt } from './corner.ts'
import type { Corner } from './corner.ts'

/** What the middle of the road allows with something to spare, m/s2 across and along. */
const ACROSS = 8.6
const ALONG = 7
const SPARE = 0.92
/** The hardest it brakes by itself. */
const MOST_BRAKE = -0.65

export class Help {
    private readonly speeds: Float32Array
    private readonly limits = { gas: 1, brake: 1 }

    constructor(corner: Corner) {
        const speeds = new Float32Array(corner.lengthM + 60).fill(90)
        for (let s = speeds.length - 2; s >= 0; s--) {
            const bend = readAt(corner.bend, s)
            const grip = gripAt(corner, s, 0)
            // A bank that leans into the bend carries some of it, and a crest takes grip away.
            const lean = -9.81 * readAt(corner.bank, s) * Math.sign(bend)
            const light = Math.min(1, 1 + (readAt(corner.dip, s) * 700) / 9.81)
            const here = Math.sqrt(Math.max(4, ACROSS * grip * light + lean) / Math.max(1e-4, Math.abs(bend)))
            speeds[s] = Math.min(here, Math.sqrt((speeds[s + 1] ?? 0) ** 2 + 2 * ALONG * grip))
        }
        this.speeds = speeds
    }

    /** The pedal that reaches the car when the thumb asks for this one. */
    ease(car: Car, corner: Corner, pedal: number): number {
        const spareMs = readAt(this.speeds, car.s + car.speed * 0.2) - car.speed
        pedalLimits(car, corner, this.limits)
        const most = Math.min(this.limits.gas * SPARE, Math.max(MOST_BRAKE, spareMs * 0.5))
        return Math.max(-this.limits.brake * SPARE, Math.min(pedal, most))
    }
}
