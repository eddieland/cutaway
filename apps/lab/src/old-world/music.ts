// Two little oscillators per voice. Six local rounds share a pulse so the bars can overlap at the border.
const rounds = [
    [7, 12, 14, 16, 19, -1, 16, 14, 12, 9, 7, -1, 4, 7, 9, -1, 5, 9, 12, 16, 14, -1, 11, 7, 9, 5, 4, 2, 0, -1, 4, -1],
    [
        16, -1, 19, 23, -1, 26, -1, -1, 19, -1, 16, 14, 11, -1, -1, -1, 12, 16, -1, 23, 21, -1, 16, -1, 14, 11, -1, 7,
        9, -1, -1, -1,
    ],
    [4, 5, 8, -1, 11, 12, 8, 5, 4, -1, 0, 4, 5, -1, 8, -1, 11, 12, 16, 17, 16, 12, 11, -1, 8, 5, 4, -1, 0, -1, 5, -1],
    [
        9, -1, 12, -1, 14, 15, 14, -1, 9, 7, -1, 3, 5, -1, 7, -1, 12, -1, 15, 17, 19, -1, 14, 12, 10, -1, 9, -1, 3, 5,
        7, -1,
    ],
    [0, 0, -1, 7, 6, -1, 3, -1, 2, 2, -1, 9, 8, -1, 3, -1, 0, 12, 0, 7, 6, -1, 10, -1, 8, 7, 3, 2, 0, -1, -1, -1],
    [12, 7, 9, 4, 7, -1, 2, 4, 5, 9, 5, 4, 7, -1, -1, -1, 9, 12, 16, 14, 12, 7, 4, -1, 5, -1, 2, 7, 4, 2, 0, -1],
]
const bass = [
    [0, 9, 5, 7],
    [4, 7, 0, 2],
    [4, 0, 5, 4],
    [9, 3, 5, 7],
    [0, 2, 0, 8],
    [0, 5, 9, 7],
]
export function music() {
    let audio: AudioContext | undefined
    let bus: GainNode | undefined
    let noise: AudioBuffer | undefined
    let muted = false
    let tick = 0
    let next = 0
    const weight = new Float32Array(6)
    function unlock() {
        if (!audio) {
            audio = new AudioContext()
            bus = audio.createGain()
            bus.connect(audio.destination)
            noise = audio.createBuffer(1, audio.sampleRate * 0.42, audio.sampleRate)
            const data = noise.getChannelData(0)
            for (let i = 0; i < data.length; i++) {
                data[i] = (((i * 1511) % 173) * 0.012 - 1) * Math.sin(i * i)
            }
        }
        if (audio.state === 'suspended') {
            void audio.resume()
        }
    }
    function toggle() {
        if (!audio) {
            unlock()
            return
        }
        muted = !muted
        if (bus) {
            bus.gain.setTargetAtTime(muted ? 0 : 1, audio.currentTime, 0.03)
        }
    }
    function note(time: number, hz: number, sec: number, gain: number, wave: OscillatorType) {
        if (!audio || !bus) {
            return
        }
        const osc = audio.createOscillator()
        osc.type = wave
        osc.frequency.value = hz
        const volume = audio.createGain()
        volume.gain.setValueAtTime(0, time)
        volume.gain.linearRampToValueAtTime(gain, time + 0.012)
        volume.gain.exponentialRampToValueAtTime(0.0001, time + sec)
        osc.connect(volume).connect(bus)
        osc.start(time)
        osc.stop(time + sec)
    }
    function sound(name: string) {
        if (!audio || !bus || !noise || muted) {
            return
        }
        const now = audio.currentTime
        if (name === 'ring' || name === 'tick' || name === 'peal') {
            const heavy = name === 'peal'
            const hz = heavy ? 164 : name === 'ring' ? 732 : 391
            note(now, hz, heavy ? 2 : 0.28, name === 'tick' ? 0.036 : 0.14, 'sine')
            note(now, hz * 2.71, heavy ? 1.37 : 0.15, heavy ? 0.12 : 0.029, 'sine')
            return
        }
        if (name === 'horn') {
            note(now, 146.83, 1.96, 0.14, 'sawtooth')
            note(now + 0.32, 220, 2.41, 0.125, 'sawtooth')
            return
        }
        const source = audio.createBufferSource()
        const filter = audio.createBiquadFilter()
        const volume = audio.createGain()
        source.buffer = noise
        filter.frequency.value = name === 'step' ? 421 : name === 'axe' ? 1381 : 3120
        volume.gain.setValueAtTime(name === 'axe' ? 0.18 : 0.056, now)
        volume.gain.exponentialRampToValueAtTime(0.0001, now + (name === 'water' ? 0.39 : 0.138))
        source.connect(filter).connect(volume).connect(bus)
        source.start()
        if (name === 'axe') {
            note(now, 122, 0.12, 0.14, 'triangle')
        }
    }
    function update(area: number) {
        if (!audio || muted) {
            return
        }
        next = Math.max(next, audio.currentTime)
        while (next < audio.currentTime + 0.16) {
            for (let i = 0; i < 6; i++) {
                const mix = (weight[i] ?? 0) * 0.81 + (i === area ? 0.19 : 0)
                weight[i] = mix
                if (mix < 0.015) {
                    continue
                }
                const n = rounds[i]?.[tick % 32] ?? -1
                const root = bass[i]?.[Math.floor((tick % 32) / 8)] ?? 0
                if (n >= 0) {
                    note(next, 261.63 * 2 ** (n / 12), 0.32, 0.035 * mix, i % 2 === 0 ? 'square' : 'triangle')
                }
                if (tick % 2 === 0) {
                    note(next, 65.41 * 2 ** ((root + (tick % 4 === 2 ? 7 : 0)) / 12), 0.51, 0.069 * mix, 'triangle')
                }
            }
            tick++
            next += 0.1875
        }
    }
    return { unlock, toggle, sound, update, enabled: () => Boolean(audio) && !muted }
}
