import { Rng } from '../core/rng.ts'
import type { Engine } from './engine.ts'
import { NOTE_S, renderDrum, renderNote } from './instruments.ts'
import type { DrumId, InstrumentId } from './instruments.ts'
import type { Shelf } from './shelf.ts'
import { CROOKED_FAIR, FENCES, HOLLOW, LANTERN, STAREDOWN } from './tunes.ts'
import type { Chord, Tune, TuneBar } from './tunes.ts'

export type Mood =
    | 'morning'
    | 'day'
    | 'evening'
    | 'night'
    | 'fair'
    | 'bout'
    | 'bout-tense'
    | 'win'
    | 'lose'
    | 'farewell'
    | 'hatch'
    | 'off'
export const MOODS: readonly Mood[] = [
    'morning',
    'day',
    'evening',
    'night',
    'fair',
    'bout',
    'bout-tense',
    'win',
    'lose',
    'farewell',
    'hatch',
    'off',
]

/** How the band plays under the tune. */
type Style = 'waltz' | 'roll' | 'drone' | 'bare' | 'jig' | 'drive' | 'press' | 'march' | 'shimmer'

interface Score {
    tune: Tune
    /** Beats a minute. */
    bpm: number
    /** Each time round takes the next of these. `motif` is the animal's own few notes, alone. */
    rounds: readonly (readonly string[])[]
    /** Each time round, the next of these has the tune. */
    leads: readonly InstrumentId[]
    styles: readonly Style[]
    gain: number
    /** Seconds of nothing between rounds: the ranch is mostly quiet. */
    restS: readonly [number, number]
    once?: boolean
    /** Octaves to move the tune. */
    lift?: number
}

const SCORES: Record<Exclude<Mood, 'off'>, Score> = {
    morning: {
        tune: HOLLOW,
        bpm: 100,
        rounds: [['ask', 'answer'], ['motif'], ['climb', 'answer'], ['answer', 'motif']],
        leads: ['pluck', 'whistle', 'whistle', 'pluck'],
        styles: ['waltz', 'bare', 'roll', 'waltz'],
        gain: 0.42,
        restS: [9, 20],
    },
    day: {
        tune: FENCES,
        bpm: 92,
        rounds: [['ask'], ['motif'], ['answer'], ['ask', 'answer'], ['motif']],
        leads: ['pluck', 'mallet', 'mallet', 'whistle', 'whistle'],
        styles: ['roll', 'bare', 'bare', 'roll', 'bare'],
        gain: 0.36,
        restS: [18, 38],
    },
    evening: {
        tune: HOLLOW,
        bpm: 80,
        rounds: [['ask', 'answer'], ['climb', 'answer'], ['motif']],
        leads: ['reed', 'pluck', 'mallet'],
        styles: ['roll', 'drone', 'bare'],
        gain: 0.36,
        restS: [14, 28],
    },
    night: {
        tune: LANTERN,
        bpm: 62,
        rounds: [['ask', 'answer'], ['motif'], ['answer']],
        leads: ['mallet', 'mallet', 'pluck'],
        styles: ['bare', 'bare', 'roll'],
        gain: 0.32,
        restS: [20, 44],
    },
    fair: {
        tune: CROOKED_FAIR,
        bpm: 330,
        rounds: [
            ['ask', 'ask'],
            ['answer', 'answer'],
            ['ask', 'answer'],
        ],
        leads: ['whistle', 'reed', 'pluck', 'whistle'],
        styles: ['jig'],
        gain: 0.36,
        restS: [0, 0],
    },
    bout: {
        tune: STAREDOWN,
        bpm: 134,
        rounds: [['ask'], ['answer'], ['ask', 'answer']],
        leads: ['pluck', 'whistle', 'reed'],
        styles: ['drive'],
        gain: 0.34,
        restS: [0, 0],
    },
    'bout-tense': {
        tune: STAREDOWN,
        bpm: 134,
        rounds: [['ask'], ['answer'], ['ask', 'answer']],
        leads: ['reed', 'pluck', 'whistle'],
        styles: ['press'],
        gain: 0.37,
        restS: [0, 0],
    },
    win: {
        tune: HOLLOW,
        bpm: 156,
        rounds: [['climb', 'answer', 'motif']],
        leads: ['whistle'],
        styles: ['march'],
        gain: 0.46,
        restS: [0, 0],
        once: true,
    },
    lose: {
        tune: HOLLOW,
        bpm: 74,
        rounds: [['answer']],
        leads: ['reed'],
        styles: ['bare'],
        gain: 0.42,
        restS: [0, 0],
        once: true,
        lift: -1,
    },
    farewell: {
        tune: HOLLOW,
        bpm: 72,
        rounds: [
            ['ask', 'climb', 'answer', 'motif'],
            ['climb', 'answer', 'motif'],
        ],
        leads: ['whistle', 'pluck'],
        styles: ['drone', 'roll'],
        gain: 0.46,
        restS: [8, 14],
    },
    hatch: {
        tune: LANTERN,
        bpm: 96,
        rounds: [['motif', 'answer', 'motif']],
        leads: ['mallet'],
        styles: ['shimmer'],
        gain: 0.42,
        restS: [0, 0],
        once: true,
    },
}

