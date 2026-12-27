import { FORWARD, JET, JUMP, LEFT, RIGHT, SKI } from '../core/move.ts'
import type { Input } from '../core/move.ts'
import type { Run } from '../core/run.ts'
import { steppingOf } from '../core/settings.ts'

/**
 * What there is to see in somebody else's hands, taken from the inputs of their run: which keys are held, how far the
 * view turned, and the one thing worth a word at this moment. No DOM, so that a test can watch a whole run.
 */
export interface Lesson {
    /** `fromMs` is the clock from which there is room for words. In the middle of a run nobody needs the first ones. */
    begin: (fromMs: number, inTheMiddle?: boolean) => void
    /** After every step they made. */
    after: (run: Run, input: Input) => void
    keys: () => number
    /** Degrees the view turned since this was last asked, to the left positive. */
    takeTurn: () => number
    note: () => Saying | null
}

/** `key` is the strafe key it is about, or 0. It stays what it was at that moment, whatever the hands do next. */
export interface Saying {
    note: Note
    key: number
}

/** The surf ones in the order a course brings them, then those on skis. words.ts says them. */
export type Note = 'press' | 'land' | 'bend' | 'glide' | 'jet'

/** Two strafe keys are one thumb: it is on the other one when it has stayed there this long. */
const STAYS_MS = 90
/** A tap is over in one step, which nobody would see. */
const LINGERS_MS = 200
const NOTE_MS = 4200
/** So far ahead of the edge a word about the flight has to come to be read in the air. */
const EDGE_AHEAD_S = 0.7
/** Less of a turn than this does not need a word. */
const BEND_LEFT = (18 * Math.PI) / 180
/** Slower than this it is no slope yet. */
const DOWNHILL = -60
const TAPPED = [FORWARD, JUMP, SKI, JET]

/** What is left of the ramp under the player: how far to its end, and how much it still turns. */
const restOfRamp = ({ course, lineIndex }: Run): { units: number; turn: number } => {
    const from = course.line[lineIndex]
    let last = from
    for (let i = lineIndex + 1; course.line[i]?.side === from?.side && course.line[i]?.section === from?.section; i += 1) {
        last = course.line[i]
    }
    return from === undefined || last === undefined
        ? { units: 0, turn: 0 }
        : { units: last.s - from.s, turn: Math.abs(last.heading - from.heading) }
}

const dueNow = (run: Run, keys: number, said: ReadonlySet<Note>): Saying | null => {
    const { mover, settings } = run
    const beside = run.course.line[run.lineIndex]
    if (run.phase !== 'running' || beside === undefined) {
        return null
    }
    if (settings.ski !== null) {
        const { y } = mover.velocity
        const note = y > 60 && (keys & JET) !== 0 ? 'jet' : y < DOWNHILL && mover.onGround && (keys & SKI) !== 0 ? 'glide' : null
        return note === null ? null : { note, key: 0 }
    }
    if (beside.side === 0) {
        return null
    }
    if (!said.has('press')) {
        const into = beside.side === 1 ? LEFT : RIGHT
        return mover.onRamp && (keys & (LEFT | RIGHT | FORWARD)) === into ? { note: 'press', key: into } : null
    }
    const { units, turn } = restOfRamp(run)
    const { x, z } = mover.velocity
    if (!said.has('land') && units < Math.hypot(x, z) * EDGE_AHEAD_S) {
        return { note: 'land', key: 0 }
    }
    return turn > BEND_LEFT && mover.onRamp ? { note: 'bend', key: 0 } : null
}

export const createLesson = (): Lesson => {
    let strafe = 0
    let wanted = 0
    let wantedMs = 0
    const left = new Map<number, number>()
    let yaw: number | null = null
    let turned = 0
    const said = new Set<Note>()
    let note: Saying | null = null
    let noteMs = 0
    let from = 0

    return {
        begin(fromMs, inTheMiddle = false) {
            strafe = 0
            wanted = 0
            wantedMs = 0
            left.clear()
            yaw = null
            turned = 0
            said.clear()
            if (inTheMiddle) {
                said.add('press')
            }
            note = null
            noteMs = 0
            from = fromMs
        },
        after(run, input) {
            const { wallMs } = steppingOf(run.settings)
            const side = input.keys & (LEFT | RIGHT)
            wantedMs = side === wanted ? wantedMs + wallMs : 0
            wanted = side
            strafe = wantedMs >= STAYS_MS ? wanted : strafe
            for (const bit of TAPPED) {
                left.set(bit, (input.keys & bit) === 0 ? (left.get(bit) ?? 0) - wallMs : LINGERS_MS)
            }
            // Put somewhere by a fall: nobody turned that.
            if (yaw !== null && run.placed === null) {
                turned += ((((input.yaw - yaw + 98_304) % 65_536) - 32_768) / 65_536) * 360
            }
            ;({ yaw } = input)

            noteMs += wallMs
            // After a fall it is about something that is no longer there.
            if (note !== null && (noteMs > NOTE_MS || run.news === 'fall')) {
                note = null
            }
            if (note === null && run.timeMs >= from) {
                const due = dueNow(run, input.keys, said)
                if (due !== null && !said.has(due.note)) {
                    note = due
                    noteMs = 0
                    said.add(due.note)
                }
            }
        },
        keys: () => TAPPED.reduce((keys, bit) => ((left.get(bit) ?? 0) > 0 ? keys | bit : keys), strafe),
        takeTurn() {
            const taken = turned
            turned = 0
            return taken
        },
        note: () => note,
    }
}
