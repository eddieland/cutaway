/** Every sound is made here, from oscillators and noise. Phones allow it only after a touch: `wake`. */
import type { NewsKind } from '../play/game.ts'
import type { Area } from '../play/rooms.ts'

export interface Sound {
    wake: () => void
    news: (kind: NewsKind) => void
    /** The long low note under an area. */
    place: (area: Area, boss: boolean) => void
    setOn: (on: boolean) => void
}

type Wave = 'sine' | 'triangle' | 'square' | 'sawtooth'
/** Kind of wave, from and to in hertz, seconds, loudness, seconds to wait. */
type Note = readonly [Wave, number, number, number, number, number?]
/** Noise: filter from and to in hertz, seconds, loudness. */
type Rush = readonly ['noise', number, number, number, number, number?]

/** An old bell: its overtones do not agree, and the third among them is minor. That is most of the mood here. */
const bell = (hertz: number, loud: number, seconds: number, wait = 0): Note[] =>
    [
        [0.5, 0.5, 1],
        [1, 1, 0.8],
        [1.19, 0.6, 0.6],
        [1.5, 0.35, 0.45],
        [2, 0.45, 0.35],
        [2.74, 0.2, 0.18],
    ].map(([times = 1, part = 1, lasts = 1]) => {
        const at = hertz * times
        return ['sine', at, at, seconds * lasts, loud * part, wait]
    })

const SOUNDS: Readonly<Partial<Record<NewsKind, readonly (Note | Rush)[]>>> = {
    jump: [
        ['noise', 380, 1100, 0.12, 0.16],
        ['triangle', 120, 190, 0.09, 0.12],
    ],
    land: [['noise', 500, 160, 0.06, 0.14]],
    dash: [
        ['noise', 700, 2600, 0.16, 0.2],
        ['triangle', 300, 140, 0.14, 0.12],
    ],
    leave: [['sine', 340, 980, 0.1, 0.18]],
    hop: [
        ['triangle', 420, 700, 0.1, 0.16],
        ['noise', 1800, 500, 0.08, 0.1],
    ],
    swing: [['noise', 1500, 3600, 0.07, 0.11]],
    hit: [
        ['square', 190, 80, 0.07, 0.13],
        ['noise', 2400, 700, 0.06, 0.2],
    ],
    kill: [
        ['square', 160, 50, 0.16, 0.14],
        ['noise', 1800, 200, 0.22, 0.24],
        ['sine', 660, 990, 0.12, 0.09, 0.06],
    ],
    clank: [['square', 900, 600, 0.04, 0.05]],
    hurt: [
        ['sawtooth', 240, 70, 0.22, 0.15],
        ['noise', 900, 200, 0.18, 0.22],
    ],
    die: [
        ['noise', 2600, 120, 0.9, 0.25],
        ['sine', 240, 60, 0.9, 0.2],
    ],
    heal: [
        ['sine', 520, 520, 0.12, 0.12],
        ['sine', 780, 780, 0.2, 0.12, 0.08],
    ],
    rest: [['noise', 300, 1300, 0.35, 0.16], ...bell(294, 0.12, 2.6)],
    bead: [
        ['sine', 587, 587, 0.2, 0.13],
        ['sine', 698, 698, 0.2, 0.13, 0.1],
        ['sine', 880, 880, 0.6, 0.13, 0.2],
    ],
    power: [...bell(147, 0.16, 3), ...bell(220, 0.1, 2.6, 0.5), ...bell(175, 0.12, 3, 1)],
    lever: [
        ['square', 120, 90, 0.08, 0.12],
        ['noise', 900, 300, 0.2, 0.16, 0.05],
    ],
    gate: [['noise', 420, 160, 0.16, 0.18]],
    shot: [['sine', 300, 120, 0.12, 0.12]],
    burst: [
        ['noise', 3000, 200, 0.3, 0.3],
        ['sine', 150, 40, 0.3, 0.3],
    ],
    crack: [['noise', 1200, 90, 0.6, 0.34]],
    slam: [['sine', 110, 34, 0.4, 0.4], ['noise', 700, 80, 0.3, 0.28], ...bell(98, 0.12, 1.6)],
    waxed: [
        ['noise', 300, 900, 0.3, 0.26],
        ['sine', 90, 60, 0.3, 0.3],
    ],
    roar: [['sawtooth', 70, 46, 1, 0.16], ['noise', 300, 1100, 0.9, 0.18], ...bell(73, 0.2, 3)],
    dead: [['sine', 120, 30, 1.6, 0.3], ['noise', 1600, 80, 1.6, 0.24], ...bell(110, 0.18, 4, 0.4)],
    // The one chord in major is the end.
    lamp: [
        ...bell(147, 0.14, 4),
        ['sine', 294, 294, 3, 0.12],
        ['sine', 440, 440, 3, 0.12, 0.3],
        ['sine', 587, 587, 3.4, 0.12, 0.6],
        ['sine', 740, 740, 3.6, 0.1, 0.9],
        ['triangle', 1175, 1175, 4, 0.04, 1.3],
    ],
    step: [['sine', 80, 50, 0.08, 0.16]],
}

