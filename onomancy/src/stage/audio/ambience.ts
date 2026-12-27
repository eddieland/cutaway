import { Rng, clamp01, lerp, smoothstep } from '../core/rng.ts'
import { renderMurmur } from './crowd.ts'
import type { Slowly } from './crowd.ts'
import { NOISE, RATE, burst, finish, level, loop, mix, mixAt, noiseSeed, seconds, stir, strike, tone } from './dsp.ts'
import type { Wave } from './dsp.ts'
import { bellModes } from './effects.ts'
import type { Engine, Playing } from './engine.ts'
import type { Shelf } from './shelf.ts'

export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
export type Weather = 'clear' | 'cloud' | 'fog' | 'wind' | 'rain' | 'storm' | 'snow'

export interface Scene {
    /** 0 to 24. */
    hour: number
    season: Season
    weather: Weather
    /** `ring` is the field on a fair day, with people in it. */
    place: 'hollow' | 'ring'
}

/** What goes on all the time, each a loop of its own length, so that together they never repeat. */
type BedId = 'wind' | 'leaves' | 'rain' | 'crickets' | 'murmur'
const BEDS: Record<BedId, () => Slowly> = {
    wind: renderWind,
    leaves: renderLeaves,
    rain: renderRain,
    crickets: renderCrickets,
    murmur: renderMurmur,
}
const BED_IDS: readonly BedId[] = ['wind', 'leaves', 'rain', 'crickets', 'murmur']

/** What happens now and then. */
export type CallId =
    | 'songbird'
    | 'swallow'
    | 'dove'
    | 'robin'
    | 'crow'
    | 'peep'
    | 'owl'
    | 'frog'
    | 'cowbell'
    | 'thunder'
export const CALLS: Record<CallId, { takes: number; render: (rng: Rng) => Wave }> = {
    songbird: { takes: 5, render: songbird },
    swallow: { takes: 3, render: swallow },
    dove: { takes: 2, render: dove },
    robin: { takes: 3, render: robin },
    crow: { takes: 3, render: crow },
    peep: { takes: 3, render: peep },
    owl: { takes: 2, render: owl },
    frog: { takes: 4, render: frog },
    cowbell: { takes: 3, render: cowbell },
    thunder: { takes: 3, render: thunder },
}
const CALL_IDS = Object.keys(CALLS) as CallId[]

const WIND: Record<Weather, number> = {
    clear: 0.22,
    cloud: 0.32,
    fog: 0.1,
    wind: 0.95,
    rain: 0.35,
    storm: 1,
    snow: 0.4,
}
const RAIN: Record<Weather, number> = { clear: 0, cloud: 0, fog: 0, wind: 0, rain: 0.6, storm: 1, snow: 0 }
const LEAVES: Record<Season, number> = { spring: 0.5, summer: 0.85, autumn: 1, winter: 0.1 }

/** How loud each bed is, 0 to 1. */
export function bedLevel(bed: BedId, s: Scene): number {
    const day = daylight(s.hour)
    const wet = RAIN[s.weather]
    switch (bed) {
        case 'wind': {
            return WIND[s.weather] * (s.season === 'winter' ? 1 : 0.8)
        }
        case 'leaves': {
            return s.weather === 'snow' ? 0 : WIND[s.weather] * LEAVES[s.season]
        }
        case 'rain': {
            return wet
        }
        case 'crickets': {
            const warm = { spring: 0.3, summer: 1, autumn: 0.55, winter: 0 }[s.season]
            return (1 - day) * warm * (1 - clamp01(wet * 2)) * (s.weather === 'wind' ? 0.4 : 1)
        }
        case 'murmur': {
            return s.place === 'ring' ? 0.9 : 0
        }
    }
}

