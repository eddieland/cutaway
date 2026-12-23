import { clamp, createRandom } from '../core/math.ts'

export interface Sound {
    start: () => void
    update: (speed: number, onRamp: boolean) => void
    chime: (hz: number) => void
    toggle: () => void
}

interface Layer {
    filter: BiquadFilterNode
    gain: GainNode
}

const layer = (audio: AudioContext, noise: AudioBuffer, out: GainNode, type: BiquadFilterType): Layer => {
    const source = audio.createBufferSource()
    source.buffer = noise
    source.loop = true
    const filter = audio.createBiquadFilter()
    filter.type = type
    const gain = audio.createGain()
    gain.gain.value = 0
    source.connect(filter).connect(gain).connect(out)
    source.start()
    return { filter, gain }
}

/** Wind, the ramp under you, and a chime. All of it is one buffer of noise through filters, and a sine. */
export const createSound = (): Sound => {
    let context: AudioContext | null = null
    let wind: Layer | null = null
    let scrape: Layer | null = null
    let master: GainNode | null = null
    let muted = false

    return {
        start() {
            if (context !== null) {
                void context.resume()
                return
            }
            context = new AudioContext()
            const noise = context.createBuffer(1, context.sampleRate * 3, context.sampleRate)
            const data = noise.getChannelData(0)
            const random = createRandom(3)
            for (let i = 0; i < data.length; i += 1) {
                data[i] = random() * 2 - 1
            }
            master = context.createGain()
            master.gain.value = muted ? 0 : 0.5
            master.connect(context.destination)
            wind = layer(context, noise, master, 'bandpass')
            scrape = layer(context, noise, master, 'lowpass')
        },
        update(speed, onRamp) {
            if (context === null || wind === null || scrape === null) {
                return
            }
            const now = context.currentTime
            const share = clamp(speed / 2200, 0, 1.4)
            wind.filter.frequency.setTargetAtTime(220 + share * 1500, now, 0.08)
            wind.gain.gain.setTargetAtTime(share * share * 0.55, now, 0.08)
            scrape.filter.frequency.setTargetAtTime(90 + share * 260, now, 0.05)
            scrape.gain.gain.setTargetAtTime(onRamp ? 0.25 + share * 0.5 : 0, now, onRamp ? 0.02 : 0.09)
        },
        chime(hz) {
            if (context === null || master === null) {
                return
            }
            const now = context.currentTime
            const tone = context.createOscillator()
            const gain = context.createGain()
            tone.frequency.value = hz
            gain.gain.setValueAtTime(0.22, now)
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6)
            tone.connect(gain).connect(master)
            tone.start(now)
            tone.stop(now + 0.6)
        },
        toggle() {
            muted = !muted
            if (master !== null) {
                master.gain.value = muted ? 0 : 0.5
            }
        },
    }
}
