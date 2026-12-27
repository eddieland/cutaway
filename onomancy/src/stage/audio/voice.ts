import { Rng, clamp, clamp01, hashText, lerp } from '../core/rng.ts'
import type { Feeling, VoiceKind } from '../creature/types.ts'
import type { ThroatId, Voice } from '../looks/looks.ts'
import { RATE, burst, filter, finish, saturate, seconds } from './dsp.ts'
import type { Wave } from './dsp.ts'
import { sing } from './throat.ts'
import type { Gesture, Throat } from './throat.ts'

export const VOICE_KINDS: readonly VoiceKind[] = [
    'hello',
    'happy',
    'grumble',
    'yelp',
    'roar',
    'sigh',
    'ask',
    'snore',
    'munch',
    'purr',
]

export interface VoiceOptions {
    /** 0 hatchling, 0.6 prime, 1 very old. */
    age?: number
    /** 0 under its breath, 1 with everything it has. */
    strength?: number
    feeling?: Partial<Feeling>
}

/** How loud each kind is when it means it, on the scale of `loudness` in dsp.ts. */
const LEVEL_DB: Record<VoiceKind, number> = {
    hello: -17,
    happy: -17,
    grumble: -21,
    yelp: -16,
    roar: -13,
    sigh: -25,
    ask: -19,
    snore: -26,
    munch: -24,
    purr: -25,
}

/**
 * Habits of speech, drawn from the voice's own numbers, so that one animal always sounds the same and two of the same
 * pitch still do not sound alike.
 */
interface Manner {
    throat: Throat
    noteHz: number
    /** How it starts a sound: from a hum, a rolled r, a breath, or straight in. */
    onset: 'hum' | 'roll' | 'puff' | 'plain'
    /** The vowels it favors, in the order it uses them. */
    vowels: number[]
    /** Semitones it bends the end of things: some always ask, some always tell. */
    lilt: number
    /** Length of everything. */
    slow: number
    child: number
    joy: number
    strength: number
}

/** Which throat it has matters more to the ear than anything else about a voice. */
const MAKES: Record<ThroatId, { weight: (v: Voice) => number; throat: (own: Rng) => Partial<Throat> }> = {
    // A cat, a dog.
    clear: { weight: (v) => 0.6 + v.bright, throat: (own) => ({ open: own.range(0.5, 0.62) }) },
    // An owl, a dove: nearly all one note, with air round it.
    flute: {
        weight: (v) => 1.3 - v.rasp - v.bright * 0.5,
        throat: (own) => ({
            open: own.range(0.74, 0.82),
            breath: own.range(0.22, 0.4),
            whistle: own.range(0, 0.05),
            edgeHz: own.range(1100, 1700),
            bite: 0.8,
            nose: 0,
        }),
    },
    // A goose, a duck: all edge, and through the nose.
    reed: {
        weight: (v) => v.bright * 0.7 + v.rasp * 0.7,
        throat: (own) => ({ open: own.range(0.3, 0.36), nose: own.range(0.9, 1.6), breath: 0.05, edgeHz: 9000 }),
    },
    // A large contented cat, or a pigeon.
    purr: {
        weight: (v) => 0.7 - v.clip * 0.4,
        throat: (own) => ({ purrHz: own.range(21, 29), purr: own.range(0.5, 0.75) }),
    },
    // A goat, a lamb.
    bleat: {
        weight: (v) => v.wobble * 1.8,
        throat: (own) => ({ purrHz: own.range(8.5, 13), purr: own.range(0.55, 0.8), open: own.range(0.4, 0.5) }),
    },
    // A frog, a pig, a rusty gate.
    croak: {
        weight: (v) => v.rasp * 1.6,
        throat: (own) => ({ rough: own.range(0.45, 0.7), jitter: 0.03, open: own.range(0.36, 0.46) }),
    },
    // A kettle that is nearly ready: steam, and a whistle over it. Only a plan that boils has it.
    kettle: {
        weight: () => 0,
        throat: (own) => ({
            open: own.range(0.62, 0.72),
            breath: own.range(0.3, 0.42),
            whistle: own.range(0.3, 0.5),
            edgeHz: own.range(3200, 4600),
            nose: own.range(0.2, 0.5),
        }),
    },
}
const MAKE_IDS: readonly ThroatId[] = ['clear', 'flute', 'reed', 'purr', 'bleat', 'croak']

