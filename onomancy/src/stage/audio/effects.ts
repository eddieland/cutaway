import { Rng, lerp } from '../core/rng.ts'
import { RATE, burst, filter, finish, loop, midiHz, mix, peakOf, saturate, seconds, strike, tone } from './dsp.ts'
import type { Mode, Wave } from './dsp.ts'
import { renderDrum, renderNote } from './instruments.ts'
import type { InstrumentId } from './instruments.ts'

export type Ground = 'grass' | 'mud' | 'snow' | 'wood' | 'straw'
export const GROUNDS: readonly Ground[] = ['grass', 'mud', 'snow', 'wood', 'straw']
export type Texture = 'soft' | 'crunchy' | 'wet' | 'leafy'
export const TEXTURES: readonly Texture[] = ['soft', 'crunchy', 'wet', 'leafy']

export type EffectId =
    // Bodies and ground.
    | 'step'
    | 'munch'
    | 'splash'
    | 'dig'
    | 'thump'
    | 'whoosh'
    | 'block'
    | 'hit'
    // Things.
    | 'bell'
    | 'coin'
    | 'page'
    | 'slip'
    | 'lid'
    | 'burst'
    // The interface.
    | 'tap'
    | 'boop'
    | 'open'
    | 'close'
    | 'confirm'
    | 'cannot'
    // News.
    | 'reward'
    | 'fanfare'
    | 'sad'
    | 'twinkle'

interface Touch {
    /** 0 a light touch, 1 a heavy one. For steps, the weight of the animal. */
    weight: number
    ground: Ground
    /** What is being chewed. */
    texture: Texture
}
export type EffectOptions = Partial<Touch>

interface Effect {
    /** Loudness on the scale of `loudness` in dsp.ts. */
    db: number
    /** How many different ones there are. */
    takes: number
    /** True where a heavier touch is louder. */
    heavy?: true
    render: (rng: Rng, touch: Touch) => Wave
}

export const EFFECTS: Record<EffectId, Effect> = {
    step: { db: -29, takes: 4, heavy: true, render: step },
    munch: { db: -24, takes: 3, render: munch },
    splash: { db: -21, takes: 2, heavy: true, render: splash },
    dig: { db: -23, takes: 3, render: dig },
    thump: { db: -18, takes: 2, heavy: true, render: thump },
    whoosh: { db: -24, takes: 3, heavy: true, render: whoosh },
    block: { db: -17, takes: 2, heavy: true, render: block },
    hit: { db: -11, takes: 3, heavy: true, render: hit },
    bell: { db: -19, takes: 1, render: bell },
    coin: { db: -23, takes: 3, render: coin },
    page: { db: -26, takes: 3, render: page },
    slip: { db: -28, takes: 3, render: slip },
    lid: { db: -21, takes: 2, render: lid },
    burst: { db: -14, takes: 1, render: jarBurst },
    tap: { db: -27, takes: 3, render: tap },
    boop: { db: -25, takes: 3, render: boop },
    open: { db: -29, takes: 1, render: open },
    close: { db: -30, takes: 1, render: close },
    confirm: { db: -25, takes: 1, render: confirm },
    cannot: { db: -27, takes: 1, render: cannot },
    reward: { db: -20, takes: 1, render: reward },
    fanfare: { db: -17, takes: 1, render: fanfare },
    sad: { db: -21, takes: 1, render: sad },
    twinkle: { db: -26, takes: 3, render: twinkle },
}

export function renderEffect(id: EffectId, options: EffectOptions = {}, take = 0): Wave {
    const { weight = 0.5, ground = 'grass', texture = 'crunchy' } = options
    const rng = new Rng(`${id}/${take}/${ground}/${texture}`)
    const { db, heavy, render } = EFFECTS[id]
    return finish(ease(render(rng, { weight, ground, texture })), db + (heavy ? lerp(-6, 3, weight) : 0))
}

/** Brings whatever still rings at the end down to nothing. */
function ease(data: Wave): Wave {
    const tail = Math.min(data.length * 0.3, 0.7 * RATE)
    for (let i = 0; i < tail; i++) {
        data[data.length - 1 - i] *= (i / tail) ** 1.5
    }
    return data
}

interface Crumble {
    at: number
    dur: number
    count: number
    low: number
    high: number
    gain: number
    ring?: number
}

