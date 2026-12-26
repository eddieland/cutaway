import { createRng } from '../../../../packages/core/src/rng.ts'
import type { Move } from './raid.ts'

const PITCH: Record<Move, number> = { pyre: 155, crown: 112, fault: 196, pinch: 126 }

export class Sound {
    enabled = true
    private audio: AudioContext | undefined
    private noise: AudioBuffer | undefined
    private output: GainNode | undefined

    open() {
        if (!this.enabled || typeof AudioContext === 'undefined') {
            return
        }
        if (!this.audio) {
            const audio = new AudioContext()
            this.audio = audio
            const rng = createRng(5282)
            this.noise = audio.createBuffer(1, Math.floor(audio.sampleRate / 2), audio.sampleRate)
            const data = this.noise.getChannelData(0)
            for (let i = 0; i < data.length; i += 1) {
                data[i] = rng.range(-1, 1)
            }
            this.output = audio.createGain()
            this.output.gain.value = 0.63
            this.output.connect(audio.destination)
        }
        if (this.audio.state === 'suspended') {
            void this.audio.resume().catch(() => {
                /* Audio remains muted if the browser denies playback. */
            })
        }
    }

    toggle() {
        this.enabled = !this.enabled
        if (this.enabled) {
            this.open()
        }
        if (this.audio && this.output) {
            this.output.gain.setTargetAtTime(this.enabled ? 0.63 : 0, this.audio.currentTime, 0.012)
        }
    }

    private slide(from: number, to: number, lengthS: number, volume: number, type: OscillatorType, delayS = 0) {
        const audio = this.audio
        if (!audio || !this.enabled || !this.output) {
            return
        }
        const start = audio.currentTime + delayS
        const oscillator = audio.createOscillator()
        const gain = audio.createGain()
        oscillator.type = type
        oscillator.frequency.setValueAtTime(from, start)
        oscillator.frequency.exponentialRampToValueAtTime(to, start + lengthS)
        gain.gain.setValueAtTime(0.001, start)
        gain.gain.exponentialRampToValueAtTime(volume, start + 0.017)
        gain.gain.exponentialRampToValueAtTime(0.001, start + lengthS)
        oscillator.connect(gain).connect(this.output)
        oscillator.start(start)
        oscillator.stop(start + lengthS)
    }

    private grit(hz: number, lengthS: number, volume: number) {
        const audio = this.audio
        if (!audio || !this.noise || !this.enabled || !this.output) {
            return
        }
        const start = audio.currentTime
        const source = audio.createBufferSource()
        source.buffer = this.noise
        const filter = audio.createBiquadFilter()
        filter.type = 'lowpass'
        filter.frequency.setValueAtTime(hz, start)
        filter.frequency.exponentialRampToValueAtTime(95, start + lengthS)
        const gain = audio.createGain()
        gain.gain.setValueAtTime(volume, start)
        gain.gain.exponentialRampToValueAtTime(0.001, start + lengthS)
        source.connect(filter).connect(gain).connect(this.output)
        source.start(start)
        source.stop(start + lengthS)
    }

    warn(move: Move) {
        this.slide(PITCH[move], PITCH[move] * 1.31, 0.25, 0.11, 'triangle')
        this.grit(750, 0.22, 0.13)
    }

    slam(move: Move, hits: number) {
        this.slide(107, 33, 0.44, 0.36, 'sine')
        this.slide(PITCH[move] * 0.72, 47, 0.28, hits > 0 ? 0.22 : 0.13, 'triangle')
        this.grit(move === 'fault' ? 3700 : 1800, 0.37, hits > 0 ? 0.61 : 0.46)
    }

    rally() {
        this.slide(75, 146, 0.42, 0.11, 'triangle')
        this.grit(960, 0.4, 0.21)
    }

    end() {
        this.slide(148, 28, 0.93, 0.31, 'triangle')
        this.slide(248, 101, 0.65, 0.09, 'sine', 0.16)
        this.grit(2900, 0.48, 0.56)
    }
}
