import { Rng, clamp01 } from '../core/rng.ts'
import { burst, finish, level, loop, mixAt, seconds, strike, tone } from './dsp.ts'
import type { Stereo, Wave } from './dsp.ts'
import { sing } from './throat.ts'
import type { Gesture, Throat } from './throat.ts'

/** Work that can be put down between one person and the next. */
export type Slowly = Generator<undefined, Stereo>

/** About thirty people on straw bales. Six throats are sung once; the rest are those again, a little retuned. */

export type CrowdId = 'cheer' | 'gasp' | 'clap' | 'laugh'
export const CROWDS: readonly CrowdId[] = ['cheer', 'gasp', 'clap', 'laugh']

const PEOPLE = 6

function person(rng: Rng, i: number): { throat: Throat; noteHz: number } {
    // Men, women and a child.
    const kind = i < 2 ? 0 : i < 5 ? 1 : 2
    return {
        noteHz: [118, 208, 300][kind] * rng.range(0.88, 1.14),
        throat: {
            tract: [0.95, 1.12, 1.32][kind] * rng.range(0.95, 1.05),
            open: rng.range(0.48, 0.66),
            edgeHz: rng.range(3000, 6000),
            bite: rng.range(2.5, 5),
            noseHz: rng.range(900, 1500),
            nose: 0.1,
            whistle: 0,
            vibratoHz: 5,
            vibrato: 0.12,
            jitter: 0.012,
            breath: rng.range(0.08, 0.2),
            rough: rng.range(0, 0.22),
            tremorHz: 5,
            tremor: 0,
            purrHz: 0,
            purr: 0,
        },
    }
}

/** Sings a part with each of the six, then seats thirty of them across the ground. */
function* chorus(
    rng: Rng,
    dur: number,
    part: (rng: Rng, i: number) => Gesture[],
    seats: number,
    spreadS: number,
): Slowly {
    const sung: Wave[] = []
    for (let i = 0; i < PEOPLE; i++) {
        const who = person(rng, i)
        sung.push(finish(sing(who.throat, who.noteHz, part(rng, i), rng), -20))
        yield
    }
    const out = { left: seconds(dur), right: seconds(dur) }
    for (let i = 0; i < seats; i++) {
        const near = rng.range(0.35, 1)
        const late = rng.next() ** 1.6 * spreadS
        mixAt(out, sung[i % PEOPLE], late, near, rng.range(-0.9, 0.9), rng.range(0.93, 1.08))
    }
    return out
}

export function renderCrowd(id: CrowdId, take: number): Slowly {
    const rng = new Rng(`${id}${take}`)
    switch (id) {
        case 'cheer': {
            return cheer(rng)
        }
        case 'gasp': {
            return gasp(rng)
        }
        case 'laugh': {
            return laugh(rng)
        }
        case 'clap': {
            return clap(rng)
        }
    }
}

function* clap(rng: Rng): Slowly {
    const out = { left: seconds(3.4), right: seconds(3.4) }
    yield
    claps(out, rng, 0, 3, 20, 1)
    return level(out, -20)
}

function* cheer(rng: Rng): Slowly {
    const out = yield* chorus(
        rng,
        3.2,
        (r, i) => {
            const words = i % 3
            const rise = r.range(5, 9)
            const dur = r.range(0.85, 1.5)
            return [
                {
                    at: 0,
                    dur,
                    pitch:
                        words === 2 ? [rise + 3, rise + 1, rise - 2] : [rise - 4, rise, rise + 1, rise - 1, rise - 6],
                    mouth: words === 1 ? [0.2, 0.7, 1, 0.9, 0.6] : [0.5, 1, 0.95, 0.8],
                    // "Yeah", "whoa", "hey".
                    vowel: words === 0 ? [0.95, 0.65, 0.5, 0.5] : words === 1 ? [0.05, 0.25, 0.4] : [0.7, 0.8, 0.95],
                    loud: [0.4, 1, 0.95, 0.7, 0.3, 0],
                    breath: 0.15,
                    rough: 0.2,
                },
            ]
        },
        26,
        0.7,
    )
    claps(out, rng, 0.35, 2.5, 12, 0.35)
    // Somebody can whistle through their fingers.
    const whistle = seconds(0.6)
    tone(whistle, { dur: 0.16, hz: [1500, 2500, 2350], gain: 0.3, second: 0.1 })
    tone(whistle, { at: 0.2, dur: 0.36, hz: [1700, 2850, 2700, 1750], gain: 0.3, second: 0.1 })
    mixAt(out, whistle, rng.range(0.5, 0.9), 0.22, rng.range(-0.7, 0.7))
    return level(out, -15)
}

