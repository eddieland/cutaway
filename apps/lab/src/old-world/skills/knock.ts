import { dice } from '../mesh.ts'

// A short filtered scrape and two dying resonances per contact. Synthesize at the
// contact key so the next stroke never has to wait for a file or a decoded sample.
export function workshop() {
    let context: AudioContext | undefined
    let noise: AudioBuffer | undefined
    let muted = false
    function unlock() {
        if (!context) {
            context = new AudioContext()
            noise = context.createBuffer(1, Math.ceil(context.sampleRate * 0.5), context.sampleRate)
            const random = dice(721)
            const samples = noise.getChannelData(0)
            for (let i = 0; i < samples.length; i++) {
                samples[i] = random() * 2 - 1
            }
        }
        if (context.state === 'suspended') {
            void context.resume()
        }
    }
    function sound(hz: number, volume: number, duration: number, rough = false, delay = 0) {
        if (!context || muted || !noise) {
            return
        }
        const t = context.currentTime + delay
        const gain = context.createGain()
        gain.gain.setValueAtTime(0, t)
        gain.gain.linearRampToValueAtTime(volume, t + 0.006)
        gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
        gain.connect(context.destination)
        if (rough) {
            const source = context.createBufferSource()
            const filter = context.createBiquadFilter()
            source.buffer = noise
            filter.type = 'bandpass'
            filter.frequency.value = hz
            source.connect(filter).connect(gain)
            source.start(t)
            source.stop(t + duration)
        } else {
            const hit = context.createOscillator()
            hit.frequency.setValueAtTime(hz, t)
            hit.frequency.exponentialRampToValueAtTime(hz * 0.85, t + duration)
            hit.connect(gain)
            hit.start(t)
            hit.stop(t + duration)
        }
    }
    function knock(wood: boolean, n: number, last: boolean) {
        sound(wood ? 1150 : 2900, 0.38, 0.19, true)
        sound((wood ? 168 : 347) + n * 13, 0.18, 0.23)
        sound((wood ? 611 : 1321) + n * 19, 0.055, wood ? 0.13 : 0.44)
        if (last) {
            sound(400, 0.42, 0.36, true, 0.04)
            sound(96, 0.23, 0.39, false, 0.075)
            sound(1850, 0.32, 0.18, true, 0.1)
        }
    }
    function toggle() {
        muted = !muted
        unlock()
        return muted
    }
    return { unlock, toggle, knock, sound }
}