/** Many tiny breaks: snow, crusts, dry stalks, gravel. */
function crumble(out: Wave, rng: Rng, c: Crumble): void {
    for (let i = 0; i < c.count; i++) {
        // Thickest at the start.
        const at = c.at + c.dur * rng.next() ** 1.4
        const hz = c.low * (c.high / c.low) ** rng.next()
        const gain = c.gain * rng.next() ** 2
        burst(out, rng, { at, dur: 0.012, hz, q: 2, attack: 0.0004, decay: c.ring ?? 0.002, gain })
    }
}

/** The body arriving on the ground. Its upper part is there so that a phone's speaker has something to play. */
function thud(out: Wave, rng: Rng, w: number, gain: number): void {
    const deep = lerp(150, 78, w)
    const at = 0.004
    tone(out, {
        at,
        dur: 0.18,
        hz: [deep * 1.7, deep, deep * 0.85],
        decay: 0.035 + w * 0.03,
        gain: gain * (0.3 + w),
    })
    burst(out, rng, {
        at,
        dur: 0.08,
        hz: 560 - w * 200,
        q: 0.8,
        decay: 0.014 + w * 0.012,
        gain: gain * (0.5 + 1.4 * w),
    })
}

function step(rng: Rng, { weight: w, ground }: Touch): Wave {
    const out = seconds(0.34)
    const push = 0.09 + w * 0.05
    switch (ground) {
        case 'grass': {
            thud(out, rng, w, 0.34)
            burst(out, rng, {
                dur: 0.1 + w * 0.05,
                hz: 2900,
                toHz: 1700,
                q: 0.6,
                attack: 0.012,
                decay: 0.03,
                gain: 0.32,
            })
            crumble(out, rng, { at: 0, dur: 0.14, count: 14, low: 2500, high: 7000, gain: 0.3 })
            burst(out, rng, { at: push, dur: 0.1, hz: 3800, q: 0.6, gain: 0.09 })
            break
        }
        case 'mud': {
            thud(out, rng, w, 0.55)
            burst(out, rng, { dur: 0.11, hz: 1300, toHz: 380, q: 2.4, attack: 0.006, decay: 0.03, gain: 0.7 })
            // It lets go of the foot again.
            burst(out, rng, { at: push + 0.03, dur: 0.12, hz: 420, toHz: 1500, q: 5, gain: 0.5 + w * 0.3 })
            tone(out, { at: push + 0.12, dur: 0.045, hz: [360, 900], gain: 0.3, decay: 0.02 })
            break
        }
        case 'snow': {
            thud(out, rng, w, 0.26)
            crumble(out, rng, { at: 0, dur: 0.15 + w * 0.06, count: 90, low: 900, high: 4200, gain: 0.55 })
            crumble(out, rng, { at: 0.05, dur: 0.16, count: 50, low: 600, high: 2000, gain: 0.45, ring: 0.004 })
            burst(out, rng, { dur: 0.2, hz: 1700, toHz: 1000, q: 1.6, gain: 0.12 })
            break
        }
        case 'wood': {
            const board = rng.range(0.88, 1.14) * lerp(1.25, 0.85, w)
            strike(out, 0.004, [
                { hz: 172 * board, gain: 0.8, decay: 0.05 },
                { hz: 318 * board, gain: 0.6, decay: 0.04 },
                { hz: 547 * board, gain: 0.7, decay: 0.028 },
                { hz: 902 * board, gain: 0.55, decay: 0.018 },
                { hz: 1490 * board, gain: 0.16, decay: 0.01 },
            ])
            burst(out, rng, { at: 0.004, dur: 0.03, hz: 2300, q: 0.8, decay: 0.004, gain: 0.4 })
            break
        }
        case 'straw': {
            thud(out, rng, w, 0.26)
            crumble(out, rng, { at: 0, dur: 0.24, count: 46, low: 3000, high: 9500, gain: 0.7, ring: 0.0012 })
            burst(out, rng, { dur: 0.2, hz: 5600, q: 0.5, gain: 0.07 })
            break
        }
    }
    return out
}

function munch(rng: Rng, { texture }: Touch): Wave {
    const out = seconds(1.25)
    for (let i = 0; i < 4; i++) {
        bite(out, rng, texture, 0.02 + i * rng.range(0.26, 0.29), i ? 0.75 : 1)
    }
    return out
}