function* gasp(rng: Rng): Slowly {
    const out = yield* chorus(
        rng,
        1.6,
        (r, i) => {
            const breathIn: Gesture = {
                at: 0,
                dur: r.range(0.26, 0.4),
                pitch: [0],
                mouth: [0.3, 0.7, 0.9],
                vowel: [0.35, 0.5, 0.6],
                loud: [0.2, 1, 0.6, 0],
                breath: 1,
                voiced: 0,
            }
            // Half of them follow it with a small "oh".
            const oh: Gesture = {
                at: breathIn.dur + 0.06,
                dur: r.range(0.35, 0.6),
                pitch: [6, 5, 0],
                mouth: [0.4, 0.55, 0.2],
                vowel: [0.2, 0.15, 0.05],
                loud: [0.3, 0.5, 0.35, 0],
                breath: 0.3,
            }
            return i % 2 ? [breathIn, oh] : [breathIn]
        },
        24,
        0.16,
    )
    return level(out, -20)
}

function* laugh(rng: Rng): Slowly {
    const out = yield* chorus(
        rng,
        2.4,
        (r) => {
            const gestures: Gesture[] = []
            const every = r.range(0.17, 0.225)
            const count = r.int(4, 7)
            const vowel = r.range(0.4, 0.75)
            const top = r.range(5, 10)
            for (let i = 0; i < count; i++) {
                const pitch = top - i * 1.3
                const loud = 1 - (i / count) * 0.65
                gestures.push(
                    {
                        at: i * every,
                        dur: every * 0.35,
                        pitch: [pitch],
                        mouth: [0.6],
                        vowel: [vowel],
                        loud: [0.1, 0.5 * loud],
                        breath: 0.9,
                        voiced: 0,
                    },
                    {
                        at: i * every + every * 0.35,
                        dur: every * 0.55,
                        pitch: [pitch + 1, pitch, pitch - 2],
                        mouth: [0.6, 0.8, 0.5],
                        vowel: [vowel],
                        loud: [0.7 * loud, loud, 0.1],
                        breath: 0.2,
                    },
                )
            }
            return gestures
        },
        18,
        0.6,
    )
    return level(out, -18)
}

/** Hands of different sizes, each person keeping their own time, dying away as people stop. */
function claps(out: Stereo, rng: Rng, at: number, dur: number, people: number, gain: number): void {
    const hands: Wave[] = []
    for (let i = 0; i < 6; i++) {
        const hand = seconds(0.09)
        const hz = rng.range(850, 2100)
        burst(hand, rng, { dur: 0.08, hz, q: 1.4, attack: 0.001, decay: 0.009, gain: 1 })
        burst(hand, rng, { at: 0.006, dur: 0.07, hz: hz * 1.8, q: 0.8, decay: 0.012, gain: 0.5 })
        hands.push(hand)
    }
    for (let i = 0; i < people; i++) {
        const every = rng.range(0.19, 0.29)
        const pan = rng.range(-0.95, 0.95)
        const near = rng.range(0.3, 1)
        const until = at + dur * rng.range(0.5, 1)
        for (let t = at + rng.next() * 0.35; t < until; t += every * rng.range(0.93, 1.07)) {
            const fade = clamp01((until - t) * 1.6)
            mixAt(out, hands[i % 6], t, near * gain * (0.4 + 0.6 * fade), pan, rng.range(0.92, 1.08))
        }
    }
}

/** The fair between bouts: talk at a distance, a laugh, something set down on a trestle. Loops. */
export function* renderMurmur(): Slowly {
    const rng = new Rng('murmur')
    const overlap = 1.5
    const dur = 11
    const talk: Wave[] = []
    for (let i = 0; i < PEOPLE; i++) {
        const who = person(rng, i)
        const gestures: Gesture[] = []
        let at = 0
        while (at < 2.8) {
            const words = rng.int(3, 8)
            const start = rng.range(1, 5)
            for (let w = 0; w < words; w++) {
                const s = rng.range(0.1, 0.22)
                const pitch = start - (w / words) * 5 + rng.bell() * 2
                const vowel = rng.next()
                gestures.push({
                    at,
                    dur: s,
                    pitch: [pitch, pitch + rng.bell() * 2],
                    mouth: [0.15, rng.range(0.4, 0.8), 0.15],
                    vowel: [vowel, rng.next()],
                    loud: [0.3, rng.range(0.6, 1), 0.2],
                })
                at += s + (rng.chance(0.3) ? 0.04 : 0)
            }
            at += rng.range(0.15, 0.5)
        }
        yield
        talk.push(finish(sing(who.throat, who.noteHz, gestures, rng), -20))
    }
    const out = { left: seconds(dur + overlap), right: seconds(dur + overlap) }
    for (let i = 0; i < 40; i++) {
        if (i % 10 === 0) {
            yield
        }
        const at = rng.range(-2, dur + overlap)
        mixAt(out, talk[i % PEOPLE], at, rng.range(0.25, 0.9), rng.range(-0.95, 0.95), rng.range(0.92, 1.08))
    }
    for (let i = 0; i < 5; i++) {
        const clink = seconds(0.4)
        const hz = rng.range(900, 2600)
        strike(clink, 0, [
            { hz, gain: 0.5, decay: 0.03 },
            { hz: hz * 2.3, gain: 0.3, decay: 0.05 },
        ])
        mixAt(out, clink, rng.range(0.5, dur), 0.18, rng.range(-0.8, 0.8))
    }
    const looped = { left: loop(out.left, overlap), right: loop(out.right, overlap) }
    return level(looped, -31)
}