function mannerOf(voice: Voice, options: VoiceOptions): Manner {
    const age = clamp01(options.age ?? 0.6)
    const { joy = 0, fear = 0, anger = 0, sad = 0, tired = 0 } = options.feeling ?? {}
    const own = new Rng(voiceSeed(voice))
    const some = own.weighted(MAKE_IDS, (id) => Math.max(0.05, MAKES[id].weight(voice)))
    const make = voice.throat ?? some
    // Growing up: every hatchling squeaks, however deep it will be, and still a little higher or lower than its friends.
    const squeakHz = 640 * (voice.pitchHz / 200) ** 0.45
    const child = clamp01(1 - age / 0.5) ** 1.4
    const creak = clamp01((age - 0.72) / 0.28)
    const pitchHz = Math.exp(lerp(Math.log(voice.pitchHz), Math.log(squeakHz), child)) * (1 - creak * 0.1)
    // The size of the mouth goes with the pitch, more or less. The exceptions are the ones people remember.
    const grownTract = clamp(0.78 + (voice.pitchHz - 95) / 620, 0.72, 1.3) * own.range(0.76, 1.3)
    const throat: Throat = {
        tract: grownTract * lerp(1, 1.35, child),
        open: own.range(0.45, 0.65),
        edgeHz: lerp(2200, 9000, voice.bright),
        bite: lerp(2.5, 8, voice.bright) * own.range(0.8, 1.2),
        noseHz: own.range(850, 2100) * grownTract,
        nose: own.chance(0.3) ? own.range(0.35, 0.9) : 0.08,
        whistle: 0,
        vibratoHz: own.range(4.2, 8.5),
        vibrato: voice.wobble * 1.05,
        jitter: 0.006 + voice.rasp * 0.018,
        breath: own.range(0.04, 0.2),
        rough: voice.rasp * 0.5,
        tremorHz: 5.5 + fear * 4,
        tremor: clamp01(creak * 0.75 + fear * 0.6),
        purrHz: 0,
        purr: 0,
        ...MAKES[make].throat(own),
    }
    throat.edgeHz *= 1 + anger * 0.5
    throat.jitter += creak * 0.03 + fear * 0.01
    throat.breath = clamp01(throat.breath + tired * 0.2 + creak * 0.16)
    throat.rough = clamp01(throat.rough * (1 - child * 0.6) + creak * 0.42 + anger * 0.22)
    return {
        onset: make === 'purr' ? 'roll' : own.pick(['hum', 'hum', 'roll', 'puff', 'plain'] as const),
        vowels: [0, 1, 2, 3, 4].map(() => clamp01(0.18 + voice.bright * 0.42 + own.bell() * 0.42)),
        lilt: own.bell() * 3.5,
        slow: lerp(1.3, 0.72, voice.clip) * (1 + tired * 0.35 + sad * 0.2 + creak * 0.2 - joy * 0.1),
        child,
        joy,
        strength: clamp01(options.strength ?? 0.7),
        noteHz: pitchHz * 2 ** ((fear * 3 + joy * 1.5 - sad * 1.5 - tired * 1.5 - anger) / 12),
        throat,
    }
}

function voiceSeed(voice: Voice): number {
    return hashText([voice.pitchHz, voice.rasp, voice.wobble, voice.bright, voice.clip, ...voice.motif].join('/'))
}

/** The voice as a finished sound. `take` gives another go at the same thing: no animal says it twice the same. */
export function renderVoice(voice: Voice, kind: VoiceKind, options: VoiceOptions = {}, take = 0): Wave {
    const m = mannerOf(voice, options)
    const rng = new Rng(hashText(`${kind}/${take}/${voiceSeed(voice)}`))
    const strength = clamp01(m.strength + (rng.next() - 0.5) * 0.1)
    const data = SAY[kind](m, rng, voice)
    if (m.child > 0) {
        // A squeak goes through the head. The top of it stays in the throat.
        filter(data, 'low', lerp(9000, 2600, m.child))
    }
    return finish(data, LEVEL_DB[kind] + lerp(-9, 2, strength))
}

const SAY: Record<VoiceKind, (m: Manner, rng: Rng, voice: Voice) => Wave> = {
    hello,
    happy,
    grumble,
    yelp,
    roar,
    sigh,
    ask,
    snore,
    munch,
    purr,
}

