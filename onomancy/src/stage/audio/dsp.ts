import { clamp } from '../core/rng.ts'
import type { Rng } from '../core/rng.ts'

/**
 * Small tools for making sound a sample at a time. Every voice, effect and instrument here is a function that fills an
 * array once, so a sound that is playing costs the phone one buffer source and no arithmetic of ours.
 */

/** Samples a second for everything rendered here. Nothing needs more than 16 kHz of bandwidth. */
export const RATE = 32000

export type Wave = Float32Array<ArrayBuffer>
export interface Stereo {
    left: Wave
    right: Wave
    /** Samples a second, if not `RATE`. Dull things can be made at a low one, for much less work. */
    rate?: number
}

export const seconds = (s: number): Wave => new Float32Array(Math.max(1, Math.ceil(s * RATE)))
export const midiHz = (note: number): number => 440 * 2 ** ((note - 69) / 12)
export const dbToGain = (db: number): number => 10 ** (db / 20)
export const gainToDb = (gain: number): number => 20 * Math.log10(Math.max(1e-9, gain))

/** One step of a small fast generator, for noise, where the seeded one's quality is wasted. Scale by `NOISE`. */
// oxlint-disable-next-line unicorn/prefer-math-trunc -- wraps to 32 bits, which Math.trunc does not
export const stir = (state: number): number => (Math.imul(state, 1_664_525) + 1_013_904_223) | 0
/** Brings `stir` to -1 to 1. */
export const NOISE = 1 / 2 ** 31
export const noiseSeed = (rng: Rng): number => Math.floor(rng.next() * 2 ** 31)

export type FilterKind = 'low' | 'high' | 'band'

export interface Burst {
    at?: number
    dur: number
    gain?: number
    hz: number
    /** Where the filter ends up. Moves geometrically. */
    toHz?: number
    /** 0.5 broad, 10 whistling. */
    q?: number
    kind?: FilterKind
    attack?: number
    /** Time to fall by 1/e, or omit for a hump that rises and falls over the whole length. */
    decay?: number
}

/** What to multiply by each sample to fall by 1/e in this long. */
const fallOf = (decayS: number | undefined): number => (decayS === undefined ? 1 : Math.exp(-1 / (decayS * RATE)))

/** Filtered noise with an envelope: breath, grass, water, cloth, dirt. Adds into `out`. */
export function burst(out: Wave, rng: Rng, b: Burst): void {
    const start = Math.floor((b.at ?? 0) * RATE)
    const count = Math.min(Math.floor(b.dur * RATE), out.length - start)
    const attack = Math.max(1, (b.attack ?? 0.002) * RATE)
    const fall = fallOf(b.decay)
    const damping = 1 / (b.q ?? 0.7)
    const kind = b.kind ?? 'band'
    const glide = (b.toHz ?? b.hz) / b.hz
    const release = Math.min(count * 0.3, 0.02 * RATE)
    let loud = b.gain ?? 1
    let noise = noiseSeed(rng)
    let low = 0
    let band = 0
    let g = 0
    let norm = 0
    for (let i = 0; i < count; i++) {
        if (i % 32 === 0) {
            const hz = Math.min(RATE * 0.45, b.hz * glide ** (i / count))
            g = Math.tan((Math.PI * hz) / RATE)
            norm = 1 / (1 + g * (g + damping))
        }
        noise = stir(noise)
        const x = noise * NOISE
        const high = (x - (g + damping) * band - low) * norm
        const b1 = g * high + band
        const l1 = g * b1 + low
        band = g * high + b1
        low = g * b1 + l1
        let env = i < attack ? i / attack : 1
        if (b.decay === undefined) {
            env *= Math.sin((Math.PI * i) / count)
        } else {
            loud *= fall
            env *= i > count - release ? (count - i) / release : 1
        }
        const y = kind === 'low' ? l1 : kind === 'high' ? high : b1 * damping
        out[start + i] += y * env * loud
    }
}

export interface Mode {
    hz: number
    gain: number
    /** Time to fall by 1/e, seconds. */
    decay: number
}

