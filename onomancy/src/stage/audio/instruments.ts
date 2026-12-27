import { Rng, clamp } from '../core/rng.ts'
import { RATE, burst, filter, finish, midiHz, seconds, strike, tone } from './dsp.ts'
import type { Mode, Wave } from './dsp.ts'

/** The band: things a village might own. Each function plays one note and returns it, already at a mixing level. */

export type InstrumentId = 'pluck' | 'reed' | 'mallet' | 'whistle' | 'bass'
export type DrumId = 'dum' | 'tak' | 'brush'

/** How long a note may be held, seconds. Plucked and struck notes die away by themselves. */
export const NOTE_S: Record<InstrumentId, number> = { pluck: 2.4, reed: 2.7, mallet: 1.9, whistle: 2.7, bass: 1.8 }

/** `durS` makes less of it, for a note that is cut short anyway. */
export function renderNote(id: InstrumentId, note: number, durS = NOTE_S[id]): Wave {
    const rng = new Rng(`${id}${note}`)
    const hz = midiHz(note)
    const out = seconds(Math.min(durS, NOTE_S[id]))
    switch (id) {
        case 'pluck': {
            pluck(out, hz, rng, 0.55)
            return finish(out, -20)
        }
        case 'bass': {
            pluck(out, hz, rng, 0.32)
            tone(out, { dur: 1.2, hz: [hz], decay: 0.3, gain: 0.1, second: 0.9, third: 0.4 })
            return finish(out, -23)
        }
        case 'reed': {
            reed(out, hz, rng)
            return finish(out, -20)
        }
        case 'mallet': {
            mallet(out, hz, rng)
            return finish(out, -20)
        }
        case 'whistle': {
            whistle(out, hz, rng)
            return finish(out, -20)
        }
    }
}

/** Karplus and Strong's string: a burst of noise going round a loop that dulls it a little each time. */
function pluck(out: Wave, hz: number, rng: Rng, edge: number): void {
    const period = RATE / hz
    // The averaging filter delays by its own share of a sample; the rest of the tuning is an all-pass.
    const damp = 0.5 * (1 - clamp(edge + (hz - 200) / 2200, 0.1, 0.9))
    const whole = Math.floor(period - damp - 0.1)
    const part = period - damp - whole
    const tune = (1 - part) / (1 + part)
    const line = new Float32Array(whole)
    // Plucked a fifth of the way along: no fifth harmonic, and a rounder one for it.
    const spot = Math.max(1, Math.round(whole * 0.21))
    let soft = 0
    for (let i = 0; i < whole; i++) {
        soft += (rng.next() * 2 - 1 - soft) * (0.35 + edge * 0.5)
        line[i] = soft
    }
    const dry = new Float32Array(line)
    for (let i = 0; i < whole; i++) {
        line[i] -= dry[(i + spot) % whole] * 0.85
    }
    const ring = 10 ** (-3 / (hz * clamp(3.4 - hz / 450, 0.9, 3)))
    let at = 0
    let before = 0
    let inMemory = 0
    let outMemory = 0
    for (let i = 0; i < out.length; i++) {
        const x = line[at]
        const dulled = (x * (1 - damp) + before * damp) * ring
        before = x
        const y = tune * dulled + inMemory - tune * outMemory
        inMemory = dulled
        outMemory = y
        line[at] = y
        at = at + 1 === whole ? 0 : at + 1
        out[i] = x
    }
    // A small wooden body.
    const body = filter(new Float32Array(out), 'band', 212, 3)
    const belly = filter(new Float32Array(out), 'band', 465, 4)
    for (let i = 0; i < out.length; i++) {
        out[i] += body[i] * 0.8 + belly[i] * 0.5
    }
    burst(out, rng, { dur: 0.03, hz: 1700, q: 1, decay: 0.005, gain: 0.3 })
}

