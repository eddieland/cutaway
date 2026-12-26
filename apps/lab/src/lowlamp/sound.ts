/** Every sound, made in the page: thuds, a rising chime for ore, a heartbeat for a low lamp, a chord at the end. */
import type { Mark } from './mark.ts'
import type { Game } from './sim.ts'

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24] as const

export class Sound {
    quiet: boolean
    #ctx: AudioContext | null = null
    #out: GainNode | null = null
    #noise: AudioBuffer | null = null
    #streak = 0
    #lastOre = -9
    #beatAt = 0

    constructor(quiet: boolean) {
        this.quiet = quiet
    }

    /** A page may only make a sound after a touch. */
    wake(): void {
        if (this.#ctx !== null) {
            if (this.#ctx.state === 'suspended') {
                void this.#ctx.resume().catch(() => null)
            }
            return
        }
        const ctx = new AudioContext()
        const out = ctx.createGain()
        out.gain.value = 0.5
        out.connect(ctx.destination)
        const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
        const samples = noise.getChannelData(0)
        let seed = 7
        for (let i = 0; i < samples.length; i++) {
            seed = (Math.imul(seed, 1103515245) + 12345) >>> 0
            samples[i] = seed / 2147483648 - 1
        }
        this.#ctx = ctx
        this.#out = out
        this.#noise = noise
    }

    #tone(hz: number, lastS: number, loud: number, shape: OscillatorType = 'triangle', delayS = 0, toHz = hz): void {
        const ctx = this.#ctx
        if (ctx === null || this.#out === null || this.quiet) {
            return
        }
        const at = ctx.currentTime + delayS
        const wave = ctx.createOscillator()
        const gain = ctx.createGain()
        wave.type = shape
        wave.frequency.setValueAtTime(hz, at)
        wave.frequency.exponentialRampToValueAtTime(Math.max(20, toHz), at + lastS)
        gain.gain.setValueAtTime(0, at)
        gain.gain.linearRampToValueAtTime(loud, at + 0.008)
        gain.gain.exponentialRampToValueAtTime(0.0008, at + lastS)
        wave.connect(gain).connect(this.#out)
        wave.start(at)
        wave.stop(at + lastS + 0.05)
    }

