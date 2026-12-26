import { createRng } from '@cutaway/core'

const tau = 2 * Math.PI
const rate = 24000
const { exp, sin } = Math

// A damped resonator. Driven by air it whistles, driven by pulses it gives the mouth a vowel.
function cavity(hz: number, width: number) {
    const r = exp((-Math.PI * width) / rate)
    const a = 2 * r * Math.cos((tau * hz) / rate)
    let y = 0
    let last = 0
    return (drive: number) => {
        const next = a * y - r * r * last + drive
        last = y
        y = next
        return y
    }
}

// Print the kit once. No oscillator graphs to build on a drum press.
export function synthesize(context: BaseAudioContext) {
    const rng = createRng(841)
    function sample(seconds: number, sound: (time: number, air: number) => number) {
        const buffer = context.createBuffer(1, Math.round(rate * seconds), rate)
        const data = buffer.getChannelData(0)
        let peak = 0
        for (let i = 0; i < data.length; i++) {
            const t = i / rate
            const fade = Math.min(1, t * 2800, (seconds - t) * 90)
            const value = sound(t, rng.range(-1, 1)) * fade
            peak = Math.max(peak, Math.abs(value))
            data[i] = value
        }
        for (let i = 0; i < data.length; i++) {
            data[i] = (data[i] ?? 0) / peak
        }
        return buffer
    }

    function skin(hz: number, bend: number, decay: number, slap: number) {
        const shell = cavity(7 * hz, hz)
        return sample(5 / decay, (t, air) => {
            const p = tau * hz * (t + 0.022 * bend * (1 - exp(-45 * t)))
            const body = sin(p) + 0.46 * sin(1.58 * p) * exp(-15 * t) + 0.22 * sin(2.06 * p)
            return body * exp(-decay * t) + slap * shell(air) * exp(-90 * t)
        })
    }

    // The singers scoop up into a note and relax away from it. The two resonances are F1 and F2.
    function singer(f1: number, f2: number, breath: number, scoop: number) {
        const chest = cavity(f1, 115)
        const mouth = cavity(f2, 145)
        const teeth = cavity(2900, 1000)
        let phase = 0
        let pressure = 0
        let average = 0
        return sample(0.405, (t, air) => {
            const start = exp(-t * 38)
            phase += (261.63 / rate) * (1 - scoop * start + 0.014 * sin(t * 36) - 1.3 * t ** 3)
            const throat = sin(tau * phase)
            const airBurst = teeth(air) * breath * start
            // Excite the formants with the *change* of pressure at the glottis.
            const next = Math.max(0, throat) ** 16 + airBurst * 0.16 + air * 0.026
            const pulse = next - pressure
            pressure = next
            const voice = 0.38 * throat + 0.12 * chest(pulse) + 0.19 * mouth(pulse)
            const envelope = Math.min(1, (0.405 - t) * 6)
            const vowel = (1 - start) * Math.tanh(voice) + airBurst
            average += 0.01 * (vowel - average)
            return (vowel - average) * envelope
        })
    }

    const hand = cavity(1180, 880)
    const clap = sample(0.24, (t, air) => {
        const burst = t < 0.033 ? t % 0.011 : (t - 0.033) * 0.24
        return (hand(air) + 4 * air) * exp(-120 * burst - t * 6)
    })
    const spray = cavity(4930, 1900)
    let previous = 0
    const rain = sample(0.13, (t, air) => {
        const z = spray(air - previous) * exp(-33 * t)
        previous = air
        return z
    })
    const gust = cavity(570, 210)
    const wind = sample(2.4, (t, air) => {
        const p = tau * 392 * t + 8 * sin(t * 4)
        return (0.038 * gust(air) + 0.31 * sin(p)) * sin((Math.PI * t) / 2.4) ** 2
    })

    const bass = sample(0.66, (t) => {
        const p = tau * 65.41 * (t - 0.002 * exp(-75 * t))
        // Harmonics survive the low cut of a small speaker. Leave the first instant to the kick.
        const bassTone = sin(p) + 0.62 * sin(2 * p) + 0.55 * sin(3 * p) + 0.28 * sin(4 * p) * exp(-10 * t)
        return Math.tanh(bassTone) * exp(-4.3 * t) * (1 - exp(-80 * t))
    })
    const reed = sample(0.54, (t, air) => {
        const p = tau * 261.63 * t + 0.28 * sin(33 * t) + exp(-25 * t)
        return (sin(p) + 0.34 * sin(3 * p) + 0.09 * air) * (1 - exp(-54 * t)) * exp(-5 * t)
    })
    const frog = sample(0.2, (t) => {
        const p = tau * (180 * t - 4.5 * exp(-22 * t))
        return (sin(p) + 0.5 * sin(4 * p)) * (1 + 0.65 * sin(140 * t)) * exp(-18 * t)
    })
    const ice = sample(1.4, (t) => {
        const p = tau * 261.63 * t
        return (sin(p) + 0.33 * sin(2.01 * p) + 0.22 * sin(4.71 * p) * exp(-8 * t)) * exp(-4 * t)
    })
    const pipe = sample(0.51, (t) => {
        const p = tau * 261.63 * t + 0.3 * exp(-65 * t)
        return (sin(p + 1.8 * exp(-9 * t) * sin(2 * p)) + 0.33 * sin(2.98 * p)) * exp(-8 * t)
    })
    const anvil = sample(0.32, (t) => {
        const p = tau * 520 * t
        return (sin(p) + 0.72 * sin(2.61 * p) + 0.43 * sin(4.14 * p)) * exp(-17 * t)
    })
    const brass = sample(0.265, (t) => {
        const p = tau * (196 * t + 1.75 * exp(-30 * t))
        return Math.tanh(sin(p) + sin(2 * p) + 0.55 * sin(3 * p)) * sin((Math.PI * t) / 0.265)
    })
    return {
        kick: skin(54, 3, 13, 0.018),
        pads: [
            skin(111, 0.8, 10, 0.033),
            skin(203, 1.1, 16, 0.13),
            skin(336, 0.22, 23, 0.21),
            skin(154, 2.2, 12, 0.08),
        ],
        tick: skin(635, 0.1, 56, 0.04),
        singers: [
            singer(410, 940, 0.14, 0.34),
            singer(840, 1350, 0.21, 0.15),
            singer(510, 2180, 0.11, 0.53),
            singer(320, 770, 0.06, 0.29),
        ],
        clap,
        rain,
        wind,
        bass,
        reed,
        frog,
        ice,
        pipe,
        anvil,
        brass,
    }
}
