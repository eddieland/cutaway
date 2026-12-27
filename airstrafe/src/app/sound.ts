import { clamp, createRandom } from '../core/math.ts'
import type { Touchdown } from './body.ts'

export interface Sound {
    /** A new run, or a fall: clean transfers are counted from the start. */
    begin: () => void
    /** Has to be called from a tap, a click or a key: browsers stay silent until then. */
    start: () => void
    /** The page went away. The next `start` brings it back. */
    rest: () => void
    /** `side`: where the ramp is, -1 on the left to 1 on the right. */
    update: (speed: number, onRamp: boolean, side: number) => void
    /** Down on a ramp: a thud for what went into it, and a rush of air for a transfer that kept its speed. */
    land: (touchdown: Touchdown) => void
    /** Into the front of a ramp. */
    hit: () => void
    chime: (hz: number) => void
    /** Struck steel, for a spark: short, bright, and never in the way of the next one. */
    strike: (hz: number, loud: number) => void
    toggle: () => void
}

interface Layer {
    filter: BiquadFilterNode
    gain: GainNode
}

/** The overtones of a struck bar, which are not whole multiples: that is what makes it steel. */
const PARTIALS = [
    [1, 1, 0.5],
    [2.76, 0.4, 0.22],
    [5.4, 0.18, 0.09],
] as const

const layer = (audio: BaseAudioContext, noise: AudioBuffer, out: AudioNode, type: BiquadFilterType, q = 1): Layer => {
    const source = audio.createBufferSource()
    source.buffer = noise
    source.loop = true
    const filter = audio.createBiquadFilter()
    filter.type = type
    filter.Q.value = q
    const gain = audio.createGain()
    gain.gain.value = 0
    source.connect(filter).connect(gain).connect(out)
    source.start()
    return { filter, gain }
}

const LOUD = 0.75
/** A transfer that keeps this much, of what body.ts calls clean, is one to hear: it cost less than 4 of a hundred. */
const HEARD_CLEAN = 0.65
/** The note of a struck bar, above the song of the ramp. */
const STRUCK_HZ = 660
/** Clean transfers in a row climb these over it. */
const CLIMB = [0, 2, 4, 7, 9, 12, 14, 16] as const

/**
 * Wind, the ramp under you, and a chime. All of it is one buffer of noise through filters, and a sine. The ramp sings,
 * higher as you get faster, and falls silent in the air, where the wind opens: the speed and the line can be heard.
 * `make` is there for a check that listens to it.
 */
