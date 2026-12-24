/** Every sound is made here from a tone or a breath of noise. Nothing plays until the first tap allows it. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16]
const noteHz = (step: number) => 440 * 2 ** ((SCALE[step % SCALE.length] ?? 0) / 12)

export function createSound() {
    let ctx: AudioContext | null = null
    let out: AudioNode | null = null
    let hiss: AudioBuffer | null = null
    let isMuted = false
    let clinkAt = 0
    let clinks = 0

    /** Call it from a tap or a key: a browser lets sound start only then. */
    function unlock(): void {
        if (ctx === null) {
            ctx = new AudioContext()
            const squeeze = ctx.createDynamicsCompressor()
            squeeze.threshold.value = -18
            squeeze.ratio.value = 6
            const master = ctx.createGain()
            master.gain.value = 0.7
            squeeze.connect(master).connect(ctx.destination)
            out = squeeze
            hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
            const data = hiss.getChannelData(0)
            let state = 1
            for (let i = 0; i < data.length; i++) {
                state = Math.imul(state, 48271) % 0x7fffffff
                data[i] = state / 0x40000000
            }
        }
        if (ctx.state !== 'running') {
            ctx.resume().catch(() => {
                // Still silent. The next tap tries again.
            })
        }
    }

    function fade(gain: number, lengthS: number, afterS: number): GainNode | null {
        if (ctx?.state !== 'running' || out === null || isMuted) {
            return null
        }
        const node = ctx.createGain()
        const at = ctx.currentTime + afterS
        node.gain.setValueAtTime(0, ctx.currentTime)
        node.gain.setValueAtTime(gain, at)
        node.gain.exponentialRampToValueAtTime(0.0008, at + lengthS)
        node.connect(out)
        return node
    }

    function tone(type: OscillatorType, fromHz: number, toHz: number, lengthS: number, gain: number, afterS = 0): void {
        const node = fade(gain, lengthS, afterS)
        if (node === null || ctx === null) {
            return
        }
        const voice = ctx.createOscillator()
        voice.type = type
        const at = ctx.currentTime + afterS
        voice.frequency.setValueAtTime(fromHz, at)
        voice.frequency.exponentialRampToValueAtTime(toHz, at + lengthS)
        voice.connect(node)
        voice.start(at)
        voice.stop(at + lengthS)
    }

    function breath(fromHz: number, toHz: number, lengthS: number, gain: number): void {
        const node = fade(gain, lengthS, 0)
        if (node === null || ctx === null) {
            return
        }
        const source = ctx.createBufferSource()
        source.buffer = hiss
        source.loop = true
        const filter = ctx.createBiquadFilter()
        filter.type = 'lowpass'
        filter.frequency.setValueAtTime(fromHz, ctx.currentTime)
        filter.frequency.exponentialRampToValueAtTime(toHz, ctx.currentTime + lengthS)
        source.connect(filter).connect(node)
        source.start()
        source.stop(ctx.currentTime + lengthS)
    }

    return {
        unlock,
        toggle: () => {
            isMuted = !isMuted
            return isMuted
        },
        swell: () => tone('sawtooth', 60, 420, 0.3, 0.16),
        burst: (isFirst: boolean) => {
            breath(isFirst ? 5200 : 2400, 90, isFirst ? 1.1 : 0.5, isFirst ? 1 : 0.5)
            tone('sine', isFirst ? 170 : 130, 32, isFirst ? 0.8 : 0.4, isFirst ? 1 : 0.6)
            for (let i = 0; i < (isFirst ? 8 : 4); i++) {
                tone('triangle', noteHz(i) * 2, noteHz(i) * 2, 0.35, 0.07, 0.05 + i * 0.045)
            }
        },
        /** Loot on the floor. Many land at once, so most of them are not heard. */
        clink: (size: number) => {
            if (ctx === null || (ctx.currentTime < clinkAt && size < 4)) {
                return
            }
            clinkAt = ctx.currentTime + 0.028
            clinks += 1
            if (size === 4) {
                tone('sine', 190, 60, 0.22, 0.6)
                tone('triangle', 660, 640, 0.5, 0.12)
            } else {
                const hz = 1700 + ((clinks * 977) % 2300)
                tone('triangle', hz, hz * 0.97, 0.07, size === 2 ? 0.05 : 0.028)
            }
        },
        /** Higher with each piece of the same color. */
        take: (ofColor: number, size: number) => {
            const hz = noteHz(ofColor) * (size === 4 ? 0.75 : size === 2 ? 1 : 1.5)
            tone('triangle', hz * 0.8, hz, 0.16, 0.34)
            tone('sine', hz * 2, hz * 2, 0.2, 0.1)
        },
        set: () => {
            for (const [i, step] of [0, 2, 3, 5].entries()) {
                tone('triangle', noteHz(step), noteHz(step), 0.6, 0.2, i * 0.055)
                tone('sine', noteHz(step) * 2, noteHz(step) * 2, 0.7, 0.09, i * 0.055)
            }
        },
        drop: () => tone('triangle', 420, 170, 0.13, 0.26),
        full: () => tone('square', 130, 110, 0.07, 0.12),
        tick: (left: number) => tone('square', left === 1 ? 1320 : 880, left === 1 ? 1320 : 880, 0.06, 0.12),
        gone: () => breath(6000, 300, 0.45, 0.4),
        land: () => {
            breath(700, 60, 0.35, 0.8)
            tone('sine', 110, 34, 0.4, 0.9)
        },
        heroHits: (share: number) => {
            breath(5200, 500, 0.12, 0.3 + share)
            tone('square', 420, 120, 0.09, 0.14 + share * 0.5)
        },
        bossHits: () => {
            breath(900, 80, 0.2, 0.7)
            tone('sine', 150, 48, 0.2, 0.7)
        },
        won: () => {
            for (const [i, step] of [0, 2, 3, 5, 7].entries()) {
                tone('triangle', noteHz(step), noteHz(step), 0.5, 0.22, i * 0.08)
            }
        },
        lost: () => {
            for (const [i, hz] of [330, 262, 196, 131].entries()) {
                tone('triangle', hz, hz * 0.94, 0.45, 0.28, i * 0.15)
            }
        },
    }
}