interface Event {
    at: number
    sound: InstrumentId | DrumId
    /** 0 for a drum. */
    pitch: number
    gain: number
    holdS: number
}

/** The notes are kept two semitones apart, and the ones between are played a little fast. */
const nearest = (pitch: number): number => Math.floor(pitch / 2) * 2

export class Music {
    private readonly engine: Engine
    private readonly shelf: Shelf
    private rng = new Rng('music')
    private mood: Mood = 'off'
    private motif: readonly number[] = [0, 4, 7, 4]
    private group: { fade: GainNode; sides: StereoPannerNode[] } | null = null
    /** Where the band is: the round, the part of it, the bar of that, and when that bar starts. */
    private round = 0
    private part = 0
    private bar = 0
    private barAt = 0
    private done = true
    private pending: Event[] = []

    constructor(engine: Engine, shelf: Shelf) {
        this.engine = engine
        this.shelf = shelf
    }

    setMotif(motif: readonly number[]): void {
        this.motif = motif.length > 0 ? motif.slice(0, 6) : [0]
    }

    setMood(mood: Mood): void {
        if (mood === this.mood) {
            return
        }
        const from = this.mood
        this.mood = mood
        // A bout grows tense without missing a beat: the band turns the page at the next bar.
        if (from.startsWith('bout') && mood.startsWith('bout')) {
            return
        }
        this.leave(from.startsWith('bout') || mood === 'win' || mood === 'lose' ? 0.35 : 1.6)
        if (mood === 'off') {
            return
        }
        const { ctx } = this.engine
        const fade = ctx.createGain()
        fade.gain.value = SCORES[mood].gain
        fade.connect(this.engine.buses.music)
        const sides = [-0.35, 0.35].map((pan) => {
            const side = ctx.createStereoPanner()
            side.pan.value = pan
            side.connect(fade)
            return side
        })
        this.group = { fade, sides }
        this.rng = new Rng(`music/${mood}`)
        this.round = 0
        this.part = 0
        this.bar = 0
        this.done = false
        this.barAt = this.engine.now + 0.25
        this.prepare(SCORES[mood], 0)
    }

    /** Lays out every note that starts before `until`. */
    tick(until: number): void {
        // After a long stall the band goes on from here. It does not play what it missed all at once.
        const { now } = this.engine
        this.barAt = Math.max(this.barAt, now - 0.1)
        while (!this.done && this.barAt < until) {
            this.playBar()
        }
        const { group, pending } = this
        if (!group || pending.length === 0) {
            return
        }
        let kept = 0
        for (const event of pending) {
            if (event.at < until) {
                if (event.at > now - 0.15) {
                    this.emit(event, group)
                }
            } else {
                pending[kept++] = event
            }
        }
        pending.length = kept
    }

    private emit(e: Event, group: { fade: GainNode; sides: StereoPannerNode[] }): void {
        const { sound } = e
        if (sound === 'dum' || sound === 'tak' || sound === 'brush') {
            const buffer = this.shelf.get(`drum/${sound}`, (engine) => engine.mono(renderDrum(sound)))
            const rate = sound === 'dum' ? 1 : this.rng.range(0.96, 1.05)
            this.engine.play(buffer, { to: group.fade, at: e.at, gain: e.gain, rate, holdS: 0.3 })
            return
        }
        const key = nearest(e.pitch)
        const buffer = this.note(sound, key)
        const to = sound === 'whistle' || sound === 'bass' ? group.fade : group.sides[sound === 'pluck' ? 0 : 1]
        this.engine.play(buffer, { to, at: e.at, gain: e.gain, rate: 2 ** ((e.pitch - key) / 12), holdS: e.holdS })
    }

