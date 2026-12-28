import { ease, tau } from './bay.ts'
import { actions, course, mix, strain, tide } from './pace.ts'
import type { Swim } from './swim.ts'

// Continuous voices. Retriggering one means moving its envelope, never starting another copy.
// The hardware clock only smooths parameter changes. All envelopes are read from the swim.
function set(param: AudioParam, value: number, now: number, lag = 0.038) {
    param.setTargetAtTime(value, now, lag)
}
function control(ctx: BaseAudioContext, node: AudioNode, destination: AudioNode) {
    const gain = ctx.createGain()
    gain.gain.value = 0
    node.connect(gain).connect(destination)
    return gain.gain
}
function tone(ctx: BaseAudioContext, destination: AudioNode, hz: number) {
    const source = ctx.createOscillator()
    source.frequency.value = hz
    const volume = control(ctx, source, destination)
    source.start()
    return { volume, hz: source.frequency }
}
function wind(ctx: BaseAudioContext, destination: AudioNode, hz: number, width: number, pan: number, seed: number) {
    const source = ctx.createBufferSource()
    const buff = ctx.createBuffer(1, ctx.sampleRate * 7, ctx.sampleRate)
    const samples = buff.getChannelData(0)
    let n = seed
    for (let i = 0; i < samples.length; i++) {
        n = (Math.imul(n, 1664525) + 1013904223) >>> 0
        samples[i] = n / 2147483648 - 1
    }
    source.buffer = buff
    source.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = hz
    filter.Q.value = width
    const seat = ctx.createStereoPanner()
    seat.pan.value = pan
    source.connect(filter).connect(seat)
    const volume = control(ctx, seat, destination)
    source.start()
    return { volume, hz: filter.frequency }
}
function bell(t: number, seconds: number) {
    return t < 0 ? 0 : ease(t, 0, 0.052) * Math.exp(-t / seconds)
}