/** Seconds between calls on average, or 0 for never. */
export function callEvery(call: CallId, s: Scene): number {
    const day = daylight(s.hour)
    const dawn = Math.max(0, 1 - Math.abs(s.hour - 6.5) / 2.5)
    const dusk = Math.max(0, 1 - Math.abs(s.hour - 19.5) / 2.5)
    const { season, weather } = s
    const calm = weather === 'storm' ? 0 : weather === 'rain' || weather === 'wind' ? 0.3 : weather === 'snow' ? 0.4 : 1
    const warm = season === 'spring' || season === 'summer'
    switch (call) {
        case 'songbird': {
            const share = { spring: 1, summer: 0.5, autumn: 0.12, winter: 0 }[season]
            return often(calm * share * (day * 7 + dawn * 9 + dusk * 3))
        }
        case 'swallow': {
            return often(season === 'summer' ? calm * day * 4 : 0)
        }
        case 'dove': {
            return often(warm ? calm * day * 1.6 : 0)
        }
        case 'robin': {
            return often({ spring: 0, summer: 0, autumn: 2.6, winter: 1.2 }[season] * calm * clamp01(day + dusk))
        }
        case 'crow': {
            return often({ spring: 0.2, summer: 0, autumn: 1.6, winter: 1.1 }[season] * day * (calm + 0.2))
        }
        case 'peep': {
            return often(season === 'winter' ? day * 1.8 * calm : 0)
        }
        case 'owl': {
            return often((1 - day) * 1.7 * calm)
        }
        case 'frog': {
            const wet = weather === 'rain' ? 2 : weather === 'storm' ? 0.5 : 1
            const share = { spring: 1, summer: 0.8, autumn: 0.2, winter: 0 }[season]
            return often(share * wet * (0.15 + (1 - day) * 8 + dusk * 3))
        }
        case 'cowbell': {
            return often(s.place === 'hollow' && season !== 'winter' ? day * 1.3 * (weather === 'storm' ? 0 : 1) : 0)
        }
        case 'thunder': {
            return often(weather === 'storm' ? 4 : 0)
        }
    }
}

/** From calls a minute to seconds between them. */
const often = (perMinute: number): number => (perMinute < 0.05 ? 0 : 60 / perMinute)

const daylight = (hour: number): number => smoothstep(5, 7, hour) - smoothstep(19, 21, hour)

export class Ambience {
    private readonly engine: Engine
    private readonly shelf: Shelf
    private readonly rng = new Rng('ambience')
    private scene: Scene | null = null
    private readonly beds = new Map<BedId, { playing: Playing | null; level: number }>()
    private readonly due = new Map<CallId, number>()
    private gustAt = 0

    constructor(engine: Engine, shelf: Shelf) {
        this.engine = engine
        this.shelf = shelf
    }

    /** Safe to call as often as the hour changes: it does nothing until something would sound different. */
    setScene(scene: Scene): void {
        this.scene = { ...scene }
        for (const id of BED_IDS) {
            this.setBed(id, bedLevel(id, scene))
        }
        for (const id of CALL_IDS) {
            const every = callEvery(id, scene)
            const due = this.due.get(id)
            if (!every) {
                this.due.delete(id)
            } else if (due === undefined || due > this.engine.now + every * 2) {
                this.due.set(id, this.engine.now + every * this.rng.range(0.1, 1.1))
            }
        }
    }

    /** Lays out the calls that fall before `until`. */
    tick(until: number): void {
        const { scene } = this
        if (!scene) {
            return
        }
        // The beds are loops, so the wind is pushed about a little, and never blows the same way round twice.
        this.gustAt = Math.max(this.gustAt, this.engine.now)
        while (this.gustAt < until) {
            for (const id of ['wind', 'leaves'] as const) {
                const bed = this.beds.get(id)
                bed?.playing?.gain.setTargetAtTime(bed.level * this.rng.range(0.45, 1.25), this.gustAt, 1.6)
                bed?.playing?.rate.setTargetAtTime(this.rng.range(0.8, 1.15), this.gustAt, 2)
            }
            this.gustAt += this.rng.range(3, 9)
        }
        for (const id of CALL_IDS) {
            const due = this.due.get(id)
            const every = callEvery(id, scene)
            if (due === undefined || due >= until || !every) {
                continue
            }
            // More than one can fall before `until` when a whole minute is laid out at once.
            let at = due
            while (at < until) {
                this.call(id, this.rng.int(0, CALLS[id].takes - 1), at)
                at += every * this.rng.range(0.35, 1.65)
            }
            this.due.set(id, at)
        }
    }

