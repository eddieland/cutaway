import { dice } from '../mesh.ts'

// Render each design once, on demand. Even the noise is made here. The worklet only has to mix tails.
export const rate = 24000
const tau = Math.PI * 2
export const tower = 220

// Ratios to the prime of a tuned church bell. Hum, prime, minor tierce, quint, nominal,
// superquint and upper modes have independent losses. Seconds here are approximate times to -60 dB.
const modes = [
    [0.501, 0.35, 8],
    [1, 0.64, 6.2],
    [1.19, 0.36, 4.7],
    [1.498, 0.15, 3.3],
    [2.003, 0.49, 3.8],
    [2.989, 0.19, 2.2],
    [4.158, 0.22, 1.5],
    [5.43, 0.14, 0.72],
    [6.82, 0.072, 0.4],
] as const

export class Casting {
    data: Float32Array<ArrayBuffer>
    random = dice(7351)
    constructor(seconds: number) {
        this.data = new Float32Array(Math.ceil(seconds * rate))
    }
    // Damped oscillator with optional linear pitch sweep. The short ramp keeps the striker off DC.
    ring(at: number, hz: number, gain: number, seconds: number, end = hz, attack = 0.002) {
        const start = Math.round(at * rate)
        const n = Math.min(Math.ceil(seconds * rate), this.data.length - start)
        const drop = Math.exp(-6.91 / (seconds * rate))
        const slope = (tau * (end - hz)) / (seconds * rate * rate)
        let omega = (tau * hz) / rate
        let amplitude = gain
        let phase = 0
        for (let i = 0; i < n; i++) {
            const index = i + start
            const volume = amplitude * Math.min(1, i / (attack * rate))
            this.data[index] = (this.data[index] ?? 0) + volume * Math.sin(phase)
            phase += omega
            omega += slope
            amplitude *= drop
        }
    }
    // Resonant band of friction. Vary the width independently of the brush's envelope.
    rub(at: number, hz: number, width: number, gain: number, seconds: number, rise = 0.04) {
        const start = Math.round(at * rate)
        const n = Math.min(Math.round(seconds * rate), this.data.length - start)
        const r = Math.exp((-Math.PI * width) / rate)
        const theta = (tau * hz) / rate
        const a = 2 * r * Math.cos(theta)
        const drive = gain * Math.sin(theta) * Math.sqrt(1 - r)
        let y = 0
        let old = 0
        for (let i = 0; i < n; i++) {
            const v = a * y - r * r * old + drive * (this.random() * 2 - 1)
            old = y
            y = v
            const f = i / n
            const envelope = Math.min(1, f / rise) * (1 - f) ** 2
            this.data[start + i] = (this.data[start + i] ?? 0) + envelope * y
        }
    }
    bell(at: number, hz: number, gain: number, life: number, split = false) {
        for (const [ratio, level, tail] of modes) {
            const f = hz * ratio * (split && ratio > 1 ? 0.963 : 1)
            if (f > rate * 0.43) {
                continue
            }
            const g = gain * level
            this.ring(at, f, g, tail * life)
            // Two nearly degenerate bending modes. A crack separates them and loses the high ones quickly.
            this.ring(at + 0.001, f * (split ? 1.027 : 1.0017), g * 0.56, tail * life * (split ? 0.45 : 0.82))
        }
        this.rub(at, Math.min(5200, hz * 5), hz * 2, gain * 0.85, 0.048)
    }
    damp(at: number) {
        const loss = Math.exp(-1 / (rate * 0.018))
        let hand = 1
        for (let i = Math.round(at * rate); i < this.data.length; i++) {
            hand *= loss
            this.data[i] = (this.data[i] ?? 0) * hand
        }
    }
    // Air loss plus two early reflections. Recurrences run backwards to avoid a feedback path.
    distant() {
        let y = 0
        for (let i = 0; i < this.data.length; i++) {
            y += 0.14 * ((this.data[i] ?? 0) - y)
            this.data[i] = y
        }
        for (let i = this.data.length - 1; i >= 0; i--) {
            this.data[i] =
                0.26 * ((this.data[i] ?? 0) + 0.46 * (this.data[i - 1250] ?? 0) + 0.33 * (this.data[i - 2131] ?? 0))
        }
    }
    knock(at: number, stone: boolean, gain: number) {
        this.rub(at, stone ? 3100 : 1240, 900, gain, 0.12)
        this.ring(at, stone ? 466 : 175, gain * 0.69, stone ? 0.27 : 0.19)
        this.ring(at, stone ? 1620 : 508, gain * 0.52, stone ? 0.37 : 0.12)
        this.ring(at, stone ? 3540 : 984, gain * 0.33, 0.087)
    }
    buckle(at: number) {
        this.ring(at, 1580, 0.057, 0.12)
        this.ring(at + 0.024, 2230, 0.053, 0.08)
        this.rub(at, 2400, 1300, 0.1, 0.15)
    }
    finish() {
        for (let i = 0; i < this.data.length; i++) {
            const left = this.data.length - i
            this.data[i] = (this.data[i] ?? 0) * Math.min(1, left / (rate * 0.016))
        }
        return this.data
    }
}

export type Recipe = (s: Casting) => void
export function cast(seconds: number, recipe: Recipe) {
    const s = new Casting(seconds)
    recipe(s)
    return s.finish()
}