/** Struck solids: a handful of ringing partials. Wood, clay, brass, glass. Adds into `out`. */
export function strike(out: Wave, atS: number, modes: readonly Mode[], gain = 1, attackS = 0.0006): void {
    const start = Math.max(0, Math.floor(atS * RATE))
    const attack = Math.max(1, attackS * RATE)
    for (const mode of modes) {
        if (mode.hz >= RATE * 0.46) {
            continue
        }
        const w = (2 * Math.PI * mode.hz) / RATE
        const r = Math.exp(-1 / (mode.decay * RATE))
        const c = 2 * r * Math.cos(w)
        const r2 = r * r
        let y1 = 0
        let y2 = -Math.sin(w) / r
        const count = Math.min(out.length - start, Math.floor(mode.decay * RATE * 7))
        const amount = gain * mode.gain
        for (let i = 0; i < count; i++) {
            const y = c * y1 - r2 * y2
            y2 = y1
            y1 = y
            out[start + i] += y * amount * (i < attack ? i / attack : 1)
        }
    }
}

export interface Tone {
    at?: number
    dur: number
    gain?: number
    /** Frequencies passed through at even intervals, geometrically. */
    hz: readonly number[]
    attack?: number
    decay?: number
    /** Amounts of the second and third harmonics. */
    second?: number
    third?: number
    vibratoHz?: number
    /** Semitones. */
    vibrato?: number
}

/** A gliding pure tone: birds, bubbles, thuds, owls. Adds into `out`. */
export function tone(out: Wave, t: Tone): void {
    const start = Math.floor((t.at ?? 0) * RATE)
    const count = Math.min(Math.floor(t.dur * RATE), out.length - start)
    const attack = Math.max(1, (t.attack ?? 0.003) * RATE)
    const release = Math.min(count * 0.3, 0.012 * RATE)
    const fall = fallOf(t.decay)
    const depth = ((t.vibrato ?? 0) * Math.LN2) / 12
    const wobble = (2 * Math.PI * (t.vibratoHz ?? 5)) / RATE
    let loud = t.gain ?? 1
    let phase = 0
    for (let i = 0; i < count; i++) {
        const hz = curveHz(t.hz, i / count) * (depth ? Math.exp(depth * Math.sin(wobble * i)) : 1)
        phase += (2 * Math.PI * hz) / RATE
        loud *= fall
        const env = Math.min(1, i / attack, (count - i) / release)
        const y = Math.sin(phase) + (t.second ?? 0) * Math.sin(2 * phase) + (t.third ?? 0) * Math.sin(3 * phase)
        out[start + i] += y * env * loud
    }
}

function curveHz(points: readonly number[], t: number): number {
    if (points.length === 1) {
        return points[0]
    }
    const x = t * (points.length - 1)
    const i = Math.min(points.length - 2, Math.floor(x))
    return points[i] * (points[i + 1] / points[i]) ** (x - i)
}

/** Reads evenly spaced points at `t` from 0 to 1, with soft corners. */
export function curve(points: readonly number[], t: number): number {
    const last = points.length - 1
    if (last === 0) {
        return points[0]
    }
    const x = clamp(t, 0, 1) * last
    const i = Math.min(last - 1, Math.floor(x))
    const f = x - i
    const s = f * f * (3 - 2 * f)
    return points[i] + (points[i + 1] - points[i]) * s
}

/** Adds `source` into `out` at a time, played faster or slower by `rate`. */
export function mix(out: Wave, source: Wave, atS: number, gain = 1, rate = 1): void {
    const start = Math.floor(atS * RATE)
    const count = Math.min(out.length - start, Math.floor((source.length - 1) / rate))
    for (let i = Math.max(0, -start); i < count; i++) {
        const x = i * rate
        const j = Math.floor(x)
        out[start + i] += (source[j] + (source[j + 1] - source[j]) * (x - j)) * gain
    }
}