function bite(out: Wave, rng: Rng, texture: Texture, at: number, gain: number): void {
    switch (texture) {
        case 'soft': {
            burst(out, rng, { at, dur: 0.1, hz: 650, toHz: 380, q: 1, decay: 0.03, gain: 0.8 * gain })
            burst(out, rng, { at: at + 0.12, dur: 0.09, hz: 480, toHz: 1100, q: 5, gain: 0.45 })
            break
        }
        case 'crunchy': {
            strike(
                out,
                at,
                [
                    { hz: rng.range(620, 900), gain: 0.4, decay: 0.012 },
                    { hz: rng.range(1500, 2200), gain: 0.4, decay: 0.008 },
                ],
                gain,
            )
            crumble(out, rng, { at, dur: 0.1, count: 60, low: 1100, high: 5200, gain })
            crumble(out, rng, { at: at + 0.13, dur: 0.09, count: 26, low: 900, high: 3200, gain: 0.5 * gain })
            break
        }
        case 'wet': {
            burst(out, rng, { at, dur: 0.07, hz: 1900, toHz: 520, q: 3, decay: 0.02, gain: 1.1 * gain })
            for (let k = 0; k < 4; k++) {
                const hz = rng.range(400, 950)
                const t = at + 0.05 + rng.next() * 0.14
                tone(out, { at: t, dur: 0.04, hz: [hz, hz * 2.1], decay: 0.016, gain: 0.3 })
            }
            burst(out, rng, { at: at + 0.11, dur: 0.1, hz: 700, toHz: 2300, q: 6, gain: 0.5 })
            break
        }
        case 'leafy': {
            burst(out, rng, { at, dur: 0.13, hz: 3300, toHz: 5400, q: 1.1, gain: 0.35 * gain })
            crumble(out, rng, { at, dur: 0.13, count: 34, low: 2400, high: 8000, gain: 0.8 * gain })
            crumble(out, rng, { at: at + 0.14, dur: 0.08, count: 12, low: 1800, high: 5000, gain: 0.5 })
            break
        }
    }
}

/** Drops fall back one by one. Each is a bubble: a short tone that rises as it closes. */
export function drips(out: Wave, rng: Rng, at: number, dur: number, count: number, gain: number): void {
    for (let i = 0; i < count; i++) {
        const hz = rng.range(500, 1900)
        const t = at + dur * rng.next() ** 1.5
        tone(out, { at: t, dur: 0.06, hz: [hz, hz * rng.range(1.25, 1.8)], decay: 0.014, gain: gain * rng.next() })
    }
}

function splash(rng: Rng, { weight }: Touch): Wave {
    const out = seconds(1.3)
    burst(out, rng, { dur: 0.3, hz: 1500, toHz: 700, q: 0.6, attack: 0.004, decay: 0.07, gain: 1 })
    burst(out, rng, { at: 0.05, dur: 0.75, hz: 4200, toHz: 2400, q: 0.5, attack: 0.05, decay: 0.16, gain: 0.45 })
    tone(out, { at: 0.02, dur: 0.22, hz: [300, 130, 210], decay: 0.07, gain: 0.7 * weight })
    drips(out, rng, 0.12, 0.95, 26, 0.32)
    return out
}

function dig(rng: Rng): Wave {
    const out = seconds(0.75)
    // Claws go in and drag, and the dirt lands behind.
    burst(out, rng, { dur: 0.2, hz: 900, toHz: 1900, q: 1, attack: 0.03, gain: 0.6 })
    crumble(out, rng, { at: 0.01, dur: 0.2, count: 60, low: 700, high: 3400, gain: 0.8, ring: 0.003 })
    tone(out, { dur: 0.1, hz: [190, 110], decay: 0.03, gain: 0.5 })
    for (let i = 0; i < 16; i++) {
        const at = 0.3 + rng.next() * 0.34
        burst(out, rng, { at, dur: 0.03, hz: rng.range(260, 900), q: 1.2, decay: 0.008, gain: 0.5 * rng.next() })
    }
    return out
}