/** Puts the animal's own way of starting in front of a gesture. Returns the time it added. */
function begin(
    onset: Manner['onset'],
    into: Gesture[],
    at: number,
    pitch: number,
    vowel: number,
    loud = 0.6,
    rollS = 0.13,
): number {
    if (onset === 'plain') {
        return 0
    }
    const puff = onset === 'puff'
    const dur = onset === 'roll' ? rollS : puff ? 0.05 : 0.08
    into.push({
        at,
        dur,
        pitch: [pitch - 3, pitch],
        mouth: puff ? [0.7, 0.8] : [0.04, 0.12],
        vowel: [vowel],
        loud: [puff ? 0.5 : 0.25, loud],
        breath: puff ? 0.6 : 0,
        voiced: puff ? 0.15 : 1,
        flutterHz: onset === 'roll' ? 27 : 0,
        flutter: onset === 'roll' ? 0.85 : 0,
    })
    return dur
}

/** Its motif, sung. The note is moved to the nearest key on the piano so that it can sit in the music. */
function hello(m: Manner, rng: Rng, voice: Voice): Wave {
    const tuned = 440 * 2 ** (Math.round(12 * Math.log2(m.noteHz / 440)) / 12)
    const gestures: Gesture[] = []
    const smooth = voice.clip < 0.5
    let at = begin(m.onset, gestures, 0, voice.motif[0], m.vowels[0])
    voice.motif.forEach((note, i) => {
        const last = i === voice.motif.length - 1
        const dur = m.slow * (last ? 0.42 : i % 2 ? 0.17 : 0.23) * rng.range(0.94, 1.06)
        const before = i ? voice.motif[i - 1] : note - 2
        const vowel = m.vowels[i % 5]
        const from = smooth ? lerp(before, note, 0.45) : note - 1.4
        const steady = [from, note, note, note, note, note]
        gestures.push({
            at,
            dur,
            pitch: last ? [...steady, note, note + m.lilt * 0.5] : steady,
            mouth: smooth ? [0.2, 0.75, 0.85, 0.6, 0.22] : [0.35, 0.9, 0.8, 0.3],
            vowel: [vowel * 0.6, vowel, vowel, vowel * 0.8],
            loud: last ? [0.55, 1, 0.9, 0.7, 0.4, 0] : smooth ? [0.55, 0.95, 0.9, 0.5] : [0.5, 1, 0.75, 0],
        })
        at += dur + (smooth || last ? 0 : 0.045 * m.slow)
    })
    // Singing steadies a throat.
    const throat = { ...m.throat, rough: m.throat.rough * 0.55, vibrato: m.throat.vibrato * 0.5 }
    return sing(throat, tuned, gestures, rng)
}

/** Chirrups: short, quick, each one bouncing upward, like a cat that has seen the bowl. */
function happy(m: Manner, rng: Rng): Wave {
    const gestures: Gesture[] = []
    const count = 4 + Math.round(m.joy + rng.next())
    let at = 0
    for (let i = 0; i < count; i++) {
        const base = 7 + (i % 2) * 2.5 + i * 0.5 + rng.bell() - m.child * 5
        at += begin(m.onset === 'puff' ? 'puff' : 'roll', gestures, at, base - 1, 0.6, 0.7, 0.07)
        const dur = 0.085 * m.slow * rng.range(0.85, 1.15)
        gestures.push({
            at,
            dur,
            pitch: [base, base + 2.5, base + 6],
            mouth: [0.3, 0.9, 0.7],
            vowel: [0.45, 0.6 + m.vowels[i % 5] * 0.3, 0.8],
            loud: [0.6, 1, 0.8, 0],
        })
        at += dur + 0.035 * m.slow
    }
    return sing({ ...m.throat, rough: m.throat.rough * 0.4 }, m.noteHz, gestures, rng)
}

