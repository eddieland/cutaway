import { clamp, clamp01, lerp } from '../core/rng.ts'
import type { Rng } from '../core/rng.ts'
import { NOISE, RATE, curve, noiseSeed, seconds, stir } from './dsp.ts'
import type { Wave } from './dsp.ts'

/**
 * A throat: vocal folds that buzz a little unevenly, breath through them, and a mouth that opens and closes while it
 * sounds. The mouth is what makes it an animal: the same buzz through a moving mouth is a miaow, through a still one a
 * doorbell.
 */

/** What does not change while it lives, apart from growing. */
export interface Throat {
    /** Resonances relative to a grown human's: 0.7 a big slow animal, 1.8 a mouse. */
    tract: number
    /** Share of each cycle the folds are open. 0.35 a buzz or a quack, 0.75 a flute. */
    open: number
    /** Edge: how much of the buzz's upper range survives, Hz. */
    edgeHz: number
    /** Teeth and palate: how much an open mouth lifts the top. 1 dull, 6 cutting. */
    bite: number
    /** Its own nose: a fixed ring beside the mouth's. */
    noseHz: number
    nose: number
    /** A thin whistle on top of the note, which some animals have. */
    whistle: number
    vibratoHz: number
    /** Semitones. */
    vibrato: number
    /** Unevenness from one cycle to the next. */
    jitter: number
    /** Steady breath under the note. */
    breath: number
    /** Gravel: every other cycle weakens, and cycles go missing. */
    rough: number
    /** A slow shake, for the old and the frightened. */
    tremorHz: number
    tremor: number
    /** A flutter that never stops: a purr, a bleat. Times a second, and how deep. */
    purrHz: number
    purr: number
}

/** One movement of the voice. Lists are points at even intervals over its length. */
export interface Gesture {
    at: number
    dur: number
    /** Semitones from the throat's note. */
    pitch: readonly number[]
    /** 0 closed and humming, 1 wide open. */
    mouth: readonly number[]
    /** 0 oo, 0.5 ah, 1 ee. */
    vowel: readonly number[]
    loud: readonly number[]
    /** 0 to 1 each, on top of the throat's own. */
    breath?: number
    rough?: number
    /** 0 leaves only the breath. */
    voiced?: number
    /** A flutter of tongue or palate: times a second, and how deep. */
    flutterHz?: number
    flutter?: number
    /** Teeth: a hiss outside the mouth's resonances. */
    hiss?: number
    hissHz?: number
}

const BLOCK = 32