function thump(rng: Rng, { weight }: Touch): Wave {
    const out = seconds(0.7)
    const deep = lerp(135, 70, weight)
    tone(out, { dur: 0.45, hz: [deep * 2, deep, deep * 0.8], decay: 0.08, gain: 0.6, second: 0.5, third: 0.3 })
    burst(out, rng, { dur: 0.16, hz: 430, q: 0.6, attack: 0.002, decay: 0.035, gain: 2 })
    // What it landed on, and the rest of it arriving.
    burst(out, rng, { at: 0.02, dur: 0.3, hz: 2200, toHz: 1300, q: 0.6, attack: 0.02, decay: 0.07, gain: 0.22 })
    burst(out, rng, { at: 0.13, dur: 0.12, hz: 280, q: 0.8, decay: 0.025, gain: 0.4 })
    return out
}

function whoosh(rng: Rng, { weight }: Touch): Wave {
    const dur = lerp(0.28, 0.5, weight)
    const out = seconds(dur + 0.05)
    const top = lerp(2600, 1300, weight)
    burst(out, rng, { dur: dur * 0.6, hz: top * 0.3, toHz: top, q: 1.6, attack: dur * 0.5, gain: 0.8 })
    burst(out, rng, { at: dur * 0.42, dur: dur * 0.58, hz: top, toHz: top * 0.25, q: 1.4, decay: dur * 0.2, gain: 1 })
    return out
}

function block(rng: Rng): Wave {
    const out = seconds(0.5)
    strike(out, 0, [
        { hz: 236, gain: 0.9, decay: 0.05 },
        { hz: 391, gain: 0.8, decay: 0.045 },
        { hz: 702, gain: 0.5, decay: 0.03 },
        { hz: 1180, gain: 0.35, decay: 0.018 },
    ])
    burst(out, rng, { dur: 0.05, hz: 1900, q: 0.7, decay: 0.007, gain: 0.8 })
    burst(out, rng, { at: 0.02, dur: 0.25, hz: 900, toHz: 400, q: 0.8, decay: 0.05, gain: 0.25 })
    return out
}

function hit(rng: Rng, { weight }: Touch): Wave {
    const out = seconds(0.9)
    tone(out, { dur: 0.5, hz: [260, 110, 62, 52], decay: 0.1, attack: 0.001, gain: 0.7, second: 0.5, third: 0.4 })
    burst(out, rng, { dur: 0.24, hz: 850, toHz: 380, q: 0.6, attack: 0.001, decay: 0.05, gain: 3 })
    burst(out, rng, { dur: 0.06, hz: 2700, q: 0.5, attack: 0.0004, decay: 0.009, gain: 1.4 })
    saturate(out, 1.8 + weight)
    burst(out, rng, { at: 0.05, dur: 0.6, hz: 1500, toHz: 600, q: 0.5, attack: 0.03, decay: 0.13, gain: 0.16 })
    crumble(out, rng, { at: 0.1, dur: 0.6, count: 22, low: 700, high: 3500, gain: 0.22 })
    return out
}

/** Pitch, loudness, and ring of a hand bell's partials, as ratios of its note. */
const BELL: readonly (readonly [ratio: number, gain: number, decay: number])[] = [
    [0.5, 0.35, 1.5],
    [1, 1, 1.1],
    [1.2, 0.55, 0.75],
    [1.51, 0.3, 0.5],
    [2, 0.7, 0.6],
    [2.74, 0.4, 0.32],
    [3.01, 0.3, 0.26],
    [3.76, 0.25, 0.17],
    [5.33, 0.16, 0.09],
]

/** A hand bell, a little cracked. Each partial is two, close together, so that it shivers. */
export function bellModes(rng: Rng, noteHz: number, ring = 1): Mode[] {
    return BELL.flatMap(([ratio, gain, decay]) => [
        { hz: noteHz * ratio, gain: gain * 0.6, decay: decay * ring },
        { hz: noteHz * ratio * rng.range(1.0015, 1.004), gain: gain * 0.4, decay: decay * ring * 0.9 },
    ])
}

function bell(rng: Rng): Wave {
    const out = seconds(3.2)
    const modes = bellModes(rng, 698)
    for (const [at, gain] of [
        [0, 1],
        [0.21, 0.55],
        [0.44, 0.8],
    ]) {
        strike(out, at, modes, gain)
        burst(out, rng, { at, dur: 0.02, hz: 3800, q: 0.8, decay: 0.003, gain: gain * 0.5 })
    }
    return out
}