    private note(id: InstrumentId, key: number): AudioBuffer {
        return this.shelf.get(`${id}/${key}`, (engine) => engine.mono(renderNote(id, key)))
    }

    /** Makes the notes it is going to need before it needs them. */
    private prepare(score: Score, which: number): void {
        const lead = score.leads[which % score.leads.length]
        const lift = (score.lift ?? 0) * 12
        const wanted = new Set<string>()
        for (const part of score.rounds[which % score.rounds.length]) {
            for (const bar of score.tune.parts[part] ?? []) {
                for (const n of bar.notes) {
                    wanted.add(`${lead}/${nearest(n.pitch + lift)}`)
                }
            }
        }
        for (const key of wanted) {
            const [id, pitch] = key.split('/')
            this.shelf.soon(key, (engine) => engine.mono(renderNote(id as InstrumentId, Number(pitch))))
        }
    }

    private leave(overS: number): void {
        const { group, engine } = this
        this.pending.length = 0
        this.done = true
        if (!group) {
            return
        }
        this.group = null
        group.fade.gain.setTargetAtTime(0, engine.now, overS / 3)
        // The last notes have ended by then, and the nodes with them.
        if (!engine.offline) {
            setTimeout(() => group.fade.disconnect(), (overS + 4) * 1000)
        }
    }

    private playBar(): void {
        const { mood, rng } = this
        if (mood === 'off') {
            this.done = true
            return
        }
        const score = SCORES[mood]
        const round = score.rounds[this.round % score.rounds.length]
        const part = round[this.part]
        const lead = score.leads[this.round % score.leads.length]
        const style = score.styles[this.round % score.styles.length]
        const beatS = 60 / score.bpm
        const barS = beatS * score.tune.beatsPerBar
        const bars = score.tune.parts[part] as TuneBar[] | undefined
        if (bars) {
            const bar = bars[this.bar]
            const last = this.bar === bars.length - 1 && this.part === round.length - 1
            this.playTune(bar, lead, style, beatS, (score.lift ?? 0) * 12, last)
            this.accompany(bar, style, beatS, score.tune.beatsPerBar, last)
            this.barAt += barS * (last && score.restS[1] ? 1.15 : 1)
            this.bar++
            if (this.bar < bars.length) {
                return
            }
        } else {
            this.barAt += this.playMotif(lead, beatS, score.tune.home, style)
        }
        this.bar = 0
        this.part++
        if (this.part < round.length) {
            return
        }
        this.part = 0
        this.round++
        this.done = score.once ?? false
        if (!this.done) {
            this.prepare(score, this.round)
        }
        this.barAt += rng.range(score.restS[0], score.restS[1])
    }

    private add(sound: Event['sound'], at: number, pitch: number, gain: number, holdS: number): void {
        // Nobody in a village band is exactly together.
        const loose = this.rng.bell() * 0.009
        this.pending.push({ at: at + loose, sound, pitch, gain: gain * (1 + this.rng.bell() * 0.12), holdS })
    }

    private playTune(bar: TuneBar, lead: InstrumentId, style: Style, beatS: number, lift: number, last: boolean): void {
        const { rng, barAt } = this
        const again = this.round > 0
        const busy = style === 'jig' || style === 'drive' || style === 'press'
        const loud = lead === 'whistle' ? 0.62 : lead === 'reed' ? 0.7 : 1
        for (const n of bar.notes) {
            const pitch = n.pitch + lift
            const at = barAt + n.beat * beatS
            const strong = n.beat === 0 ? 1 : n.beat % (busy ? 3 : 2) === 0 ? 0.88 : 0.78
            const hold = Math.min(
                NOTE_S[lead] - 0.2,
                n.beats * beatS * (lead === 'pluck' || lead === 'mallet' ? 1.5 : 0.9),
            )
            const ornament = again && n.beats * beatS > 0.4 ? rng.next() : 1
            if (ornament < 0.16) {
                // A flick from the note above.
                this.add(lead, at - 0.055, this.step(pitch, bar.chords[0]), loud * 0.45, 0.06)
            } else if (ornament < 0.3 && n.beats >= 2) {
                // Long notes get said twice.
                this.add(lead, at + (n.beats - 1) * beatS, pitch, loud * 0.6, beatS * 0.8)
            }
            this.add(lead, at, pitch, loud * strong, last ? hold * 1.4 : hold)
            // Company, from the second time round: the nearest note of the chord below.
            if (again && this.round % 2 === 0 && n.beats * beatS >= 0.3 && style !== 'bare') {
                const chord = bar.chords[n.beat * 2 >= this.beats(bar) ? bar.chords.length - 1 : 0]
                const friend: InstrumentId = lead === 'reed' ? 'pluck' : lead === 'whistle' ? 'reed' : 'mallet'
                this.add(friend, at, under(pitch, chord), 0.42, Math.min(3, n.beats * beatS * 0.85))
            }
        }
    }