/** A small reed organ: two reeds a hair apart, breathing. */
function reed(out: Wave, hz: number, rng: Rng): void {
    const count = Math.min(14, Math.floor(7500 / hz))
    const attack = 0.06 * RATE
    for (let h = 1; h <= count; h++) {
        // Odd partials lead, and a broad bump about 1.1 kHz makes it a reed and not an organ pipe.
        const f = h * hz
        const bump = 1 + 1.3 * Math.exp(-(((f - 1100) / 700) ** 2))
        const gain = (bump * (h % 2 ? 1 : 0.62) * (h < 7 ? 1 : 1.5)) / h ** 1.25
        for (const cents of h < 7 ? [-3.5, 4] : [0]) {
            const w = (2 * Math.PI * f * 2 ** (cents / 1200)) / RATE
            const c = 2 * Math.cos(w)
            const phase = rng.next() * 6.283
            let y1 = Math.sin(phase - w)
            let y2 = Math.sin(phase - 2 * w)
            for (let i = 0; i < out.length; i++) {
                const y = c * y1 - y2
                y2 = y1
                y1 = y
                // Upper partials speak later, as the bellows fill.
                const rise = Math.min(1, i / (attack * (1 + h * 0.12)))
                out[i] += y * gain * rise * rise * (3 - 2 * rise)
            }
        }
    }
    for (let i = 0; i < out.length; i++) {
        out[i] *= 1 + 0.09 * Math.sin((2 * Math.PI * 4.3 * i) / RATE)
    }
    burst(out, rng, { dur: 0.09, hz: hz * 3, q: 1.2, gain: 0.35 })
}

/** Wooden bars under a felt mallet. */
function mallet(out: Wave, hz: number, rng: Rng): void {
    const modes: Mode[] = [
        { hz, gain: 1, decay: clamp(130 / hz, 0.16, 0.65) },
        { hz: hz * 3.93, gain: 0.24, decay: clamp(28 / hz, 0.03, 0.12) },
        { hz: hz * 9.4, gain: 0.09, decay: 0.02 },
        { hz: hz * 1.004, gain: 0.35, decay: clamp(170 / hz, 0.2, 0.8) },
    ]
    strike(out, 0, modes, 1, 0.002)
    burst(out, rng, { dur: 0.05, hz: 420, q: 0.8, decay: 0.01, gain: 0.35 })
}

/** A tin whistle: nearly a sine, with the player's breath round it. */
function whistle(out: Wave, hz: number, rng: Rng): void {
    const dur = out.length / RATE
    const scoop = hz * 0.982
    const path = [scoop, ...Array.from({ length: 19 }, () => hz)]
    tone(out, { dur, hz: path, attack: 0.035, gain: 1, second: 0.16, third: 0.07, vibratoHz: 5.1, vibrato: 0.13 })
    burst(out, rng, { dur, hz, q: 7, attack: 0.02, decay: 9, gain: 0.32 })
    burst(out, rng, { dur: 0.07, hz: hz * 2.1, q: 2, gain: 0.35 })
}

export function renderDrum(id: DrumId): Wave {
    const rng = new Rng(id)
    const out = seconds(id === 'dum' ? 0.7 : 0.28)
    if (id === 'dum') {
        tone(out, { dur: 0.6, hz: [150, 98, 90, 88], decay: 0.1, attack: 0.002, gain: 0.7 })
        strike(out, 0, [
            { hz: 176, gain: 0.6, decay: 0.07 },
            { hz: 251, gain: 0.55, decay: 0.05 },
            { hz: 377, gain: 0.45, decay: 0.035 },
        ])
        burst(out, rng, { dur: 0.05, hz: 900, q: 0.7, decay: 0.01, gain: 0.7 })
        return finish(out, -21)
    }
    if (id === 'tak') {
        strike(out, 0, [
            { hz: 412, gain: 0.5, decay: 0.03 },
            { hz: 688, gain: 0.5, decay: 0.025 },
            { hz: 1130, gain: 0.35, decay: 0.018 },
            { hz: 1710, gain: 0.25, decay: 0.012 },
        ])
        burst(out, rng, { dur: 0.09, hz: 2600, q: 0.7, decay: 0.014, gain: 0.7 })
        return finish(out, -22)
    }
    burst(out, rng, { dur: 0.13, hz: 5200, q: 0.6, attack: 0.02, decay: 0.03, gain: 1 })
    return finish(out, -25)
}