/** Mixes into a stereo pair at a place from -1 (left) to 1 (right). */
export function mixAt(out: Stereo, source: Wave, atS: number, gain: number, pan: number, rate = 1): void {
    const angle = ((clamp(pan, -1, 1) + 1) * Math.PI) / 4
    mix(out.left, source, atS, gain * Math.cos(angle) * Math.SQRT2, rate)
    mix(out.right, source, atS, gain * Math.sin(angle) * Math.SQRT2, rate)
}

/** Second-order filter over a whole buffer, in place. */
export function filter(data: Wave, kind: FilterKind, hz: number, q = 0.7): Wave {
    const g = Math.tan((Math.PI * Math.min(hz, RATE * 0.45)) / RATE)
    const damping = 1 / q
    const norm = 1 / (1 + g * (g + damping))
    let low = 0
    let band = 0
    for (let i = 0; i < data.length; i++) {
        const high = (data[i] - (g + damping) * band - low) * norm
        const b1 = g * high + band
        const l1 = g * b1 + low
        band = g * high + b1
        low = g * b1 + l1
        data[i] = kind === 'low' ? l1 : kind === 'high' ? high : b1 * damping
    }
    return data
}

export function saturate(data: Wave, drive: number): Wave {
    for (let i = 0; i < data.length; i++) {
        data[i] = Math.tanh(data[i] * drive)
    }
    return data
}

/**
 * How loud it seems, in dB, at its loudest moment: energy over 0.2 s after a rough model of the ear (little bass, a lift
 * above 1.5 kHz). Also leaves out what a phone's speaker cannot play, so that levels hold on a phone.
 */
export function loudness(data: Wave): number {
    const ear = filter(filter(new Float32Array(data), 'high', 170, 0.6), 'high', 60, 0.6)
    let smooth = 0
    const window = Math.floor(0.2 * RATE)
    let sum = 0
    let peak = 0
    const k = 1 - Math.exp((-2 * Math.PI * 1800) / RATE)
    for (let i = 0; i < ear.length; i++) {
        smooth += (ear[i] - smooth) * k
        const x = ear[i] * 1.5 - smooth * 0.5
        ear[i] = x * x
        sum += ear[i]
        if (i >= window) {
            sum -= ear[i - window]
        }
        peak = Math.max(peak, sum)
    }
    return 10 * Math.log10(peak / window + 1e-12)
}

export function peakOf(data: Wave): number {
    let peak = 1e-6
    for (const x of data) {
        peak = Math.max(peak, Math.abs(x))
    }
    return peak
}

/** Takes out any DC, sets the loudness, keeps the peak under the ceiling and softens the ends. */
export function finish(data: Wave, targetDb: number, ceiling = 0.85): Wave {
    filter(data, 'high', 28, 0.7)
    const scale = Math.min(dbToGain(targetDb - loudness(data)), ceiling / peakOf(data))
    const edge = Math.min(data.length >> 1, Math.floor(0.004 * RATE))
    for (let i = 0; i < data.length; i++) {
        const fromEnd = data.length - 1 - i
        data[i] *= scale * Math.min(1, (i + 1) / 24, fromEnd / edge)
    }
    return data
}

/** The same for a stereo pair or a loop: one gain for both sides, no fades. */
export function level(sound: Stereo, targetDb: number): Stereo {
    const both = sound.left.map((x, i) => (x + sound.right[i]) / 2)
    const gain = dbToGain(targetDb - loudness(both))
    for (let i = 0; i < both.length; i++) {
        sound.left[i] *= gain
        sound.right[i] *= gain
    }
    return sound
}

/** Folds the last `overlapS` over the start, so that the buffer loops without a seam. */
export function loop(data: Wave, overlapS: number): Wave {
    const overlap = Math.floor(overlapS * RATE)
    const count = data.length - overlap
    const out = data.slice(0, count)
    for (let i = 0; i < overlap; i++) {
        const t = i / overlap
        out[i] = data[i] * Math.sqrt(t) + data[count + i] * Math.sqrt(1 - t)
    }
    return out
}