const DRONE: Readonly<Record<Area, readonly [number, number]>> = {
    sill: [73.4, 110],
    cistern: [65.4, 98],
    kiln: [61.7, 87.3],
}

export function createSound(): Sound {
    let ctx: AudioContext | null = null
    let out: GainNode | null = null
    let noise: AudioBuffer | null = null
    let low: OscillatorNode | null = null
    let high: OscillatorNode | null = null
    let isOn = true
    let area: Area = 'sill'

    const wake = (): void => {
        if (ctx !== null) {
            if (ctx.state !== 'running') {
                void ctx.resume()
            }
            return
        }
        ctx = new AudioContext()
        out = ctx.createGain()
        out.gain.value = isOn ? 0.8 : 0
        const soft = ctx.createDynamicsCompressor()
        out.connect(soft).connect(ctx.destination)
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
        const data = noise.getChannelData(0)
        let state = 1
        for (let i = 0; i < data.length; i++) {
            state = Math.imul(state, 48271) % 0x7fffffff
            data[i] = state / 0x40000000
        }
        const hum = ctx.createGain()
        hum.gain.value = 0.035
        const dull = ctx.createBiquadFilter()
        dull.type = 'lowpass'
        dull.frequency.value = 260
        dull.connect(hum).connect(out)
        low = ctx.createOscillator()
        high = ctx.createOscillator()
        low.type = 'sawtooth'
        high.type = 'triangle'
        const [a, b] = DRONE[area]
        low.frequency.value = a
        high.frequency.value = b * 1.003
        for (const voice of [low, high]) {
            voice.connect(dull)
            voice.start()
        }
    }

    const sing = (context: AudioContext, to: GainNode, [wave, from, till, long, loud, wait = 0]: Note | Rush): void => {
        const at = context.currentTime + wait
        const gain = context.createGain()
        gain.gain.setValueAtTime(0, at)
        gain.gain.linearRampToValueAtTime(loud, at + Math.min(0.02, long / 4))
        gain.gain.exponentialRampToValueAtTime(0.0008, at + long)
        gain.connect(to)
        if (wave === 'noise') {
            const source = context.createBufferSource()
            source.buffer = noise
            source.loop = true
            const band = context.createBiquadFilter()
            band.type = 'bandpass'
            band.Q.value = 0.8
            band.frequency.setValueAtTime(from, at)
            band.frequency.exponentialRampToValueAtTime(till, at + long)
            source.connect(band).connect(gain)
            source.start(at)
            source.stop(at + long + 0.05)
            return
        }
        const voice = context.createOscillator()
        voice.type = wave
        voice.frequency.setValueAtTime(from, at)
        voice.frequency.exponentialRampToValueAtTime(till, at + long)
        voice.connect(gain)
        voice.start(at)
        voice.stop(at + long + 0.05)
    }

    return {
        wake,
        news: (kind) => {
            if (ctx === null || out === null || !isOn || ctx.state !== 'running') {
                return
            }
            for (const note of SOUNDS[kind] ?? []) {
                sing(ctx, out, note)
            }
        },
        place: (now, boss) => {
            area = now
            const [a, b] = DRONE[now]
            if (ctx !== null && low !== null && high !== null) {
                low.frequency.setTargetAtTime(boss ? a * 0.75 : a, ctx.currentTime, 0.6)
                high.frequency.setTargetAtTime(boss ? b * 1.06 : b * 1.003, ctx.currentTime, 0.6)
            }
        },
        setOn: (on) => {
            isOn = on
            if (ctx !== null && out !== null) {
                out.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.02)
            }
        },
    }
}