export const createSound = (make: () => BaseAudioContext = () => new AudioContext()): Sound => {
    let context: BaseAudioContext | null = null
    let wind: Layer | null = null
    let scrape: Layer | null = null
    let edge: Layer | null = null
    let song: Layer[] = []
    let beside: AudioNode | null = null
    /** Left and right. Null where a browser cannot. */
    let pan: AudioParam | null = null
    let noise: AudioBuffer | null = null
    /** Clean transfers in a row. */
    let clean = 0
    let master: GainNode | null = null
    /** How fast the run is, of the fastest. */
    let share = 0
    let muted = false
    /** Its clock stands still, and what is asked of it now would all sound at once when it wakes. */
    const sleeps = (): boolean => context instanceof AudioContext && context.state !== 'running'

    /** Noise that comes at once and goes, through a filter that moves from one place to another. */
    const burst = (type: BiquadFilterType, [from, to]: readonly [number, number], loud: number, seconds: number): void => {
        if (context === null || master === null || noise === null || sleeps()) {
            return
        }
        const now = context.currentTime
        const source = context.createBufferSource()
        source.buffer = noise
        const filter = context.createBiquadFilter()
        filter.type = type
        filter.frequency.setValueAtTime(from, now)
        filter.frequency.exponentialRampToValueAtTime(to, now + seconds)
        const gain = context.createGain()
        gain.gain.setValueAtTime(0.0001, now)
        gain.gain.exponentialRampToValueAtTime(loud, now + (type === 'bandpass' ? seconds * 0.35 : 0.006))
        gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds)
        source.connect(filter).connect(gain).connect(master)
        source.start(now, 0.5, seconds)
    }
    /** A low note that falls. */
    const drop = (from: number, to: number, loud: number, seconds: number): void => {
        if (context === null || master === null || sleeps()) {
            return
        }
        const now = context.currentTime
        const tone = context.createOscillator()
        const gain = context.createGain()
        tone.frequency.setValueAtTime(from, now)
        tone.frequency.exponentialRampToValueAtTime(to, now + seconds)
        gain.gain.setValueAtTime(loud, now)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds)
        tone.connect(gain).connect(master)
        tone.start(now)
        tone.stop(now + seconds)
    }

    return {
        begin() {
            clean = 0
        },
        start() {
            if (context !== null) {
                void (context as AudioContext).resume()
                return
            }
            context = make()
            noise = context.createBuffer(1, context.sampleRate * 3, context.sampleRate)
            const data = noise.getChannelData(0)
            const random = createRandom(3)
            for (let i = 0; i < data.length; i += 1) {
                data[i] = random() * 2 - 1
            }
            master = context.createGain()
            master.gain.value = muted ? 0 : LOUD
            master.connect(context.destination)
            wind = layer(context, noise, master, 'bandpass')
            const panner = 'createStereoPanner' in context ? context.createStereoPanner() : null
            pan = panner?.pan ?? null
            beside = panner ?? context.createGain()
            beside.connect(master)
            scrape = layer(context, noise, beside, 'lowpass')
            edge = layer(context, noise, beside, 'bandpass', 0.7)
            song = [layer(context, noise, beside, 'bandpass', 14), layer(context, noise, beside, 'bandpass', 18)]
        },
        rest() {
            void (context as AudioContext | null)?.suspend()
        },
        update(speed, onRamp, side) {
            if (context === null || wind === null || scrape === null || edge === null) {
                return
            }
            const now = context.currentTime
            share = clamp(speed / 2200, 0, 1.4)
            // In the air there is only the wind, and it opens.
            const open = onRamp ? 0.7 : 1.25
            wind.filter.frequency.setTargetAtTime((220 + share * 1500) * open, now, 0.08)
            wind.gain.gain.setTargetAtTime(share * share * 0.55 * open, now, 0.08)
            const goes = onRamp ? 0.02 : 0.06
            const on = onRamp ? 1 : 0
            scrape.filter.frequency.setTargetAtTime(90 + share * 260, now, 0.05)
            scrape.gain.gain.setTargetAtTime(on * (0.34 + share * 0.5), now, goes)
            edge.filter.frequency.setTargetAtTime(1300 + share * 2600, now, 0.05)
            edge.gain.gain.setTargetAtTime(on * share * 0.11, now, goes)
            // Two octaves from a crawl to the fastest, so that a little more speed is a little higher.
            const note = 150 * 2 ** (share * 1.7)
            for (const [i, { filter, gain }] of song.entries()) {
                filter.frequency.setTargetAtTime(note * (i + 1), now, 0.05)
                gain.gain.setTargetAtTime((on * clamp(share * 2, 0, 1) * 3) / (i + 1), now, goes)
            }
            pan?.setTargetAtTime(clamp(side, -1, 1) * 0.5, now, 0.05)
        },
        land({ impact, isTransfer, clean: kept }) {
            const hard = clamp((impact - 40) / 420, 0, 1)
            if (hard > 0) {
                burst('lowpass', [420, 90], 0.5 * hard, 0.16)
                drop(120, 48, 0.42 * hard, 0.2)
            }
            if (kept > HEARD_CLEAN) {
                // The note grows with the speed, as the wind does that it has to be heard over.
                burst('bandpass', [700, 3600], 0.32 * kept, 0.42)
                this.strike(STRUCK_HZ * 2 ** ((CLIMB[Math.min(clean, CLIMB.length - 1)] ?? 0) / 12), (0.3 + share * 0.5) * kept)
                clean += 1
            } else if (isTransfer) {
                clean = 0
            }
        },
        hit() {
            clean = 0
            burst('lowpass', [900, 70], 0.9, 0.35)
            drop(90, 32, 0.7, 0.4)
        },
        chime(hz) {
            if (context === null || master === null || sleeps()) {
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
        strike(hz, loud) {
            if (context === null || master === null || sleeps()) {
                return
            }
            const now = context.currentTime
            for (const [partial, share, seconds] of PARTIALS) {
                const tone = context.createOscillator()
                const gain = context.createGain()
                tone.frequency.value = hz * partial
                gain.gain.setValueAtTime(0.0001, now)
                gain.gain.exponentialRampToValueAtTime(0.26 * loud * share, now + 0.004)
                gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds)
                tone.connect(gain).connect(master)
                tone.start(now)
                tone.stop(now + seconds)
            }
        },
        toggle() {
            muted = !muted
            if (master !== null) {
                master.gain.value = muted ? 0 : LOUD
            }
        },
    }
}
