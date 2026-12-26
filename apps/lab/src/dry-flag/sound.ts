import { createRng } from '@cutaway/core'

type Touch = 'dig' | 'heap' | 'pat' | 'gift'

// The drag of grit lasts longer than the little thump when the palm lands.
const touches = {
    dig: { gritHz: 2300, grit: 0.42, decayS: 0.053, palmHz: 175, palm: 0.055 },
    heap: { gritHz: 1100, grit: 0.53, decayS: 0.038, palmHz: 145, palm: 0.12 },
    pat: { gritHz: 1550, grit: 0.59, decayS: 0.021, palmHz: 230, palm: 0.21 },
    gift: { gritHz: 3550, grit: 0.37, decayS: 0.016, palmHz: 440, palm: 0.14 },
}

function mix() {
    const ctx = new AudioContext()
    const master = ctx.createGain()
    master.gain.value = 0
    master.connect(ctx.destination)

    // One stereo noise bed. Read at different rates so the breakers and spray drift out of sync.
    const noise = ctx.createBuffer(2, ctx.sampleRate * 3, ctx.sampleRate)
    const rng = createRng(831)
    for (let channel = 0; channel < noise.numberOfChannels; channel++) {
        const samples = noise.getChannelData(channel)
        for (let i = 0; i < samples.length; i++) {
            samples[i] = rng.range(-1, 1)
        }
    }

    function voice(input: AudioNode) {
        const volume = ctx.createGain()
        volume.gain.value = 0
        input.connect(volume).connect(master)
        return volume.gain
    }

    function wash(type: BiquadFilterType, hz: number, rate: number) {
        const source = ctx.createBufferSource()
        source.buffer = noise
        source.loop = true
        source.playbackRate.value = rate
        const filter = ctx.createBiquadFilter()
        filter.type = type
        filter.frequency.value = hz
        source.connect(filter)
        source.start()
        return { gain: voice(filter), hz: filter.frequency }
    }

    const swell = wash('lowpass', 230, 0.64)
    const foam = wash('bandpass', 800, 0.89)
    const fizz = wash('bandpass', 4800, 1)
    const sand = wash('bandpass', 1500, 0.93)
    const palm = ctx.createOscillator()
    const thud = voice(palm)
    palm.start()
    return { ctx, master, swell, foam, fizz, sand, palm, thud }
}

// Retrigger the same voices even for a very fast stroke. Keep the preceding tail continuous.
function strike(gain: AudioParam, now: number, level: number, decayS: number) {
    gain.cancelScheduledValues(now)
    gain.setTargetAtTime(level, now, 0.0015)
    gain.setTargetAtTime(0, now + 0.005, decayS)
}

export function createSound() {
    let audio: ReturnType<typeof mix> | undefined
    let audible = false
    const rng = createRng(182)

    function enable(on: boolean) {
        if (on && typeof AudioContext !== 'undefined') {
            audio ??= mix()
            if (audio.ctx.state !== 'running') {
                void audio.ctx.resume().catch(() => null)
            }
        }
        audible = on
        if (audio !== undefined) {
            audio.master.gain.setTargetAtTime(on ? 0.76 : 0, audio.ctx.currentTime, 0.018)
        }
    }

    function update(timeS: number, surf: number, hiss: number, farewell: number) {
        if (!audible || audio === undefined) {
            return
        }
        const now = audio.ctx.currentTime
        const tide = surf * (1 - farewell) + 0.5 * Math.sin(farewell * Math.PI)
        const breath = 0.5 + 0.3 * Math.sin(timeS * 1.3) + 0.2 * Math.sin(timeS * 2.6)
        audio.swell.gain.setTargetAtTime(0.13 + 0.09 * breath + 0.58 * tide, now, 0.21)
        audio.foam.hz.setTargetAtTime(550 + 900 * tide + 130 * breath, now, 0.13)
        audio.foam.gain.setTargetAtTime(0.026 + 0.21 * tide, now, 0.11)
        audio.fizz.gain.setTargetAtTime(0.008 + 0.13 * hiss * (1 - farewell) + 0.021 * tide, now, 0.06)
    }

    function pat(tool: Touch) {
        if (!audible || audio === undefined) {
            return
        }
        const now = audio.ctx.currentTime
        const touch = touches[tool]
        const pitch = rng.range(0.86, 1.14)
        audio.sand.hz.setTargetAtTime(touch.gritHz * pitch, now, 0.004)
        strike(audio.sand.gain, now, touch.grit, touch.decayS)
        audio.palm.frequency.setValueAtTime(touch.palmHz * pitch, now)
        audio.palm.frequency.setTargetAtTime(82, now, 0.016)
        strike(audio.thud, now, touch.palm, 0.017)
    }

    return { enable, update, pat }
}