    /** One call from somewhere out there. Returns when it will be over. */
    call(id: CallId, take: number, at: number): number {
        const pan = this.rng.range(-0.85, 0.85)
        const far = id === 'thunder' ? 0.1 : this.rng.range(0.25, 0.85)
        const rate = this.rng.range(0.95, 1.05)
        let end = at
        this.shelf.soon(
            `${id}/${take}`,
            (engine) => engine.mono(CALLS[id].render(new Rng(`${id}/${take}`))),
            (buffer) => {
                this.engine.play(buffer, { to: 'ambience', at, pan, far, rate })
                end = at + buffer.duration / rate
            },
        )
        return end
    }

    private setBed(id: BedId, target: number): void {
        const { engine } = this
        const bed = this.beds.get(id)
        if (bed ? Math.abs(bed.level - target) < 0.015 && (target > 0 || bed.level === 0) : target <= 0) {
            return
        }
        const crossfadeS = 2.4
        this.gustAt = Math.max(this.gustAt, engine.now + crossfadeS)
        if (bed) {
            bed.level = target
            bed.playing?.gain.setTargetAtTime(target, engine.now, crossfadeS / 3)
            if (target <= 0) {
                bed.playing?.stop(engine.now + crossfadeS * 2)
                this.beds.delete(id)
            }
            return
        }
        const made: { playing: Playing | null; level: number } = { playing: null, level: target }
        this.beds.set(id, made)
        this.shelf.soon(
            `bed/${id}`,
            (e) => buffered(e, BEDS[id]()),
            (buffer) => {
                // The scene may have changed while it was being made.
                if (this.beds.get(id) !== made) {
                    return
                }
                const offsetS = this.rng.range(0, buffer.duration * 0.9)
                made.playing = engine.play(buffer, { to: 'ambience', gain: 0, loop: true, offsetS })
                made.playing.gain.setTargetAtTime(made.level, engine.now, crossfadeS / 3)
            },
        )
    }
}

/** Finishes slow work as a buffer. */
export function* buffered(engine: Engine, work: Slowly): Generator<undefined, AudioBuffer> {
    return engine.stereo(yield* work)
}

/** A slow, uneven swell that comes round again after `dur`: how the wind breathes. */
function gusts(rng: Rng, dur: number): (t: number) => number {
    const waves = [1, 2, 3, 5, 7].map((n) => ({ w: (2 * Math.PI * n) / dur, p: rng.next() * 6.28, a: 1 / n ** 0.6 }))
    return (t) => {
        let sum = 0
        for (const { w, p, a } of waves) {
            sum += a * Math.sin(w * t + p)
        }
        return clamp01(0.42 + sum * 0.24)
    }
}

interface Blow {
    durS: number
    rate: number
    /** Where the filter is with no gust, and with a full one. */
    hz: readonly [number, number]
    swell: (t: number) => number
    q: number
}

/** Noise through a filter that the gusts open. Loops. */
function blow(rng: Rng, { durS, rate, hz, swell, q }: Blow): Wave {
    const overlap = Math.floor(rate)
    const count = Math.floor(durS * rate)
    const out = new Float32Array(count + overlap)
    let noise = noiseSeed(rng)
    let low = 0
    let band = 0
    let g = 0
    let loud = 0
    for (let i = 0; i < out.length; i++) {
        if (i % 64 === 0) {
            loud = swell(i / rate)
            g = Math.tan((Math.PI * hz[0] * (hz[1] / hz[0]) ** loud) / rate)
        }
        noise = stir(noise)
        const high = (noise * NOISE - (g + 1 / q) * band - low) / (1 + g * (g + 1 / q))
        const b1 = g * high + band
        const l1 = g * b1 + low
        band = g * high + b1
        low = g * b1 + l1
        out[i] = b1 * (0.12 + loud * loud)
    }
    return loop(out, overlap / RATE)
}