    private readonly beats = (bar: TuneBar): number => bar.notes.reduce((end, n) => Math.max(end, n.beat + n.beats), 0)

    /** The next note up in the scale the chord suggests. */
    private step(pitch: number, chord: Chord): number {
        const scale = chord.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]
        for (let up = 1; up < 4; up++) {
            if (scale.includes((pitch + up - chord.root + 120) % 12)) {
                return pitch + up
            }
        }
        return pitch + 2
    }

    private accompany(bar: TuneBar, style: Style, beatS: number, beats: number, last: boolean): void {
        const { rng, barAt } = this
        const half = beats / 2
        const chordAt = (beat: number): Chord => bar.chords[beat >= half ? bar.chords.length - 1 : 0]
        const at = (beat: number): number => barAt + beat * beatS
        const bass = (beat: number, gain: number, fifth = false, holdBeats = beats): void => {
            const { root } = chordAt(beat)
            const pitch = 36 + ((root + (fifth ? 7 : 0)) % 12)
            this.add('bass', at(beat), pitch < 40 ? pitch + 12 : pitch, gain, Math.min(1.1, beatS * holdBeats))
        }
        const strum = (beat: number, gain: number, count = 3, holdS = 0.9, sound: InstrumentId = 'pluck'): void => {
            for (const [i, pitch] of voicing(chordAt(beat)).slice(0, count).entries()) {
                this.add(sound, at(beat) + i * 0.014, pitch, gain, holdS)
            }
        }
        switch (style) {
            case 'bare': {
                bass(0, 0.4)
                if (last) {
                    strum(1, 0.3)
                }
                break
            }
            case 'waltz': {
                bass(0, 0.62)
                strum(1, 0.3, 2)
                if (rng.chance(0.75)) {
                    strum(2, 0.24, 2)
                }
                break
            }
            case 'roll': {
                bass(0, 0.5)
                const notes = [...voicing(chordAt(0)), ...voicing(chordAt(half)).slice(1, 2)]
                for (let i = 1; i < beats; i++) {
                    if (rng.chance(0.85)) {
                        this.add('pluck', at(i), notes[(i - 1) % 4], 0.34, 1.1)
                    }
                    if (rng.chance(0.3)) {
                        this.add('pluck', at(i + 0.5), notes[(i + 1) % 4], 0.22, 0.8)
                    }
                }
                break
            }
            case 'drone': {
                const [low, , high] = voicing(chordAt(0))
                this.add('reed', at(0), low, 0.24, beats * beatS * 0.96)
                this.add('reed', at(0), high, 0.18, beats * beatS * 0.96)
                bass(0, 0.45)
                break
            }
            case 'jig': {
                bass(0, 0.7, false, 2)
                bass(3, 0.55, bar.chords.length === 1, 2)
                strum(2, 0.38, 2, 0.12)
                strum(5, 0.38, 2, 0.12)
                this.add('dum', at(0), 0, 0.8, 1)
                this.add('dum', at(3), 0, 0.5, 1)
                for (const beat of [2, 5]) {
                    this.add('tak', at(beat), 0, 0.5, 1)
                }
                for (const beat of [1, 4]) {
                    this.add('brush', at(beat), 0, 0.5, 1)
                }
                if (this.bar === 7) {
                    this.add('tak', at(4), 0, 0.5, 1)
                    this.add('tak', at(4.5), 0, 0.4, 1)
                }
                break
            }
            case 'drive': {
                for (const beat of [0, 1.5, 2, 3]) {
                    bass(beat, beat ? 0.5 : 0.75, false, 0.8)
                }
                strum(1, 0.42, 2, 0.16)
                strum(3, 0.42, 2, 0.16)
                for (const [beat, gain] of [
                    [0, 0.95],
                    [1.5, 0.6],
                    [2, 0.8],
                    [3.5, 0.5],
                ]) {
                    this.add('dum', at(beat), 0, gain, 1)
                }
                this.add('tak', at(1), 0, 0.65, 1)
                this.add('tak', at(3), 0, 0.7, 1)
                this.fill(at, 0.4)
                break
            }
            case 'press': {
                // The same tune with its teeth together: the bass will not leave home, and the strings run.
                const [low, mid, high] = voicing(chordAt(0))
                const up = [low, mid, high, mid]
                const down = [high, low, mid, low]
                for (let i = 0; i < 8; i++) {
                    this.add('bass', at(i / 2), i % 4 === 3 ? 45 : 50, i % 2 ? 0.45 : 0.7, 0.12)
                    this.add('pluck', at(i / 2 + 0.25), up[i % 4] + 12, 0.4, 0.1)
                    this.add('pluck', at(i / 2), down[i % 4], 0.4, 0.1)
                }
                for (const [beat, gain] of [
                    [0, 1],
                    [0.75, 0.6],
                    [1.5, 0.8],
                    [2, 0.95],
                    [2.75, 0.6],
                    [3.5, 0.8],
                ]) {
                    this.add('dum', at(beat), 0, gain, 1)
                }
                for (const beat of [1, 3]) {
                    this.add('tak', at(beat), 0, 0.85, 1)
                }
                this.fill(at, 0.9)
                break
            }
            case 'march': {
                bass(0, 0.75)
                strum(0, 0.45, 3, 0.8)
                strum(1, 0.35, 3, 0.25)
                strum(2, 0.35, 3, 0.25)
                this.add('dum', at(0), 0, 0.8, 1)
                this.add('tak', at(1), 0, 0.45, 1)
                this.add('tak', at(2), 0, 0.5, 1)
                if (last) {
                    this.add('dum', at(1), 0, 0.7, 1)
                }
                break
            }
            case 'shimmer': {
                bass(0, 0.45)
                const notes = voicing(chordAt(0))
                for (let i = 0; i < beats * 2; i++) {
                    this.add('pluck', at(i / 2), notes[(i * 2) % 3] + 12, 0.22 + 0.02 * i, 0.9)
                }
                this.add('reed', at(0), notes[0], 0.2, beats * beatS * 0.95)
                break
            }
        }
    }

    /** Quick taps between the beats, and a run at the end of every fourth bar. */
    private fill(at: (beat: number) => number, chance: number): void {
        for (const beat of [0.5, 2.5]) {
            if (this.rng.chance(chance)) {
                this.add('brush', at(beat), 0, 0.6, 1)
            }
        }
        if (this.bar % 4 === 3) {
            for (const beat of [3.25, 3.5, 3.75]) {
                this.add('tak', at(beat), 0, 0.35 + beat * 0.06, 1)
            }
        }
    }

    /** The animal's own notes, in the tune's key. Returns how long they take. */
    private playMotif(lead: InstrumentId, beatS: number, home: number, style: Style): number {
        const { motif, barAt } = this
        const start = barAt + beatS
        const pace = Math.max(0.24, Math.min(0.42, beatS * 0.75))
        let t = 0
        for (const [i, semitones] of motif.entries()) {
            const last = i === motif.length - 1
            const long = last ? 3 : i % 2 ? 0.75 : 1.25
            // A motif starts low in the animal's own voice. Here it sits where the tune does.
            this.add(lead, start + t, home + (semitones > 9 ? semitones - 12 : semitones), 0.75, pace * long * 1.1)
            t += pace * long
        }
        if (style !== 'bare') {
            const close = voicing({ root: home % 12, minor: false })
            for (const [i, pitch] of close.entries()) {
                this.add('pluck', start + t - pace * 3 + 0.02 + i * 0.05, pitch, 0.5, 2)
            }
            this.add('bass', start + t - pace * 3, 36 + (home % 12) + (home % 12 < 4 ? 12 : 0), 0.6, 1.6)
        }
        return t + beatS * 2
    }
}

/** Three notes of the chord, close together, about the middle of a small harp. */
function voicing(chord: Chord): number[] {
    const third = chord.minor ? 3 : 4
    return [chord.root, chord.root + third, chord.root + 7].map((p) => 54 + ((p + 6) % 12)).toSorted((a, b) => a - b)
}

/** The nearest note of the chord that is at least a third below. */
function under(pitch: number, chord: Chord): number {
    const third = chord.minor ? 3 : 4
    for (let p = pitch - 3; p > pitch - 12; p--) {
        const step = (p - chord.root + 120) % 12
        if (step === 0 || step === third || step === 7) {
            return p
        }
    }
    return pitch - 12
}