/** Lips shut, talking to itself about you. */
function grumble(m: Manner, rng: Rng): Wave {
    const lumps = rng.int(4, 6)
    const dur = 1.25 * m.slow
    const pitch: number[] = []
    const mouth: number[] = []
    const loud: number[] = [0]
    for (let i = 0; i < lumps; i++) {
        const drop = -5 - (i / lumps) * 2.5
        pitch.push(drop + rng.range(0.5, 2.5), drop - 1)
        mouth.push(rng.range(0.16, 0.42), 0.03)
        loud.push(rng.range(0.7, 1), 0.3)
    }
    loud.push(0)
    const mutter: Gesture = {
        at: 0,
        dur,
        pitch,
        mouth,
        vowel: [0.1, 0.35, 0.15, 0.4, 0.1],
        loud,
        rough: 0.28,
        flutterHz: rng.range(17, 21),
        flutter: 0.35,
    }
    const huff: Gesture = {
        at: dur + 0.03,
        dur: 0.2,
        pitch: [-6, -9],
        mouth: [0.3, 0.1],
        vowel: [0.3],
        loud: [0.2, 0.7, 0],
        breath: 0.8,
        voiced: 0.2,
    }
    return sing(m.throat, m.noteHz, [mutter, huff], rng)
}

/** Trodden on. Up like a cork, and down again. */
function yelp(m: Manner, rng: Rng): Wave {
    const top = 13 + rng.bell() * 2 - m.child * 3
    const first: Gesture = {
        at: 0,
        dur: 0.2 * lerp(0.85, 1.1, clamp01(m.slow - 0.4)),
        pitch: [top - 8, top, top - 1, top - 7, top - 13],
        mouth: [0.5, 1, 0.9, 0.5],
        vowel: [0.6, 0.78, 0.6],
        loud: [0.9, 1, 0.8, 0],
    }
    const after: Gesture = {
        at: first.dur + 0.05,
        dur: 0.11,
        pitch: [top - 9, top - 14],
        mouth: [0.5, 0.2],
        vowel: [0.6],
        loud: [0, 0.4, 0],
        breath: 0.3,
    }
    return sing({ ...m.throat, vibrato: 0, purr: m.throat.purr * 0.4 }, m.noteHz, [first, after], rng)
}

/** All the lungs it has. In a small one it cracks in the middle, and it hopes nobody noticed. */
function roar(m: Manner, rng: Rng): Wave {
    const small = clamp01((m.noteHz - 230) / 400)
    const low = -6 + small * 3
    const dur = lerp(1.5, 1, small) * lerp(0.9, 1.2, clamp01(m.slow - 0.5))
    const crack = small > 0.15 ? 9 + small * 3 : 0
    const main: Gesture = {
        at: 0.14,
        dur,
        pitch: [low, low + 3, low + 5, low + 5, low + 5 + crack, low + 4, low + 3, low + 1, low - 2, low - 5],
        mouth: [0.08, 0.55, 1, 1, 1, 0.95, 0.85, 0.5, 0.2],
        vowel: [0.15, 0.4, 0.55, 0.5, 0.45, 0.3, 0.1],
        loud: [0.35, 0.85, 1, 1, 0.95, 0.9, 0.7, 0.35, 0],
        rough: lerp(0.7, 0.4, small),
        breath: 0.24,
        flutterHz: rng.range(24, 31),
        flutter: lerp(0.45, 0.2, small),
    }
    const windup: Gesture = {
        at: 0,
        dur: 0.14,
        pitch: [low - 2, low],
        mouth: [0.05],
        vowel: [0.1],
        loud: [0, 0.5],
        rough: 0.5,
    }
    const throat = { ...m.throat, edgeHz: m.throat.edgeHz * 1.4 + 2000, vibrato: 0, tract: m.throat.tract * 0.92 }
    const data = sing(throat, m.noteHz, [windup, main], rng, 0.1)
    // Loud enough to overload the air.
    finish(data, -9, 1)
    return saturate(data, lerp(2.6, 1.6, small))
}

/** A small breath in, a long one out, with a little voice in it going downhill. */
function sigh(m: Manner, rng: Rng): Wave {
    const inhale: Gesture = {
        at: 0,
        dur: 0.28,
        pitch: [0],
        mouth: [0.3, 0.5],
        vowel: [0.6, 0.7],
        loud: [0, 0.35, 0.1],
        breath: 1,
        voiced: 0,
    }
    const exhale: Gesture = {
        at: 0.36,
        dur: 1.05 * lerp(0.85, 1.2, clamp01(m.slow - 0.5)),
        pitch: [2 + rng.bell(), 1, -2, -5, -8],
        mouth: [0.55, 0.7, 0.5, 0.25, 0.1],
        vowel: [0.5, 0.45, 0.3, 0.15],
        loud: [0.15, 1, 0.7, 0.4, 0.2, 0],
        breath: 0.95,
        voiced: 0.4,
    }
    return sing({ ...m.throat, rough: m.throat.rough * 0.3 }, m.noteHz, [inhale, exhale], rng)
}

