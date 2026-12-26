import { dice } from '../mesh.ts'
import type { Blow, Fighter } from './bout.ts'

// Short transients, no soundtrack. All parts of a contact start on the same audio clock reading.
export function noise() {
    let ctx: AudioContext | undefined
    let hiss: AudioBuffer | undefined
    let muted = false
    function wake() {
        if (muted) {
            return
        }
        if (!ctx) {
            ctx = new AudioContext({ latencyHint: 'interactive' })
            hiss = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.4), ctx.sampleRate)
            const data = hiss.getChannelData(0)
            const rand = dice(4653)
            for (let i = 0; i < data.length; i++) {
                data[i] = rand() * 2 - 1
            }
        }
        if (ctx.state === 'suspended') {
            void ctx.resume()
        }
    }
    function sound(hz: number, length: number, level: number, tone = false) {
        if (!ctx || !hiss || muted) {
            return
        }
        const t = ctx.currentTime
        const volume = ctx.createGain()
        volume.gain.setValueAtTime(0.0001, t)
        volume.gain.linearRampToValueAtTime(level, t + 0.003)
        volume.gain.exponentialRampToValueAtTime(0.0001, t + length)
        volume.connect(ctx.destination)
        let pulse: AudioScheduledSourceNode
        if (tone) {
            const source = ctx.createOscillator()
            source.type = 'triangle'
            source.frequency.setValueAtTime(hz, t)
            source.frequency.exponentialRampToValueAtTime(hz * (hz > 500 ? 0.99 : 0.42), t + length)
            source.connect(volume)
            pulse = source
        } else {
            const noiseSource = ctx.createBufferSource()
            const filter = ctx.createBiquadFilter()
            noiseSource.buffer = hiss
            filter.type = 'lowpass'
            filter.frequency.value = hz
            noiseSource.connect(filter).connect(volume)
            pulse = noiseSource
        }
        pulse.start(t)
        pulse.stop(t + length)
    }
    function play(f: Fighter, blow: Blow) {
        if (blow.ringing) {
            sound(blow.first ? 1282 : 741, 0.35, 0.085, true)
            if (blow.first) {
                sound(1966, 0.19, 0.048, true)
            }
        }
        if (blow.damage) {
            const heavy = blow.damage >= 10
            sound(f.weapon === 'Bow' ? 4400 : f.weapon === 'Spark' ? 6700 : 2400, heavy ? 0.2 : 0.117, 0.34)
            sound(f.weapon === 'Hoof' ? 92 : heavy ? 151 : 207, heavy ? 0.32 : 0.18, 0.31, true)
            if (blow.flare) {
                sound(380, 0.37, 0.12, true)
            }
        } else if (blow.contact === 'Parry' || blow.contact === 'Clang') {
            sound(5100, 0.09, 0.22)
            sound(blow.contact === 'Parry' ? 1712 : 872, 0.235, 0.09, true)
        } else if (blow.contact === 'Dodge' || blow.contact === 'Short') {
            sound(1100, 0.32, 0.24)
        }
    }
    return {
        wake,
        play,
        sound,
        toggle() {
            muted = !muted
            wake()
            return muted
        },
    }
}