function coin(rng: Rng): Wave {
    const out = seconds(0.6)
    const note = rng.range(2150, 2450)
    for (const [at, k, gain] of [
        [0, 1, 0.8],
        [0.075, 1.19, 1],
        [0.21, 1.04, 0.3],
    ]) {
        const hz = note * k
        strike(
            out,
            at,
            [
                { hz, gain: 0.8, decay: 0.09 },
                { hz: hz * 1.51, gain: 0.55, decay: 0.07 },
                { hz: hz * 2.32, gain: 0.45, decay: 0.045 },
                { hz: hz * 3.4, gain: 0.25, decay: 0.03 },
            ],
            gain,
        )
    }
    burst(out, rng, { dur: 0.02, hz: 1500, q: 0.8, decay: 0.004, gain: 0.6 })
    return out
}

function page(rng: Rng): Wave {
    const out = seconds(0.55)
    burst(out, rng, { dur: 0.32, hz: 1700, toHz: 5200, q: 0.8, gain: 0.7 })
    // The sheet buckles as it goes over.
    for (let i = 0; i < 9; i++) {
        const at = 0.06 + i * 0.026 * rng.range(0.7, 1.3)
        burst(out, rng, { at, dur: 0.02, hz: rng.range(900, 2600), q: 1.4, decay: 0.004, gain: 0.7 * rng.next() })
    }
    burst(out, rng, { at: 0.33, dur: 0.12, hz: 700, q: 0.7, decay: 0.022, gain: 0.8 })
    return out
}

function slip(rng: Rng): Wave {
    const out = seconds(0.26)
    burst(out, rng, { dur: 0.17, hz: 3200, toHz: 6800, q: 0.9, gain: 0.8 })
    crumble(out, rng, { at: 0.02, dur: 0.15, count: 12, low: 2500, high: 7000, gain: 0.5 })
    return out
}

const clay = (rng: Rng, hz: number): Mode[] => [
    { hz, gain: 0.8, decay: 0.055 },
    { hz: hz * rng.range(1.52, 1.66), gain: 0.6, decay: 0.045 },
    { hz: hz * rng.range(2.3, 2.6), gain: 0.5, decay: 0.03 },
    { hz: hz * rng.range(3.5, 4), gain: 0.35, decay: 0.018 },
    { hz: hz * rng.range(5.2, 6), gain: 0.2, decay: 0.01 },
]

function lid(rng: Rng): Wave {
    const out = seconds(0.75)
    const modes = clay(rng, 640)
    // It grinds round, then drops into its seat and rocks.
    burst(out, rng, { dur: 0.24, hz: 1500, toHz: 2100, q: 3, gain: 0.5 })
    crumble(out, rng, { at: 0, dur: 0.24, count: 30, low: 1200, high: 3600, gain: 0.5, ring: 0.004 })
    for (const [at, gain] of [
        [0.28, 1],
        [0.36, 0.45],
        [0.415, 0.25],
        [0.455, 0.12],
    ]) {
        strike(out, at, modes, gain)
    }
    tone(out, { at: 0.28, dur: 0.25, hz: [210, 176], decay: 0.06, gain: 0.5 })
    return out
}

function jarBurst(rng: Rng): Wave {
    const out = seconds(2)
    tone(out, { dur: 0.4, hz: [320, 130, 80], decay: 0.09, gain: 1.4, second: 0.4 })
    burst(out, rng, { dur: 0.35, hz: 1500, toHz: 700, q: 0.5, attack: 0.001, decay: 0.05, gain: 1.8 })
    saturate(out, 1.4)
    for (let i = 0; i < 34; i++) {
        const early = i < 12
        const at = early ? rng.next() * 0.05 : 0.08 + 0.9 * rng.next() ** 1.7
        strike(out, at, clay(rng, rng.range(700, 2900)), (early ? 0.35 : 0.22) * rng.range(0.3, 1))
    }
    // Whatever was in it, getting out.
    burst(out, rng, { at: 0.04, dur: 0.8, hz: 700, toHz: 4200, q: 1, attack: 0.1, decay: 0.25, gain: 0.35 })
    mix(out, twinkle(rng), 0.25, 0.16)
    return out
}

/** A knuckle on a gourd: all of it is low, and it takes a moment to begin. */
function tap(rng: Rng): Wave {
    const out = seconds(0.12)
    const hz = rng.range(500, 560)
    strike(
        out,
        0,
        [
            { hz, gain: 0.8, decay: 0.02 },
            { hz: hz * 2.02, gain: 0.14, decay: 0.01 },
        ],
        1,
        0.006,
    )
    burst(out, rng, { dur: 0.03, hz: 900, q: 0.8, attack: 0.006, decay: 0.008, gain: 0.12 })
    return soft(out, 2400, 0.004)
}