/** "Mm-rrup?" */
function ask(m: Manner, rng: Rng): Wave {
    const hum: Gesture = {
        at: 0,
        dur: 0.15 * m.slow,
        pitch: [0, -1, -0.5],
        mouth: [0.05, 0.12, 0.06],
        vowel: [0.3],
        loud: [0.2, 0.7, 0.45],
        flutterHz: 26,
        flutter: m.onset === 'roll' ? 0.7 : 0.2,
    }
    const up: Gesture = {
        at: hum.dur,
        dur: 0.36 * m.slow,
        pitch: [-0.5, 0.5, 3, 7, 10.5 + rng.bell()],
        mouth: [0.08, 0.5, 0.75, 0.6, 0.35],
        vowel: [0.3, m.vowels[1], m.vowels[2], 0.75],
        loud: [0.5, 0.95, 1, 0.75, 0],
    }
    return sing({ ...m.throat, rough: m.throat.rough * 0.5, vibrato: m.throat.vibrato * 0.3 }, m.noteHz, [hum, up], rng)
}

/** In through a flapping palate, a rest, and out through the lips. */
function snore(m: Manner, rng: Rng): Wave {
    const inS = lerp(1.15, 0.7, m.child)
    const inhale: Gesture = {
        at: 0,
        dur: inS,
        pitch: [-10, -9, -8, -7],
        mouth: [0.22, 0.3, 0.42, 0.3],
        vowel: [0.35, 0.42, 0.55],
        loud: [0, 0.55, 0.85, 1, 0],
        breath: 0.95,
        voiced: 0.3,
        rough: 0.45,
        flutterHz: clamp(m.noteHz * 0.16, 21, 52) * rng.range(0.94, 1.06),
        flutter: 0.96,
    }
    const exhale: Gesture = {
        at: inS + 0.32,
        dur: inS * 1.05,
        pitch: [7, 5, 1],
        mouth: [0.12, 0.24, 0.16, 0.1],
        vowel: [0.1, 0.05],
        loud: [0, 0.4, 0.3, 0.12, 0],
        breath: 1,
        voiced: 0.12 + m.child * 0.4,
    }
    return sing(m.throat, m.noteHz, [inhale, exhale], rng, 0.1)
}

/** Length of one purr, in seconds. The next one follows without a gap. */
export const PURR_S = 1.72

/** A hand is in the right place. In and out, lips shut, with a motor in it. */
function purr(m: Manner, rng: Rng): Wave {
    const low = -12 - m.child * 3
    const motorHz = clamp(m.noteHz * 0.12, 20, 34) * rng.range(0.96, 1.04)
    const motor = { mouth: [0.05, 0.1, 0.05], vowel: [0.12], flutterHz: motorHz, flutter: 0.85 }
    const breaths: Gesture[] = [
        {
            ...motor,
            at: 0,
            dur: 0.76,
            pitch: [low + 1, low + 2, low + 2.5],
            loud: [0, 0.55, 0.75, 0.6, 0.12],
            breath: 0.4,
        },
        {
            ...motor,
            at: 0.8,
            dur: 0.9,
            pitch: [low + 1, low, low - 1.5],
            loud: [0.12, 0.9, 1, 0.7, 0],
            breath: 0.22,
        },
    ]
    const throat = { ...m.throat, vibrato: 0, tremor: 0, purr: 0, rough: m.throat.rough * 0.4, nose: 0.2 }
    return filter(sing(throat, m.noteHz, breaths, rng, 0.02), 'low', 1500)
}

