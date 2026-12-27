/** The tunes, as written. All of them were made for this ranch. */

/** A note: where in the bar, how long, both in beats, and its pitch as a MIDI number. */
export interface TuneNote {
    beat: number
    beats: number
    pitch: number
}

export interface Chord {
    /** 0 is C. */
    root: number
    minor: boolean
}

export interface TuneBar {
    notes: TuneNote[]
    /** One, or two that share the bar. */
    chords: Chord[]
}

export interface Tune {
    beatsPerBar: number
    /** The note the tune comes home to, near the middle of its range. */
    home: number
    parts: Record<string, TuneBar[]>
}

const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

function pitchClass(name: string): number {
    const bend = name.includes('#') ? 1 : name.includes('b') ? -1 : 0
    return (LETTERS[name.charAt(0)] ?? 0) + bend
}

/** "A4:1 D5:1.5 | F#5:3" with one chord name for each bar, or two joined by a plus. */
export function read(notes: string, chords: string): TuneBar[] {
    const harmony = chords.split(/\s+/u)
    return notes.split('|').map((bar, i) => {
        const out: TuneNote[] = []
        let beat = 0
        for (const word of bar.trim().split(/\s+/u)) {
            const [name, length] = word.split(':')
            const beats = Number(length)
            if (name !== '-') {
                out.push({ beat, beats, pitch: pitchClass(name) + 12 * (Number(name.at(-1)) + 1) })
            }
            beat += beats
        }
        return {
            notes: out,
            chords: harmony[i].split('+').map((c) => ({ root: pitchClass(c), minor: c.endsWith('m') })),
        }
    })
}

/** The ranch's own tune, and the one everything important comes back to: mornings, evenings, wins, and goodbyes. */
export const HOLLOW: Tune = {
    beatsPerBar: 3,
    home: 74,
    parts: {
        ask: read(
            `A4:1 D5:1.5 E5:.5 | F#5:2 D5:1 | E5:1 D5:1 B4:1 | A4:3 |
             G4:1 B4:1.5 D5:.5 | A4:2 F#4:1 | E4:1 F#4:1 G4:1 | A4:3`,
            'D D G D G D Em A',
        ),
        answer: read(
            `A4:1 D5:1.5 E5:.5 | F#5:2 D5:1 | E5:1 D5:1 B4:1 | A4:3 |
             G4:1 B4:1.5 A4:.5 | F#4:2 D4:1 | E4:1 G4:1 C#4:1 | D4:3`,
            'D D G D G D A D',
        ),
        climb: read(
            `F#5:1.5 E5:.5 D5:1 | D5:1 B4:2 | G5:1.5 F#5:.5 E5:1 | F#5:3 |
             E5:1.5 D5:.5 B4:1 | A4:1 D5:1 F#5:1 | E5:1.5 D5:.5 C#5:1 | E5:1 C#5:1 A4:1`,
            'Bm G Em D Em D A A',
        ),
    },
}

/** Mending a fence, in no hurry. */
export const FENCES: Tune = {
    beatsPerBar: 4,
    home: 67,
    parts: {
        ask: read(
            `G4:1 B4:.5 D5:1.5 B4:1 | E5:1.5 D5:.5 C5:1 A4:1 | B4:1 D5:.5 B4:.5 G4:2 | A4:3 -:1 |
             G4:1 B4:.5 D5:1.5 G5:1 | E5:1.5 D5:.5 C5:1 E5:1 | D5:.5 B4:.5 G4:1 A4:1 F#4:1 | G4:3 -:1`,
            'G C G D G C G+D G',
        ),
        answer: read(
            `E5:1 E5:.5 D5:.5 B4:2 | C5:1 C5:.5 B4:.5 A4:2 | B4:.5 C5:.5 D5:1 G5:1 F#5:1 | E5:2 D5:2 |
             E5:1 E5:.5 D5:.5 B4:2 | C5:1 E5:1 G5:1 E5:1 | D5:.5 B4:.5 G4:1 A4:1 F#4:1 | G4:3 -:1`,
            'Em Am G C+D Em C G+D G',
        ),
    },
}

/** For the hour when the only light is the one in the jar. */
export const LANTERN: Tune = {
    beatsPerBar: 3,
    home: 74,
    parts: {
        ask: read('F#5:2 E5:1 | D5:1 B4:2 | A4:2 D5:1 | E5:3', 'D G D A'),
        answer: read('F#5:2 A5:1 | E5:1 D5:2 | B4:1 A4:1 B4:1 | D5:3', 'D G Em D'),
    },
}

/** The fair's jig. Six quick beats to a bar, felt in two. */
export const CROOKED_FAIR: Tune = {
    beatsPerBar: 6,
    home: 74,
    parts: {
        ask: read(
            `A4:2 D5:1 F#5:2 E5:1 | D5:1 E5:1 D5:1 A4:2 A4:1 | B4:2 D5:1 G5:2 F#5:1 | E5:4 F#5:1 E5:1 |
             D5:2 E5:1 F#5:2 A5:1 | G5:1 F#5:1 E5:1 D5:2 B4:1 | A4:1 B4:1 C#5:1 E5:2 C#5:1 | D5:5 -:1`,
            'D D G A D G A D',
        ),
        answer: read(
            `A5:2 F#5:1 D5:2 F#5:1 | G5:2 E5:1 B4:3 | F#5:2 D5:1 A4:2 D5:1 | E5:1 D5:1 E5:1 C#5:3 |
             A5:2 F#5:1 D5:2 F#5:1 | G5:1 A5:1 B5:1 G5:2 E5:1 | F#5:1 E5:1 D5:1 E5:1 D5:1 C#5:1 | D5:5 -:1`,
            'D Em D A D G D+A D',
        ),
    },
}

/** Two animals looking at each other across some grass. */
export const STAREDOWN: Tune = {
    beatsPerBar: 4,
    home: 74,
    parts: {
        ask: read(
            `D5:1.5 E5:.5 F5:1 D5:1 | E5:1.5 C5:.5 G4:2 | A4:.5 D5:.5 F5:1 A5:1.5 G5:.5 | E5:3 -:1 |
             F5:1.5 G5:.5 F5:1 D5:1 | E5:1.5 F5:.5 E5:1 C5:1 | D5:1 C5:.5 Bb4:.5 A4:1 C#5:1 | D5:3 -:1`,
            'Dm C Dm Am Bb C Gm+A Dm',
        ),
        answer: read(
            `A5:1 A5:.5 G5:.5 F5:1 G5:1 | E5:1 E5:.5 D5:.5 C5:2 | F5:1 F5:.5 E5:.5 D5:1 E5:1 | C#5:3 -:1 |
             D5:.5 E5:.5 F5:1 Bb5:1.5 A5:.5 | G5:1 E5:1 C5:1 E5:1 | F5:.5 E5:.5 D5:1 C#5:1 E5:1 | D5:3 -:1`,
            'F C Dm A Bb C Dm+A Dm',
        ),
    },
}