/** A finger on something with a middle. The note bends down and comes back. */
function boop(rng: Rng): Wave {
    const out = seconds(0.24)
    const hz = rng.range(370, 430)
    tone(out, { dur: 0.2, hz: [hz * 1.12, hz * 0.8, hz * 1.24], attack: 0.012, decay: 0.07, gain: 1, second: 0.12 })
    burst(out, rng, { dur: 0.05, hz: 620, q: 0.8, attack: 0.01, decay: 0.012, gain: 0.2 })
    return soft(out, 1800, 0.004)
}

/** Takes the edge off: the highs go, and the first moment comes in and does not start. In place. */
function soft(out: Wave, highestHz: number, attackS: number): Wave {
    filter(filter(out, 'low', highestHz), 'low', highestHz)
    const attack = attackS * RATE
    for (let i = 0; i < attack; i++) {
        out[i] *= (i / attack) ** 2
    }
    return out
}

type Note = readonly [at: number, pitch: number, gain: number]

/** A few notes on one of the band's instruments, mixed into `out`. */
function tune(out: Wave, id: InstrumentId, notes: readonly Note[], holdS = 9): void {
    const hold = Math.floor(holdS * RATE)
    for (const [at, pitch, gain] of notes) {
        const wave = renderNote(id, pitch, holdS + 0.1)
        for (let i = hold; i < wave.length; i++) {
            wave[i] *= Math.max(0, 1 - (i - hold) / (0.09 * RATE))
        }
        mix(out, wave, at, gain)
    }
}

function open(rng: Rng): Wave {
    const out = seconds(0.55)
    burst(out, rng, { dur: 0.2, hz: 1500, toHz: 4200, q: 0.9, gain: 0.16 })
    tune(out, 'mallet', [
        [0.02, 74, 0.6],
        [0.1, 81, 0.6],
    ])
    return soft(out, 2600, 0.012)
}

function close(rng: Rng): Wave {
    const out = seconds(0.5)
    burst(out, rng, { dur: 0.18, hz: 3800, toHz: 1300, q: 0.9, gain: 0.16 })
    tune(out, 'mallet', [
        [0.02, 81, 0.5],
        [0.1, 74, 0.6],
    ])
    return soft(out, 2600, 0.012)
}

function confirm(): Wave {
    const out = seconds(1)
    tune(out, 'mallet', [
        [0, 69, 0.75],
        [0.09, 74, 0.75],
        [0.18, 81, 0.8],
    ])
    tune(out, 'pluck', [[0.18, 69, 0.6]])
    return soft(out, 2400, 0.01)
}

/** Two knocks on a dull board. */
function cannot(rng: Rng): Wave {
    const out = seconds(0.42)
    for (const [at, hz] of [
        [0, 330],
        [0.11, 262],
    ]) {
        strike(out, at, [
            { hz, gain: 1, decay: 0.03 },
            { hz: hz * 1.62, gain: 0.6, decay: 0.022 },
            { hz: hz * 2.9, gain: 0.3, decay: 0.012 },
        ])
        burst(out, rng, { at, dur: 0.03, hz: 700, q: 0.8, decay: 0.006, gain: 0.5 })
    }
    return out
}

function reward(): Wave {
    const out = seconds(2.2)
    for (const [i, note] of [74, 78, 81, 86, 90].entries()) {
        tune(out, 'mallet', [[i * 0.085, note, 0.75 + i * 0.06]])
        tune(out, 'pluck', [[i * 0.085, note - 12, 0.8]], 1.4)
    }
    tune(out, 'whistle', [[0.36, 90, 0.22]], 0.7)
    return soft(out, 3000, 0.01)
}

/** Up through the chord, a held top, and the end of the ranch's own tune. Beat, pitch, length. */
const FANFARE: readonly (readonly [beat: number, pitch: number, length: number])[] = [
    [0, 69, 1],
    [1, 74, 1],
    [2, 78, 1],
    [3, 81, 3],
    [6, 79, 1],
    [7, 78, 1],
    [8, 76, 1],
    [9, 81, 1],
    [10, 86, 6],
]
const FANFARE_CHORDS: readonly (readonly [beat: number, notes: readonly number[]])[] = [
    [0, [50, 57, 62, 66]],
    [3, [50, 57, 62, 66]],
    [6, [43, 55, 59, 62]],
    [8, [45, 57, 61, 64]],
    [10, [50, 57, 62, 66]],
]