/** Chomps, with remarks. The food's own crunch is an effect played with it. */
function munch(m: Manner, rng: Rng): Wave {
    const gestures: Gesture[] = []
    const count = rng.int(4, 5)
    const every = 0.27 * lerp(0.85, 1.15, clamp01(m.slow - 0.4))
    for (let i = 0; i < count; i++) {
        const base = rng.range(-3, 1) + (i === count - 1 ? 2 : 0)
        gestures.push({
            at: 0.05 + i * every,
            dur: every * 0.62,
            pitch: [base, base + 2.5, base - 1],
            mouth: [0.5, 0.08, 0.28, 0.04],
            vowel: [0.5, 0.3, 0.45],
            loud: [0.15, 0.75, 0.6, 0],
            breath: 0.2,
        })
    }
    const voiced = finish(sing(m.throat, m.noteHz, gestures, rng, 0.12), -20)
    const wet = seconds(voiced.length / RATE)
    const jaw = m.throat.tract
    for (const g of gestures) {
        burst(wet, rng, { at: g.at - 0.03, dur: 0.05, hz: 1500 * jaw, toHz: 500 * jaw, q: 1.5, decay: 0.014, gain: 1 })
        burst(wet, rng, { at: g.at + every * 0.5, dur: 0.09, hz: 700 * jaw, toHz: 1900 * jaw, q: 4, gain: 0.7 })
    }
    finish(wet, -20)
    for (let i = 0; i < voiced.length; i++) {
        voiced[i] += wet[i]
    }
    return voiced
}

const LETTER_VOWELS: Record<string, [vowel: number, mouth: number]> = {
    a: [0.5, 0.9],
    e: [0.82, 0.5],
    i: [1, 0.35],
    o: [0.22, 0.6],
    u: [0.04, 0.3],
    y: [0.95, 0.35],
}

const vowelOf = (letter: string): readonly [vowel: number, mouth: number] => LETTER_VOWELS[letter] ?? [0.5, 0.5]

/** Something like speech, murmured in its own voice: the shape of the words without the words. */
export function renderBabble(voice: Voice, text: string, options: VoiceOptions = {}): Wave {
    const m = mannerOf(voice, options)
    const rng = new Rng(hashText(`${text}/${voiceSeed(voice)}`))
    return finish(babble(m, text, rng), -21 + lerp(-8, 2, m.strength))
}

function babble(m: Manner, text: string, rng: Rng): Wave {
    const gestures: Gesture[] = []
    const beats = text
        .toLowerCase()
        .normalize('NFD')
        .match(/[^aeiouy\s.,!?]*[aeiouy]+|[.,!?]|\s+/gu)
    const asks = text.trimEnd().endsWith('?')
    const syllables = Math.min(14, beats?.filter((b) => /[aeiouy]/u.test(b)).length ?? 0)
    let at = 0
    let said = 0
    for (const beat of beats ?? []) {
        if (said >= syllables) {
            break
        }
        if (/^\s/u.test(beat)) {
            at += 0.025
            continue
        }
        if (/^[.,!?]/u.test(beat)) {
            at += 0.14 * m.slow
            continue
        }
        const letter = beat.search(/[aeiouy]/u)
        const lead = beat.slice(0, letter)
        const [vowel, mouth] = vowelOf(beat.charAt(letter))
        const [nextVowel, nextMouth] = vowelOf(beat.slice(-1))
        const last = said === syllables - 1
        const through = said / Math.max(1, syllables - 1)
        const pitch = 2.5 - through * 4 + rng.bell() * 2.5 + (asks && last ? 5 : 0)
        const hum = /[mnlrwv]/u.test(lead)
        if (/[sfxzcjh]/u.test(lead)) {
            const dur = 0.06 * m.slow
            gestures.push({
                at,
                dur,
                pitch: [pitch],
                mouth: [0.4],
                vowel: [vowel],
                loud: [0, 0.35, 0.2],
                voiced: 0,
                breath: 0.4,
                hiss: lead.includes('h') ? 0.25 : 0.8,
                hissHz: /[sxz]/u.test(lead) ? 5200 : 3200,
            })
            at += dur
        } else if (lead && !hum) {
            at += 0.035 * m.slow
        }
        const dur = (last ? 0.24 : 0.12 + rng.next() * 0.05) * m.slow
        gestures.push({
            at,
            dur,
            pitch: [pitch, pitch + 0.8, pitch - 0.5 + (asks && last ? 4 : 0)],
            mouth: [hum ? 0.05 : 0.3, mouth * 0.7, nextMouth * 0.55, 0.14],
            vowel: [hum ? 0.2 : vowel, vowel, nextVowel],
            loud: [hum ? 0.5 : 0.8, 1, 0.8, last ? 0 : 0.35],
            flutterHz: 25,
            flutter: lead.includes('r') ? 0.5 : 0,
        })
        at += dur
        said++
    }
    if (gestures.length === 0) {
        return seconds(0.05)
    }
    return sing({ ...m.throat, rough: m.throat.rough * 0.6 }, m.noteHz, gestures, rng)
}