    #hiss(hz: number, lastS: number, loud: number, from = 0): void {
        const ctx = this.#ctx
        if (ctx === null || this.#out === null || this.quiet) {
            return
        }
        const source = ctx.createBufferSource()
        source.buffer = this.#noise
        const filter = ctx.createBiquadFilter()
        filter.type = 'lowpass'
        filter.frequency.setValueAtTime(hz, ctx.currentTime)
        filter.frequency.exponentialRampToValueAtTime(Math.max(60, hz * 0.3), ctx.currentTime + lastS)
        const gain = ctx.createGain()
        gain.gain.setValueAtTime(loud, ctx.currentTime)
        gain.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + lastS)
        source.connect(filter).connect(gain).connect(this.#out)
        source.start(0, from)
        source.stop(ctx.currentTime + lastS + 0.05)
    }

    react(game: Game, mark: Mark): void {
        for (const { type, x, n } of game.happenings) {
            switch (type) {
                case 'blow': {
                    this.#hiss(n === 1 ? 700 : 1500, 0.07, n === 1 ? 0.12 : 0.3, (x % 9) / 12)
                    if (n === 0) {
                        this.#tone(150, 0.06, 0.18, 'square', 0, 90)
                    }
                    break
                }
                case 'break': {
                    this.#hiss(900, 0.16, 0.34, (x % 7) / 10)
                    break
                }
                case 'pocket': {
                    this.#streak = game.timeS - this.#lastOre < 1.6 ? Math.min(this.#streak + 1, SCALE.length - 1) : 0
                    this.#lastOre = game.timeS
                    const hz = 523 * 2 ** ((SCALE[this.#streak] ?? 0) / 12)
                    this.#tone(hz, 0.28, 0.2)
                    this.#tone(hz * 2, 0.16, 0.07, 'sine')
                    break
                }
                case 'full': {
                    this.#tone(330, 0.16, 0.2, 'square')
                    this.#tone(247, 0.24, 0.2, 'square', 0.15)
                    break
                }
                case 'over': {
                    this.#tone(208, 0.3, 0.32, 'sawtooth', 0, 175)
                    this.#tone(139, 0.55, 0.34, 'sawtooth', 0.17, 104)
                    break
                }
                case 'safe': {
                    this.#tone(392, 0.2, 0.18)
                    this.#tone(587, 0.4, 0.2, 'triangle', 0.1)
                    break
                }
                case 'shed': {
                    this.#tone(620, 0.22, 0.22, 'triangle', 0, 170)
                    this.#hiss(1800, 0.08, 0.16, 0.3)
                    break
                }
                case 'sold': {
                    for (let i = 0; i < 7; i++) {
                        this.#tone(784 * 2 ** ((SCALE[i] ?? 0) / 12), 0.12, 0.12, 'triangle', i * 0.055)
                    }
                    break
                }
                case 'helper-sold': {
                    this.#tone(1047, 0.1, 0.05)
                    this.#tone(1319, 0.12, 0.05, 'triangle', 0.08)
                    break
                }
                case 'balloon': {
                    this.#tone(392, 0.9, 0.16, 'sine', 0, 1568)
                    break
                }
                case 'bought': {
                    for (const [i, step] of [0, 4, 7, 12].entries()) {
                        this.#tone(392 * 2 ** (step / 12), 0.5, 0.16, 'triangle', i * 0.09)
                    }
                    break
                }
                case 'fuse': {
                    this.#hiss(5000, 1.1, 0.1)
                    break
                }
                case 'blast': {
                    this.#hiss(1100, 0.9, 1)
                    this.#tone(95, 0.7, 0.7, 'sine', 0, 28)
                    break
                }
                case 'hurt': {
                    this.#tone(220, 0.3, 0.25, 'sawtooth', 0, 90)
                    break
                }
                case 'out': {
                    this.#tone(294, 1.6, 0.25, 'sine', 0, 73)
                    break
                }
                case 'blocked': {
                    this.#tone(110, 0.2, 0.25, 'square')
                    break
                }
                case 'fetched':
                case 'layer': {
                    this.#tone(147, 2.4, 0.25, 'sine')
                    this.#tone(220, 2.2, 0.14, 'triangle', 0.12)
                    break
                }
                case 'lamp-lit': {
                    for (const [i, step] of [0, 7, 12, 16, 19].slice(0, 1 + n).entries()) {
                        this.#tone(196 * 2 ** (step / 12), 2.6, 0.16, 'sine', i * 0.1)
                    }
                    break
                }
                case 'seal': {
                    this.#hiss(260, 2.6, 0.9)
                    this.#tone(55, 2.6, 0.5, 'sine', 0, 41)
                    break
                }
                case 'found': {
                    for (const [i, step] of [-12, 0, 7, 12, 16, 19, 24, 28, 31].entries()) {
                        this.#tone(196 * 2 ** (step / 12), 9, 0.12, i % 2 === 0 ? 'sine' : 'triangle', i * 0.55)
                    }
                    break
                }
                case 'woke': {
                    break
                }
            }
        }
        // Two soft beats while the lamp does not reach home, faster the less of it there is.
        const below = game.y > 0 && (game.mode === 'free' || game.mode === 'ride')
        if (below && (mark.over || game.lampS < 4) && game.timeS > this.#beatAt) {
            this.#beatAt = game.timeS + 0.45 + Math.min(1, game.lampS / 24) * 0.55
            this.#tone(70, 0.16, 0.6, 'sine', 0, 45)
            this.#tone(62, 0.14, 0.4, 'sine', 0.14, 40)
        }
    }
}
