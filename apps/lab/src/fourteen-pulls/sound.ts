import { createRng } from '@cutaway/core'

import type { Round } from './round.ts'

const rate = 24000
const cycle = 2 * Math.PI

function sample(ctx: AudioContext, length: number, voice: (t: number, n: number) => number) {
    const buffer = ctx.createBuffer(1, Math.ceil(length * rate), rate)
    const samples = buffer.getChannelData(0)
    const random = createRng(146)
    for (let i = 0; i < samples.length; i++) {
        const t = i / rate
        samples[i] = voice(t, random.range(-1, 1)) * Math.min(1, (length - t) * 60)
    }
    return buffer
}

function bank(ctx: AudioContext) {
    let wash = 0
    let foam = 0
    let grain = 0
    return {
        sea: sample(ctx, 6, (t, n) => {
            wash = wash * 0.982 + n * 0.018
            return (wash + n * 0.012) * (0.36 + 0.18 * Math.sin((t * cycle) / 3))
        }),
        chain: sample(ctx, 0.5, (t, n) => {
            const tooth = (t * 12 + t * t * 19) % 1
            const ring = Math.sin(710 * t * cycle) + Math.sin(1317 * t * cycle) + Math.sin(2394 * t * cycle)
            return (n + ring * 0.5) * Math.exp(-tooth * 6) * (0.13 + t * 0.45)
        }),
        blow: sample(ctx, 0.88, (t, n) => {
            grain = grain * 0.72 + n * 0.28
            foam = foam * 0.86 + n * 0.14
            const oak = (grain + n * 0.27 + Math.sin(216 * t * cycle) * 0.38) * Math.exp(-t * 26)
            const u = Math.max(0, t - 0.058)
            const thud = Math.sin(cycle * (49 * u + 1.8 * (1 - Math.exp(-u * 47)))) * Math.exp(-11 * u)
            const hiss = (foam + 0.08 * n) * Math.min(1, u * 8) * Math.exp(-u * 4)
            return Math.tanh(oak * 1.3 + thud * 0.87 + hiss)
        }),
        knot: sample(ctx, 0.16, (t, n) => (0.18 * n + 0.06 * Math.sin(360 * cycle * t)) * Math.exp(-32 * t)),
        brass: sample(
            ctx,
            0.55,
            (t, n) =>
                0.24 *
                (n * Math.exp(-90 * t) +
                    (Math.sin(940 * t * cycle) + 0.38 * Math.sin(1543 * t * cycle)) * Math.exp(-11 * t)),
        ),
        strain: sample(ctx, 2.5, (t, n) => {
            const vibration = Math.sin(cycle * (81 * t + 5 * t * t) + 0.15 * Math.sin(45 * t))
            return (vibration * 0.12 + n * 0.02) * Math.sin((Math.PI * t) / 2.5)
        }),
    }
}

export function soundscape() {
    const ctx = new AudioContext()
    const buffers = bank(ctx)
    const out = ctx.createGain()
    out.connect(ctx.destination)
    const surf = ctx.createGain()
    surf.connect(out)
    const sea = ctx.createBufferSource()
    sea.buffer = buffers.sea
    sea.loop = true
    sea.connect(surf)
    sea.start()
    const strike = (buffer: AudioBuffer, pitch = 1) => {
        const source = ctx.createBufferSource()
        source.buffer = buffer
        source.playbackRate.value = pitch
        source.connect(out)
        source.start()
    }
    return (r: Round, changed: boolean) => {
        if (r.paused) {
            void ctx.suspend()
            return
        }
        if (ctx.state !== 'running') {
            void ctx.resume()
        }
        const { phase } = r
        out.gain.value = r.sound && phase !== 'pin' ? 0.81 : 0
        surf.gain.value = phase === 'heave' || phase === 'wait' ? 0.18 : 1
        if (!changed) {
            return
        }
        if (phase === 'ready') {
            strike(buffers.knot, r.fight.play.taut ? 1.6 : 0.82)
        }
        if (phase === 'drop') {
            strike(buffers.chain)
        }
        if (phase === 'impact' && r.bay !== undefined) {
            strike(buffers.blow, 0.92 + r.bay * 0.08)
        }
        if (phase === 'drain' && r.cut) {
            strike(buffers.brass)
        }
        if (phase === 'raise') {
            strike(buffers.strain)
        }
    }
}