function* renderWind(): Slowly {
    const rng = new Rng('wind')
    // There is nothing in it above 2 kHz.
    const rate = RATE / 4
    const durS = 17
    const swell = gusts(rng, durS)
    const sides: Wave[] = []
    for (const late of [0, 0.35]) {
        const out = blow(rng, { durS, rate, hz: [170, 520], swell: (t) => swell(t + late), q: 0.8 })
        yield
        // At the top of a gust it finds a gap in the barn.
        const gap = (t: number): number => Math.max(0, swell(t + late) - 0.45) * 1.4
        mix(out, blow(rng, { durS, rate, hz: [380, 700], swell: gap, q: 6 }), 0, 0.28)
        sides.push(out)
        yield
    }
    // `level` listens at the full rate. At a quarter of it the same wave seems two octaves up, hence the odd number.
    return { ...level({ left: sides[0], right: sides[1] }, -28), rate }
}

function* renderLeaves(): Slowly {
    const rng = new Rng('leaves')
    const durS = 7.7
    const swell = gusts(rng, durS)
    const sides: Wave[] = []
    for (const late of [0, 0.5]) {
        const out = blow(rng, { durS, rate: RATE, hz: [2300, 4300], swell: (t) => swell(t + late), q: 0.5 })
        yield
        // Single leaves, thickest when it blows.
        for (let i = 0; i < 260; i++) {
            const at = rng.next() * 7.6
            const gain = 0.5 * swell(at + late) * rng.next()
            burst(out, rng, { at, dur: 0.03, hz: rng.range(2500, 6500), q: 1.5, decay: 0.006, gain })
        }
        sides.push(out)
        yield
    }
    return level({ left: sides[0], right: sides[1] }, -35)
}

/** Rain does not gust. */
const steady = (): number => 0.5

function* renderRain(): Slowly {
    const rng = new Rng('rain')
    const durS = 6.3
    const sides: Wave[] = []
    for (let i = 0; i < 2; i++) {
        const out = blow(rng, { durS, rate: RATE, hz: [3600, 5200], swell: steady, q: 0.4 })
        yield
        mix(out, blow(rng, { durS, rate: RATE, hz: [900, 1100], swell: steady, q: 0.6 }), 0, 0.22)
        sides.push(out)
        yield
    }
    const out = { left: sides[0], right: sides[1] }
    // Near drops, each on something: a leaf, a puddle, the lid of a bucket.
    const drops: Wave[] = []
    for (let i = 0; i < 12; i++) {
        const drop = seconds(0.07)
        if (i < 7) {
            burst(drop, rng, { dur: 0.05, hz: rng.range(1100, 3200), q: 2.2, attack: 0.0006, decay: 0.006, gain: 1 })
        } else if (i < 11) {
            const hz = rng.range(700, 1500)
            tone(drop, { dur: 0.05, hz: [hz, hz * 1.6], decay: 0.012, gain: 0.5 })
        } else {
            strike(drop, 0, [
                { hz: 1240, gain: 0.3, decay: 0.012 },
                { hz: 2210, gain: 0.25, decay: 0.01 },
            ])
        }
        drops.push(drop)
    }
    for (let i = 0; i < 420; i++) {
        mixAt(out, rng.pick(drops), rng.next() * (durS - 0.1), 0.5 * rng.next() ** 2, rng.range(-1, 1))
    }
    return level(out, -29)
}

/** Three of them, each with its own note and its own idea of the beat. */
function* renderCrickets(): Slowly {
    const rng = new Rng('crickets')
    const dur = 8.9
    const out = { left: seconds(dur), right: seconds(dur) }
    for (let who = 0; who < 3; who++) {
        const hz = [4150, 4520, 3870][who]
        yield
        const song = seconds(0.2)
        const pulses = 3 + who
        for (let p = 0; p < pulses; p++) {
            const gain = 0.6 + 0.4 * (p / pulses)
            tone(song, {
                at: p * 0.033,
                dur: 0.025,
                hz: [hz * 0.99, hz, hz * 0.985],
                attack: 0.006,
                gain,
                second: 0.05,
            })
        }
        const every = dur / [15, 11, 19][who]
        const pan = [-0.75, 0.6, 0.1][who]
        for (let t = 0.05; t < dur - 0.25; t += every) {
            if (rng.chance(0.88)) {
                mixAt(out, song, t + rng.range(0, 0.02), [0.8, 0.5, 0.3][who], pan)
            }
        }
    }
    return level(out, -34)
}

