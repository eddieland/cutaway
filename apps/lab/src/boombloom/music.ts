import { patterns, section } from './clock.ts'
import type { Cue } from './score.ts'
import { synthesize } from './synthesis.ts'

// One chord per call and answer. Semitones from C. Hold the home key for the first lesson.
const marsh = [5, 5, 5, 5, -2, 0, 5, 2, -2, 0, 2, 0, -2, 5, 0, 2, -2, 0, 5, 2, 0, 5]
const ice = [-3, 5, 0, 7, -3, 5, 2, 4, 5, 7, -3, 0, 2, 5, 7, -3, 2, 4, 5, 7, 4, -3]
const forge = [2, 0, 2, 7, 2, -3, 7, 0, 2, 5, 7, 2, 5, 7, -3, 0, 2, 7, 2, 0, 7, 2]

function pitch(semitones: number) {
    return 2 ** (semitones / 12)
}

function chant(order: string, step: number, third: number) {
    switch (order) {
        case 'Guard': {
            return [0, 0, -5, 0][step]
        }
        case 'Strike': {
            return [7, third, 0, 7][step]
        }
        case 'Bloom': {
            return [third, 7, 12, 7][step]
        }
        default: {
            return [0, third, 7, third][step]
        }
    }
}

export function createMusic(ctx: BaseAudioContext, destination: AudioNode) {
    const kit = synthesize(ctx)
    const mix = ctx.createWaveShaper()
    // Memoryless soft ceiling. A lookahead limiter would move the beat against the picture.
    mix.curve = Float32Array.from({ length: 2049 }, (_, i) => 0.86 * Math.tanh(1.4 * (i / 1024 - 1)))
    mix.connect(destination)

    // Early reflections on the singers and scenery, dry center for the player's hands.
    const room = ctx.createGain()
    room.connect(mix)
    const walls = ctx.createBiquadFilter()
    walls.frequency.value = 2400
    room.connect(walls)
    for (const reflection of [-0.047, 0.083, -0.167, 0.263]) {
        const delay = ctx.createDelay()
        delay.delayTime.value = Math.abs(reflection)
        const level = ctx.createGain()
        level.gain.value = 0.19 * Math.exp(-4 * Math.abs(reflection))
        const side = ctx.createStereoPanner()
        side.pan.value = Math.sign(reflection) * 0.82
        walls.connect(delay).connect(level).connect(side).connect(mix)
    }

    function prepare(buffer: AudioBuffer, level: number, rate = 1, pan = 0) {
        const source = ctx.createBufferSource()
        source.buffer = buffer
        source.playbackRate.value = rate
        const amp = ctx.createGain()
        amp.gain.value = level
        source.connect(amp)
        if (pan === 0) {
            amp.connect(mix)
        } else {
            const side = ctx.createStereoPanner()
            side.pan.value = pan
            amp.connect(side).connect(room)
        }
        return { source, amp }
    }

    function sound(buffer: AudioBuffer, at: number, level: number, rate = 1, pan = 0, gate = 0) {
        const { source, amp } = prepare(buffer, level, rate, pan)
        if (gate > 0) {
            // Low notes last longer when pitched down. Leave air for the next consonant.
            amp.gain.setValueAtTime(level, at + gate - 0.065)
            amp.gain.linearRampToValueAtTime(0, at + gate)
        }
        source.start(at)
        return source
    }

    function drum(at: number | 'live', pad: number) {
        const skin = prepare(kit.pads[pad] ?? kit.kick, pad === 1 || pad === 2 ? 0.53 : 0.46)
        const rattle = pad === 3 ? prepare(kit.rain, 0.19, 0.54) : undefined
        // Building the graph can cross a hardware buffer boundary. Read the live clock last,
        // leaving three render quanta to start both layers together. The score keeps its exact date.
        const when = at === 'live' ? ctx.currentTime + 384 / ctx.sampleRate : at
        skin.source.start(when)
        rattle?.source.start(when)
    }

    function tick(at: number) {
        sound(kit.tick, at, 0.32)
    }

    function play(at: number, cue: Cue) {
        const { beat, stage, seconds, frenzy, order, boss } = cue
        const step = (beat + 4) % 4
        const turn = Math.floor(beat / 8)
        const root = (stage === 0 ? marsh : stage === 1 ? ice : forge)[turn] ?? 5
        const third = root === 2 || root === -3 || root === 4 ? 3 : 4
        const swing = at + 0.57 * seconds
        const lead = stage === 0 ? kit.reed : stage === 1 ? kit.ice : kit.pipe
        const bare = cue.demo || (stage === 0 && beat < 24)
        const low = pitch(root)
        const high = root > 3 ? root - 12 : root

        if (step % 2 === 0) {
            sound(kit.kick, at, boss ? 0.35 : 0.27, boss ? 0.89 : 1)
            sound(kit.bass, at, step === 0 ? 0.2 : 0.155, step === 2 && turn % 2 === 0 ? pitch(root + 7) : low)
        } else {
            sound(kit.clap, at, step === 1 ? 0.29 : 0.25, stage === 2 ? 0.83 : 1)
            if (boss) {
                sound(kit.kick, at, 0.21, 0.97)
            }
            if (!bare && (step === 3 || turn % 2 === 1)) {
                sound(kit.bass, swing, 0.132, pitch(root + (step === 3 ? 7 : 12)))
            }
        }
        sound(kit.rain, swing, step % 2 === 0 ? 0.068 : 0.042, stage === 1 ? 0.78 : 1, step % 2 ? 0.47 : -0.47)
        if (step === 0 && !bare) {
            sound(lead, at, 0.091, pitch(high), -0.46)
            sound(lead, at + 0.015, 0.079, pitch(high + 7), 0.46)
            if (stage === 2) {
                sound(kit.pipe, at, 0.18, low * 0.25, -0.28)
            }
            if (stage === 1 || cue.wind !== 0) {
                const wind = sound(kit.wind, at, stage === 1 ? 0.118 : 0.097, pitch(high), 0.65 * cue.wind)
                // Direction survives mono. Tailwind climbs from the fifth to the octave, headwind falls home.
                if (cue.wind !== 0) {
                    wind.playbackRate.setValueAtTime(pitch(high), at)
                    wind.playbackRate.linearRampToValueAtTime(pitch(high + (cue.wind > 0 ? 5 : -7)), at + seconds * 2)
                }
            }
        }
        if (stage === 2 && step % 2 === 1) {
            sound(kit.anvil, at, 0.19, low, step === 1 ? -0.41 : 0.41)
        }
        if (beat >= section - 4 && stage < 2) {
            // Preview the incoming instrument on A, shared by both keys on either side of the pass.
            sound(stage === 0 ? kit.ice : kit.pipe, swing, 0.065 + 0.028 * step, pitch(step % 2 ? 9 : -3), 0.36)
        }
        if (frenzy) {
            sound(kit.rain, at, 0.078, 1.12)
            sound(kit.kick, swing, step % 2 ? 0.14 : 0.09, step % 2 ? 2.4 : 3.7, 0.43)
            if (step === 3) {
                sound(kit.clap, at + 0.785 * seconds, 0.12, 1.15, -0.45)
            }
        }

        if (order === '') {
            if (!bare) {
                // Pass the motif across the field in the gaps between hand drums.
                const interval = (turn % 2 ? [7, third, 0, 7] : [0, third, 7, 12])[step] ?? 0
                if (step !== turn % 4) {
                    sound(lead, swing, 0.147, pitch(high + interval + (stage === 1 ? 7 : 0)), step < 2 ? -0.35 : 0.35)
                }
                if (stage === 0 && step === 2) {
                    sound(kit.frog, at, 0.13, low, 0.55)
                    sound(kit.frog, at + 0.21, 0.098, low * 1.26, 0.55)
                }
            }
        } else if (order === 'Miss') {
            if (step < 2) {
                sound(kit.singers[3] ?? kit.frog, at, 0.23, pitch(high - 1 - step * 4), -0.18, seconds * 0.75)
                sound(kit.frog, at + 0.074, 0.126, 1 - step * 0.24, 0.35)
            }
        } else {
            const name = order === 'Strike' || order === 'Guard' || order === 'Bloom' ? order : 'March'
            const voice = kit.singers[Number(patterns[name][step])] ?? kit.frog
            const note = high + (chant(order, step, third) ?? 0)
            const gain = cue.warn ? 0.125 : step === 0 || step === 3 ? 0.235 : 0.184
            const gate = seconds * (step === 1 || order === 'Strike' ? 0.6 : 0.87)
            sound(voice, at, gain, pitch(note), -0.17, gate)
            sound(voice, at + 0.022, gain * 0.57, pitch(note - 0.18), 0.35, gate)
            if (frenzy && !cue.warn) {
                sound(voice, at + 0.01, 0.159, pitch(high + (step % 2 ? 0 : 7)), -0.58, gate)
                sound(voice, at + 0.036, 0.12, pitch(high + third), 0.61, gate)
            }
        }
        if (cue.warn) {
            sound(kit.brass, at, 0.16, 0.82)
            sound(kit.brass, at + seconds / 3, 0.165, 1.12)
            sound(kit.brass, at + (2 * seconds) / 3, 0.18, 1.55)
        }
        if (cue.impact) {
            sound(kit.clap, at, 0.27, order === 'Strike' ? 0.72 : 0.38)
            if (order === 'Guard') {
                sound(kit.ice, at, 0.215, pitch(high + 7), -0.36)
                sound(kit.ice, at + 0.083, 0.17, pitch(high + 12), 0.36)
            } else {
                sound(kit.pipe, at, 0.22, 0.42, -0.41)
            }
        }
        if (cue.finish) {
            sound(kit.kick, at, 0.25)
            sound(kit.ice, at, 0.15, low, 0.26)
            sound(kit.ice, at + 0.086, 0.12, low * 1.5, -0.26)
        }
    }
    return { drum, tick, play }
}