export function voices(ctx: BaseAudioContext) {
    const out = ctx.createGain()
    out.gain.value = 0
    out.connect(ctx.destination)
    const air = ctx.createBiquadFilter()
    air.type = 'lowpass'
    air.connect(out)
    const wash = wind(ctx, air, 390, 0.47, -0.58, 221)
    const windward = wind(ctx, air, 1650, 0.75, 0.73, 433)
    const stroke = wind(ctx, air, 910, 0.6, 0, 758)
    const breath = wind(ctx, out, 750, 1.15, -0.12, 29)
    const deep = wind(ctx, out, 143, 1.12, 0, 689)
    const heartbeat = tone(ctx, out, 74)
    const low = tone(ctx, out, mix.lowHz)
    const hull = tone(ctx, out, mix.lowHz * 2)
    const ring = tone(ctx, air, 1362)
    const clapper = tone(ctx, air, 668)
    const answer = tone(ctx, out, 239)
    const gull = tone(ctx, air, 887)
    const string = wind(ctx, air, 1170, 33, -0.38, 883)
    const latch = tone(ctx, out, 105)
    const scrape = wind(ctx, out, 490, 1.4, 0.28, 518)
    const bubbles = tone(ctx, out, 472)
    return function listen(s: Swim, now: number) {
        const t = s.time
        const seconds = s.clock.timeS
        const wet = ease(s.depth, 0, 0.24)
        const panic = ease(t, tide.measure, tide.below)
        const leave = 1 - ease(t, tide.below, tide.dark)
        const pulse = seconds - s.beatAt
        const lub = bell(pulse, 0.06)
        const dub = bell(pulse - 0.17, 0.075)
        const sky = 1 - ease(t, tide.offWatch - 7, tide.offWatch + 12)
        const swell = 0.66 + 0.21 * Math.cos(seconds * 1.14) + 0.13 * Math.sin(seconds * 2.41)
        const quiet = 1 - ease(t, tide.lull - 4, tide.lull + 3) * (1 - ease(t, tide.shade, tide.shade + 12))
        const pull = 0.5 + 0.5 * Math.sin((t * tau) / course.foldS)
        const exertion = (s.effort * (1 + Math.cos(s.stroke)) ** 3) / 8
        set(out.gain, mix.master * leave * ease(seconds, 0, 0.6), now, 0.12)
        set(air.frequency, 9200 - 8920 * wet, now, 0.067)
        set(wash.volume, mix.sea * swell * s.swell * quiet, now)
        set(windward.volume, mix.breeze * (1.15 - swell) * quiet, now)
        set(stroke.volume, exertion * 0.42, now)
        set(stroke.hz, 600 + 1100 * exertion, now)
        set(deep.volume, (0.05 + wet * 0.44 + pull * panic * 0.3) * quiet, now)
        const inhale = Math.sin(s.breath)
        set(breath.hz, (wet ? 330 : 1000) + inhale * 210, now)
        const airNoise = (0.54 + s.effort * 0.54 + panic) * Math.abs(inhale) ** 3
        set(breath.volume, mix.breath * (wet ? 0.09 : airNoise) + bell(seconds - s.gasp, 0.55) * 0.43, now)
        set(heartbeat.volume, (lub + 0.63 * dub) * mix.heart * (0.19 + 0.75 * wet + panic), now, 0.014)
        set(heartbeat.hz, 59 + lub * 34 + dub * 15, now)
        set(
            low.volume,
            mix.drone * (0.11 + 0.54 * wet + 0.74 * pull * ease(t, tide.hem, tide.measure)) * (0.28 + 0.72 * quiet),
            now,
        )
        set(hull.volume, mix.drone * 0.28 * pull * panic, now)
        const cry = (seconds + 10.7) % 15.4
        const call = bell(cry, 0.37) + 0.65 * bell(cry - 0.67, 0.29)
        set(gull.volume, mix.gull * call * sky, now)
        set(gull.hz, 620 + 511 * call + 40 * Math.sin(cry * 23), now)
        set(ring.volume, 0.065 * bell(seconds - s.chime, 0.23), now)
        const toll = seconds - s.rang
        set(clapper.volume, 0.13 * bell(toll, 1.14), now)
        set(answer.volume, 0.094 * bell(toll - actions.replyS, 1.68), now)
        const kite = seconds - s.began.kite
        const thread = ease(kite, 0, 2) * (1 - ease(kite, 9, 15))
        set(string.hz, 1190 + 75 * pull + 218 * thread, now)
        set(string.volume, thread * 0.15, now)
        const hand = s.hand
        const impact = bell(hand.age - strain.slipS, 0.11)
        const clunk = hand.tries === 3 ? bell(hand.age - strain.latchS, 0.32) : 0
        set(latch.volume, impact * 0.065 + clunk * 0.082, now, 0.017)
        set(latch.hz, 122 - clunk * 61 + impact * 18, now)
        const slip = bell(hand.cut, 0.094)
        set(scrape.volume, 0.23 * hand.tension + 0.49 * slip + 0.3 * impact, now, 0.015)
        set(scrape.hz, 320 + hand.tension * 122 + slip * 670, now)
        const bubble = (seconds * 2.74) % 1
        set(bubbles.volume, wet * 0.042 * bell(bubble, 0.135) * (s.effort + Math.max(0, inhale)), now)
        set(bubbles.hz, 320 + bubble * 440 + 93 * Math.cos(seconds * 6.4), now)
    }
}

export class Sound {
    context: AudioContext | null = null
    play: ReturnType<typeof voices> | null = null
    active = false
    enable(on: boolean) {
        if (on === this.active) {
            return
        }
        this.active = on
        if (!on) {
            void this.context?.suspend()
        } else if (typeof AudioContext !== 'undefined') {
            this.context ??= new AudioContext()
            this.play ??= voices(this.context)
            void this.context.resume()
        }
    }
    update(s: Swim) {
        if (this.active && this.context && this.play) {
            this.play(s, this.context.currentTime)
        }
    }
}