/** Syllables of a small bird's song: a run of [from, to] sweeps in Hz, with a length. */
function chirp(out: Wave, at: number, hz: readonly number[], dur: number, gain: number, buzz = 0): void {
    tone(out, { at, dur, hz, gain, attack: 0.006, second: 0.06, vibratoHz: buzz ? 62 : 5, vibrato: buzz })
}

/** Finds a phrase it likes, says it two or three times, and goes on to another. */
function songbird(rng: Rng): Wave {
    const out = seconds(3.6)
    let at = 0.02
    while (at < 2.6) {
        const syllables: { hz: number[]; dur: number; gap: number; buzz: number }[] = []
        const count = rng.int(1, 3)
        for (let i = 0; i < count; i++) {
            const mid = rng.range(2100, 4300)
            const bend = rng.range(0.72, 1.4)
            const hz = rng.chance(0.4) ? [mid * bend, mid, mid * bend] : [mid * bend, mid]
            syllables.push({
                hz,
                dur: rng.range(0.05, 0.16),
                gap: rng.range(0.015, 0.05),
                buzz: rng.chance(0.2) ? 2 : 0,
            })
        }
        const times = rng.int(2, 3)
        for (let k = 0; k < times && at < 3.2; k++) {
            for (const s of syllables) {
                chirp(out, at, s.hz, s.dur, 0.7 + rng.next() * 0.3, s.buzz)
                at += s.dur + s.gap
            }
            at += 0.05
        }
        at += rng.range(0.18, 0.4)
    }
    return finish(out, -27)
}

/** A quick dry twitter, going past overhead. */
function swallow(rng: Rng): Wave {
    const out = seconds(1.6)
    let at = 0.02
    while (at < 1.3) {
        const mid = rng.range(3300, 5600)
        chirp(out, at, [mid * 1.15, mid * 0.85, mid], rng.range(0.03, 0.06), rng.range(0.4, 1))
        at += rng.range(0.055, 0.1)
    }
    return finish(out, -31)
}

/** From the roof: five soft notes and a stop. */
function dove(rng: Rng): Wave {
    const out = seconds(6)
    const hz = rng.range(440, 480)
    for (const start of [0, 2.6]) {
        for (const [at, dur, pitch, gain] of [
            [0, 0.3, 1, 0.7],
            [0.4, 0.55, 1.13, 1],
            [1.02, 0.34, 1, 0.8],
            [1.5, 0.24, 0.98, 0.55],
            [1.85, 0.24, 0.98, 0.5],
        ]) {
            const f = hz * pitch
            tone(out, { at: start + at, dur, hz: [f * 0.95, f, f, f * 0.94], attack: 0.05, gain, second: 0.1 })
            burst(out, rng, { at: start + at, dur, hz: f, q: 5, gain: gain * 0.35 })
        }
    }
    return finish(out, -30)
}

/** Thin, falling, silvery: the one who stays when the others have gone. */
function robin(rng: Rng): Wave {
    const out = seconds(2.6)
    let at = 0.02
    let hz = rng.range(4300, 5200)
    while (at < 2) {
        const dur = rng.range(0.06, 0.24)
        chirp(out, at, [hz, hz * rng.range(0.8, 1.1), hz * 0.86], dur, 0.9 - at * 0.25, rng.chance(0.3) ? 1.4 : 0)
        at += dur + rng.range(0.01, 0.07)
        hz = Math.max(2500, hz * rng.range(0.78, 1.05))
    }
    return finish(out, -31)
}

/** A throat full of gravel, two or three times, across a bare field. */
function crow(rng: Rng): Wave {
    const out = seconds(1.9)
    const count = rng.int(2, 3)
    for (let i = 0; i < count; i++) {
        const at = i * rng.range(0.5, 0.58)
        const caw = seconds(0.34)
        const f = rng.range(480, 540)
        for (let h = 1; h <= 8; h++) {
            const gain = (h === 3 ? 1 : h === 2 || h === 4 ? 0.7 : 0.35) / h ** 0.4
            tone(caw, {
                dur: 0.3,
                hz: [f * h * 0.92, f * h * 1.05, f * h, f * h * 0.84],
                attack: 0.03,
                gain,
                vibratoHz: 71,
                vibrato: 0.9,
            })
        }
        burst(caw, rng, { dur: 0.3, hz: 1600, q: 1.2, gain: 2.2 })
        mix(out, caw, at, 1 - i * 0.15)
    }
    return finish(out, -29)
}