export function sing(throat: Throat, noteHz: number, gestures: readonly Gesture[], rng: Rng, tailS = 0.03): Wave {
    const last = gestures.reduce((end, g) => Math.max(end, g.at + g.dur), 0)
    const out = seconds(last + tailS)
    const T = 1 / RATE
    // Folds.
    let phase = 0
    let cycleHz = 1
    let cycleGain = 1
    let odd = false
    let tilt = 0
    let whistlePhase = 0
    // Mouth: four resonances in a row, and the nose beside them. b, c are coefficients, y1, y2 memory.
    const b = new Float64Array(5)
    const c = new Float64Array(5)
    const y1 = new Float64Array(5)
    const y2 = new Float64Array(5)
    let lipsLow = 0
    let before = 0
    let hissLow = 0
    let hissBand = 0
    let loudness = 0
    let which = 0
    let flutterPhase = 0
    let dice = noiseSeed(rng)

    for (let start = 0; start < out.length; start += BLOCK) {
        const t = start * T
        while (which < gestures.length - 1 && t >= gestures[which + 1].at) {
            which++
        }
        const g = gestures[which]
        const u = clamp01((t - g.at) / g.dur)
        const sounding = t >= g.at && t <= g.at + g.dur
        const target = sounding ? Math.max(0, curve(g.loud, u)) : 0
        const mouth = clamp01(curve(g.mouth, u))
        const vowel = clamp01(curve(g.vowel, u))
        const rough = clamp01(throat.rough + (g.rough ?? 0))
        const breath = clamp01(throat.breath + (g.breath ?? 0))
        const voiced = g.voiced ?? 1
        const sinceStart = Math.min(1, u * g.dur * 5)
        const wave = Math.sin(2 * Math.PI * throat.vibratoHz * t) * throat.vibrato * sinceStart
        const shake = Math.sin(2 * Math.PI * throat.tremorHz * t + 1) * throat.tremor
        const bleat = 0.5 + 0.5 * Math.sin(2 * Math.PI * throat.purrHz * t)
        const hz = Math.min(
            3200,
            noteHz * 2 ** ((curve(g.pitch, u) + wave + shake * 0.6 - bleat * throat.purr * 0.9) / 12),
        )
        flutterPhase += (g.flutterHz ?? 0) * BLOCK * T
        const lift = 0.5 + 0.5 * Math.cos(2 * Math.PI * flutterPhase)
        const flutter = (1 - (g.flutter ?? 0) * lift * lift) * (1 - throat.purr * bleat * bleat)

        // The first resonance follows the note up, as a singer's does, or high notes would drop out.
        const s = throat.tract
        const f1 = Math.max(s * lerp(270, 880 - Math.abs(vowel - 0.5) * 620, mouth), hz * 1.02)
        const f2 = Math.max(s * (vowel < 0.5 ? lerp(780, 1300, vowel * 2) : lerp(1300, 2350, vowel * 2 - 1)), f1 * 1.25)
        const f3 = Math.max(s * lerp(2350, 2900, vowel), f2 * 1.15)
        const wide = 1 + breath * 0.6
        setPole(b, c, 0, f1, (70 + 50 * mouth) * s * wide)
        setPole(b, c, 1, f2, 110 * s * wide)
        setPole(b, c, 2, f3, 170 * s * wide)
        setPole(b, c, 3, f3 * 1.36, 260 * s)
        setPole(b, c, 4, throat.noseHz, 130 * s)

        const effort = 0.35 + 0.65 * target
        const tiltK = 1 - Math.exp(-2 * Math.PI * Math.min(0.42, (throat.edgeHz * effort + hz) * T))
        const lipsK = 1 - Math.exp(-2 * Math.PI * Math.min(0.45, lerp(700, 11000, mouth ** 0.8) * s * T))
        const lipsGain = lerp(0.45, 1, mouth)
        const bite = throat.bite * mouth
        const open = clamp(throat.open - rough * 0.12, 0.25, 0.85)
        const dt = hz * T
        const hissG = Math.tan(Math.PI * Math.min(0.42, (g.hissHz ?? 5000) * Math.sqrt(s) * T))
        const hissNorm = 1 / (1 + hissG * (hissG + 0.8))
        const hiss = (g.hiss ?? 0) * 0.5
        const goal = target * flutter * (1 + shake * 0.3)
        const end = Math.min(out.length, start + BLOCK)

        for (let i = start; i < end; i++) {
            loudness += (goal - loudness) * 0.012
            phase += dt * cycleHz
            if (phase >= 1) {
                phase -= 1
                odd = !odd
                cycleHz = 1 + rng.bell() * (throat.jitter + rough * 0.05)
                // Gravel: alternate cycles weaken, and now and then the folds miss one.
                cycleGain = (1 - rng.next() * (0.08 + rough * 0.3)) * (odd ? 1 - rough * 0.55 : 1)
                if (rough > 0.3 && rng.chance((rough - 0.3) * 0.16)) {
                    cycleGain *= 0.15
                }
            }
            let flow = 0
            if (phase < open) {
                const x = phase / open
                flow = 2 * x - 3 * x * x
            }
            // The folds slap shut: a step, rounded off so that it does not fold back into the audible range.
            const d = phase - open
            if (d < 0 && d > -dt) {
                const q = d / dt + 1
                flow += 0.5 * q * q
            } else if (d >= 0 && d < dt) {
                const q = 1 - d / dt
                flow -= 0.5 * q * q
            }
            tilt += (flow * cycleGain - tilt) * tiltK
            dice = stir(dice)
            const noise = dice * NOISE
            const gate = phase < open ? 1 : 0.4
            const air = noise * (breath * 0.42 + rough * 0.14) * (voiced ? gate : 1)
            const source = (tilt * voiced + air) * loudness

            let y = source
            for (let k = 0; k < 4; k++) {
                const v = (1 - b[k] - c[k]) * y + b[k] * y1[k] + c[k] * y2[k]
                y2[k] = y1[k]
                y1[k] = v
                y = v
            }
            const n = (1 - b[4] - c[4]) * source + b[4] * y1[4] + c[4] * y2[4]
            y2[4] = y1[4]
            y1[4] = n
            y += n * throat.nose
            if (throat.whistle) {
                whistlePhase += dt * 4
                y += Math.sin(2 * Math.PI * whistlePhase) * throat.whistle * loudness * loudness * voiced
            }
            const lifted = y + (y - before) * bite
            before = y
            lipsLow += (lifted - lipsLow) * lipsK
            let sample = lipsLow * lipsGain
            if (hiss) {
                const high = (noise - (hissG + 0.8) * hissBand - hissLow) * hissNorm
                const band = hissG * high + hissBand
                const low = hissG * band + hissLow
                hissBand = hissG * high + band
                hissLow = hissG * band + low
                sample += high * hiss * loudness
            }
            out[i] = sample
        }
    }
    return out
}

function setPole(b: Float64Array, c: Float64Array, k: number, hz: number, widthHz: number): void {
    const r = Math.exp((-Math.PI * widthHz) / RATE)
    c[k] = -r * r
    b[k] = 2 * r * Math.cos((2 * Math.PI * Math.min(hz, RATE * 0.44)) / RATE)
}
