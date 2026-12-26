import { createRng } from '@cutaway/core'

import type { Move } from './fight.ts'

const pitch = { Slam: 83, Ring: 149, Cross: 117, Cleave: 188 }

/** Short synthesized effects. The bass falls through the stone crack a few frames after contact. */
export class Sound {
    context: AudioContext | null = null
    grit: AudioBuffer | null = null
    on = true

    unlock(): void {
        if (!this.on || !('AudioContext' in globalThis)) {
            return
        }
        if (!this.context) {
            const ac = new AudioContext()
            this.context = ac
            this.grit = ac.createBuffer(1, ac.sampleRate, ac.sampleRate)
            const samples = this.grit.getChannelData(0)
            const rng = createRng(14)
            for (let i = 0; i < samples.length; i++) {
                samples[i] = rng.range(-1, 1)
            }
        }
        if (this.context.state !== 'running') {
            void this.context.resume()
        }
    }

    tone(from: number, to: number, span: number, loud: number, wait = 0): void {
        const ac = this.context
        if (!ac || !this.on) {
            return
        }
        const start = ac.currentTime + wait
        const osc = ac.createOscillator()
        const volume = ac.createGain()
        osc.type = 'triangle'
        osc.frequency.setValueAtTime(from, start)
        osc.frequency.exponentialRampToValueAtTime(to, start + span)
        volume.gain.setValueAtTime(0, start)
        volume.gain.linearRampToValueAtTime(loud, start + 0.009)
        volume.gain.exponentialRampToValueAtTime(0.001, start + span)
        osc.connect(volume).connect(ac.destination)
        osc.start(start)
        osc.stop(start + span)
    }

    warn(move: Move): void {
        this.tone(pitch[move], pitch[move] * 5, 0.92, 0.14)
    }

    crash(move: Move, hits: number): void {
        const ac = this.context
        if (!ac || !this.on || !this.grit) {
            return
        }
        this.tone(pitch[move] * 2, 26, 0.65, hits ? 0.64 : 0.25)
        this.tone(92, 33, 0.85, 0.32, 0.06)
        if (hits) {
            this.tone(670, 43, 0.13, 0.22)
        }
        const noise = ac.createBufferSource()
        const low = ac.createBiquadFilter()
        const volume = ac.createGain()
        noise.buffer = this.grit
        const now = ac.currentTime
        low.frequency.setValueAtTime(hits ? 3600 : 1200, now)
        low.frequency.exponentialRampToValueAtTime(76, now + 0.47)
        volume.gain.setValueAtTime(hits ? 0.52 : 0.2, now)
        volume.gain.exponentialRampToValueAtTime(0.001, now + 0.75)
        noise.connect(low).connect(volume).connect(ac.destination)
        noise.start()
    }
}