function peep(rng: Rng): Wave {
    const out = seconds(0.9)
    const count = rng.int(2, 4)
    for (let i = 0; i < count; i++) {
        const hz = rng.range(6000, 6700)
        chirp(out, i * 0.15, [hz, hz * 0.94], 0.09, 0.8)
    }
    return finish(out, -34)
}

/** One long, a breath, and three that lean on each other. */
function owl(rng: Rng): Wave {
    const out = seconds(3.6)
    const f = rng.range(340, 385)
    for (const [at, dur, gain] of [
        [0, 0.62, 0.9],
        [1.5, 0.16, 0.45],
        [1.75, 0.18, 0.55],
        [2.05, 0.95, 1],
    ]) {
        const hz = [f * 0.93, f * 1.03, f, f * 0.93]
        tone(out, { at, dur, hz, attack: 0.07, gain, second: 0.12, vibratoHz: 7, vibrato: dur > 0.8 ? 0.4 : 0.1 })
        burst(out, rng, { at, dur, hz: f * 1.5, q: 3, gain: gain * 0.3 })
    }
    return finish(out, -28)
}

/** Its throat is a comb: twenty clicks in a row, twice, with a question at the end. */
function frog(rng: Rng): Wave {
    const out = seconds(1.6)
    const f = rng.range(430, 760)
    let at = 0.02
    const croaks = rng.int(2, 3)
    for (let c = 0; c < croaks; c++) {
        const clicks = rng.int(9, 15)
        for (let i = 0; i < clicks; i++) {
            const swell = Math.sin((Math.PI * (i + 1)) / (clicks + 1))
            const k = 1 + 0.18 * (i / clicks)
            strike(
                out,
                at,
                [
                    { hz: f * k, gain: 1, decay: 0.007 },
                    { hz: f * k * 2.7, gain: 0.6, decay: 0.005 },
                ],
                swell,
            )
            at += lerp(0.021, 0.016, i / clicks)
        }
        at += rng.range(0.12, 0.2)
    }
    return finish(out, -31)
}

/** Something large two fields away moves its head to a better piece of grass. */
function cowbell(rng: Rng): Wave {
    const out = seconds(2.8)
    const modes = [...bellModes(rng, 545, 0.22), { hz: 1385, gain: 0.5, decay: 0.09 }]
    const count = rng.int(3, 7)
    let at = 0.02
    for (let i = 0; i < count; i++) {
        strike(out, at, modes, rng.range(0.25, 1), 0.001)
        at += rng.pick([0.17, 0.3, 0.34, 0.55]) * rng.range(0.9, 1.1)
    }
    return finish(out, -32)
}

function thunder(rng: Rng): Wave {
    const out = seconds(6.5)
    // It arrives in pieces, because the far end of the lightning is farther away.
    let at = rng.range(0, 0.1)
    while (at < 4) {
        const t = at / 4
        const gain = (1 - t) ** 1.3 * rng.range(0.4, 1)
        const dur = rng.range(0.7, 1.9)
        burst(out, rng, { at, dur, hz: lerp(260, 110, t), q: 0.6, attack: 0.05, decay: dur * 0.35, gain, kind: 'low' })
        burst(out, rng, { at, dur, hz: lerp(620, 240, t), q: 0.7, attack: 0.03, decay: dur * 0.2, gain: gain * 0.4 })
        at += rng.range(0.12, 0.55)
    }
    for (let i = 0; i < 7; i++) {
        const t = rng.next() * 0.35
        burst(out, rng, { at: t, dur: 0.16, hz: rng.range(700, 1900), q: 0.7, decay: 0.03, gain: 0.35 * rng.next() })
    }
    return finish(out, -20)
}