function fanfare(): Wave {
    const out = seconds(4)
    const beatS = 0.2
    for (const [beat, pitch, length] of FANFARE) {
        const at = beat * beatS
        const hold = length * beatS * 0.92
        tune(out, 'whistle', [[at, pitch, 0.75]], hold)
        tune(out, 'reed', [[at, pitch - 12, 0.7]], hold)
        tune(out, 'pluck', [[at, pitch, 1]], hold + 0.2)
    }
    for (const [beat, notes] of FANFARE_CHORDS) {
        for (const [i, note] of notes.entries()) {
            tune(out, i ? 'pluck' : 'bass', [[beat * beatS + i * 0.012, note, 0.8]], beat < 10 ? 0.6 : 1.6)
        }
    }
    const dum = renderDrum('dum')
    const tak = renderDrum('tak')
    for (const beat of [0, 3, 6, 8, 10]) {
        mix(out, dum, beat * beatS, 0.9)
    }
    for (const beat of [1, 2, 4, 5, 7, 9, 9.5]) {
        mix(out, tak, beat * beatS, 0.6)
    }
    return out
}

/** Three steps down on the reed, and the string has the last word. Sorry, but not for long. */
function sad(): Wave {
    const out = seconds(2.9)
    tune(out, 'reed', [[0, 69, 0.8]], 0.34)
    tune(out, 'reed', [[0.38, 66, 0.8]], 0.34)
    tune(
        out,
        'reed',
        [
            [0.76, 64, 0.85],
            [0.76, 55, 0.5],
        ],
        0.95,
    )
    tune(out, 'pluck', [
        [0.76, 43, 0.7],
        [1.5, 62, 0.7],
        [1.53, 57, 0.6],
        [1.56, 50, 0.8],
    ])
    return out
}

function twinkle(rng: Rng): Wave {
    const out = seconds(1.5)
    const scale = [78, 81, 83, 86, 88, 90, 93, 95]
    let at = 0
    let i = rng.int(1, 3)
    while (at < 0.6) {
        const hz = midiHz(scale[Math.min(7, i)])
        const modes = [
            { hz, gain: 0.7, decay: 0.22 },
            { hz: hz * 1.003, gain: 0.4, decay: 0.26 },
            { hz: hz * 2.76, gain: 0.07, decay: 0.05 },
        ]
        strike(out, at, modes, 0.5 + rng.next() * 0.5, 0.012)
        i = Math.max(0, i + rng.pick([1, 1, 2, -1]))
        at += rng.range(0.07, 0.14)
    }
    return soft(out, 3600, 0.004)
}

/** Something in the jar that wants to be out. Two layers, so that growing changes what it is as well as how loud. */
export function renderRumble(layer: 'low' | 'rattle'): Wave {
    const rng = new Rng(`rumble-${layer}`)
    const overlap = 0.4
    const out = seconds(3.2 + overlap)
    if (layer === 'low') {
        burst(out, rng, { dur: 3.6, hz: 130, q: 1.2, attack: 0.01, decay: 60, gain: 1.4 })
        burst(out, rng, { dur: 3.6, hz: 290, q: 2, attack: 0.01, decay: 60, gain: 0.7 })
        for (let i = 0; i < out.length; i++) {
            const t = (2 * Math.PI * i) / RATE
            out[i] *= 0.6 + 0.4 * Math.sin(11.3 * t) * Math.sin(1.7 * t)
        }
    } else {
        const jar = clay(rng, 510)
        for (let t = 0; t < 3.5; t += rng.range(0.028, 0.11)) {
            strike(out, t, jar, rng.next() ** 1.5)
        }
        // It bumps the side as well.
        for (let i = 0; i < 5; i++) {
            tone(out, { at: rng.range(0.1, 3.2), dur: 0.14, hz: [230, 150], decay: 0.04, gain: 1.2 })
        }
    }
    const looped = loop(filter(out, 'high', 60), overlap)
    const gain = 0.35 / peakOf(looped)
    return looped.map((x) => x * gain)
}
