/**
 * Made from noise and a few slow notes. The break is a roar behind you that grows as it gains, the wall hisses under
 * the board, the wind rises with speed, and under the lip everything goes deep and close. A chord opens as you go
 * faster, so that a good line sounds like one.
 */
import type { Rider } from '../core/rider.ts'
import { smooth } from '../core/wave.ts'

function noiseBuffer(context: AudioContext): AudioBuffer {
    const buffer = context.createBuffer(2, context.sampleRate * 3, context.sampleRate)
    let state = 1
    for (let channel = 0; channel < 2; channel++) {
        const data = buffer.getChannelData(channel)
        for (let i = 0; i < data.length; i++) {
            state = Math.imul(state, 48271) % 0x7fffffff
            data[i] = state / 0x40000000
        }
    }
    return buffer
}

function build(ctx: AudioContext) {
    const out = ctx.createDynamicsCompressor()
    out.threshold.value = -16
    out.ratio.value = 5
    const master = ctx.createGain()
    master.gain.value = 0.9
    // Under the lip: a short room with walls of water.
    const room = ctx.createDelay(0.3)
    room.delayTime.value = 0.083
    const back = ctx.createGain()
    back.gain.value = 0
    const dull = ctx.createBiquadFilter()
    dull.type = 'lowpass'
    dull.frequency.value = 900
    master.connect(out)
    master.connect(room).connect(dull).connect(back)
    back.connect(room)
    back.connect(out)
    out.connect(ctx.destination)

    const noise = noiseBuffer(ctx)
    const layer = (type: BiquadFilterType, hz: number, q: number, rate: number) => {
        const source = ctx.createBufferSource()
        source.buffer = noise
        source.loop = true
        source.playbackRate.value = rate
        const filter = ctx.createBiquadFilter()
        filter.type = type
        filter.frequency.value = hz
        filter.Q.value = q
        const gain = ctx.createGain()
        gain.gain.value = 0
        source.connect(filter).connect(gain).connect(master)
        source.start()
        return { filter, gain }
    }
    const wind = layer('bandpass', 500, 0.7, 1)
    const hiss = layer('highpass', 2600, 0.5, 0.9)
    const roar = layer('lowpass', 180, 0.8, 0.5)
    const tear = layer('bandpass', 1100, 0.6, 0.7)

    // The chord: open fifths that slide with the place on the wave.
    const chord = ctx.createGain()
    chord.gain.value = 0
    const veil = ctx.createBiquadFilter()
    veil.type = 'lowpass'
    veil.frequency.value = 200
    veil.Q.value = 2
    veil.connect(chord).connect(master)
    const notes = [1, 1.5, 2.002, 2.997, 4.01].map((ratio, i) => {
        const note = ctx.createOscillator()
        note.type = i % 2 === 0 ? 'sawtooth' : 'triangle'
        note.frequency.value = 55 * ratio
        const gain = ctx.createGain()
        gain.gain.value = 0.16 / (1 + i * 0.4)
        note.connect(gain).connect(veil)
        note.start()
        return { note, ratio }
    })
    return { ctx, master, back, wind, hiss, roar, tear, chord, veil, notes, noise }
}

/** Roots in Hz: where the course changes, the ground note does. */
const ROOTS: readonly (readonly [number, number])[] = [
    [0, 55],
    [500, 73.4],
    [1080, 43.65],
    [1735, 49],
    [2480, 65.4],
    [2790, 58.3],
    [2960, 41.2],
    [3560, 36.7],
    [4200, 73.4],
]

export function createSound() {
    let voices: ReturnType<typeof build> | null = null
    const ease = (param: AudioParam, value: number, seconds = 0.08): void => {
        if (voices !== null) {
            param.setTargetAtTime(value, voices.ctx.currentTime, seconds)
        }
    }
    const thump = (hz: number, loud: number, seconds: number): void => {
        if (voices === null) {
            return
        }
        const { ctx, master } = voices
        const note = ctx.createOscillator()
        const gain = ctx.createGain()
        const now = ctx.currentTime
        note.frequency.setValueAtTime(hz, now)
        note.frequency.exponentialRampToValueAtTime(hz * 0.35, now + seconds)
        gain.gain.setValueAtTime(loud, now)
        gain.gain.exponentialRampToValueAtTime(0.001, now + seconds)
        note.connect(gain).connect(master)
        note.start(now)
        note.stop(now + seconds)
    }
    const splash = (loud: number, seconds: number, hz: number): void => {
        if (voices === null) {
            return
        }
        const { ctx, master, noise } = voices
        const source = ctx.createBufferSource()
        source.buffer = noise
        const filter = ctx.createBiquadFilter()
        filter.type = 'lowpass'
        filter.frequency.setValueAtTime(hz, ctx.currentTime)
        filter.frequency.exponentialRampToValueAtTime(160, ctx.currentTime + seconds)
        const gain = ctx.createGain()
        gain.gain.setValueAtTime(loud, ctx.currentTime)
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds)
        source.connect(filter).connect(gain).connect(master)
        source.start()
        source.stop(ctx.currentTime + seconds)
    }
    return {
        /** Browsers allow sound only from a click. */
        wake(): void {
            if (voices === null && typeof AudioContext !== 'undefined') {
                voices = build(new AudioContext())
            }
            void voices?.ctx.resume()
        },
        /** Not a sound until the next `wake`. */
        sleep(): void {
            void voices?.ctx.suspend()
        },
        ride(rider: Rider, running: boolean): void {
            if (voices === null) {
                return
            }
            const speed = Math.hypot(rider.vx, rider.vy, rider.vz)
            const on = running ? 1 : 0.25
            const far = rider.x - rider.breakX
            const near = smooth(330, 10, far)
            ease(voices.wind.gain.gain, on * (0.02 + 0.3 * (speed / 90) ** 2 * (1 - rider.inside * 0.5)))
            ease(voices.wind.filter.frequency, 320 + speed * 14)
            ease(voices.hiss.gain.gain, on * rider.contact * (0.015 + 0.09 * (speed / 80)))
            ease(voices.roar.gain.gain, on * (0.1 + 0.85 * near ** 2), 0.2)
            ease(voices.roar.filter.frequency, 110 + 420 * near, 0.2)
            ease(voices.tear.gain.gain, on * 0.22 * smooth(110, -30, far), 0.2)
            ease(voices.back.gain, 0.62 * rider.inside, 0.2)
            const root = ROOTS.findLast(([x]) => x <= rider.x)?.[1] ?? 55
            for (const { note, ratio } of voices.notes) {
                ease(note.frequency, root * ratio, 0.25)
            }
            ease(voices.chord.gain, running ? 0.12 + 0.22 * smooth(30, 85, speed) : 0.1, 0.4)
            ease(voices.veil.frequency, 140 + 2200 * smooth(35, 95, speed) ** 2 + 500 * rider.inside, 0.3)
        },
        land(hard: number): void {
            thump(95, Math.min(0.8, 0.12 + hard * 0.02), 0.35)
            splash(Math.min(0.5, 0.05 + hard * 0.014), 0.5, 3000)
        },
        fall(): void {
            splash(0.9, 0.9, 5200)
            thump(60, 0.9, 0.7)
        },
        home(): void {
            splash(0.35, 2.4, 7000)
            for (const [i, hz] of [293.7, 440, 587.3, 880].entries()) {
                setTimeout(() => thump(hz, 0.16, 2.2), i * 110)
            }
        },
        quiet(): void {
            void voices?.ctx.suspend()
        },
    }
}
