/**
 * E8.3 The Oval Champion: a perfect score that means nothing.
 *
 * The drivers and the learning rule are E8.1's, unchanged (`packages/sim/src/breeding.ts`). This page is about the two
 * things that surround any learner, whatever it is and however it learns:
 *
 *   practice   the roads it learns from. Its score there is what the learning rule pushes up, and nothing else.
 *   exam       roads it never practiced on. Nothing is learned here: the exam only asks what was learned.
 *
 * A driver bred on an oval gets full marks for practice, because an oval only ever asks it to turn one way. It has not
 * learned to drive. It has learned the oval, which is called overfitting, and no practice score can tell the two apart:
 * only roads it has never seen can. (It did not memorize the oval, as a larger network might. Its practice was all of
 * one kind, and it fits that kind and no other.) The cure on this page is not a bigger network or a cleverer rule.
 * It is more kinds of road to practice on.
 */
import { LINE_POINTS, STEP_S, drive, sense, think } from '@cutaway/sim'
import type { Car, Thought, Track } from '@cutaway/sim'

/** Full marks for a road: one whole lap. */
export const FULL_MARKS = 1000
/** An exam road not finished in this time is failed: creeping round is not driving. */
export const EXAM_S = 30

/** One step of one driver on one road: sense, think, drive. */
export function driveOne(track: Track, car: Car, weights: Float32Array, driver: number, thought: Thought): void {
    sense(track, car, thought.senses)
    think(weights, driver, thought)
    drive(track, car, thought.action[0] ?? 0, thought.action[1] ?? 0)
}

/** Once round is all there is to do on a road. */
export function finished(track: Track, car: Car): boolean {
    return car.gainedM >= track.lengthM
}

/**
 * A driver's marks for one road: the part of a lap it managed. More than a lap earns no more, so a fast road cannot
 * make up for a road it fell off, and the only way to the top is to get round every one.
 */
export function marks(track: Track, car: Car): number {
    return Math.floor(Math.min(1, Math.max(0, car.gainedM / track.lengthM)) * FULL_MARKS)
}

/** A bend tighter than this radius, in meters, that turns the road by at least this much, in radians, counts as one. */
const BEND_RADIUS_M = 45
const BEND_TURN = 0.45

/**
 * What a road has to teach, as far as steering goes: how many bends to the left, and how many to the right, as the
 * driver meets them. An oval has none to one side, whoever drives it and however often.
 */
export function countBends(track: Track): { left: number; right: number } {
    const { line } = track
    const stepM = track.lengthM / LINE_POINTS
    const heading = (i: number): number => {
        const a = (i % LINE_POINTS) * 2
        const b = ((i + 3) % LINE_POINTS) * 2
        return Math.atan2((line[b + 1] ?? 0) - (line[a + 1] ?? 0), (line[b] ?? 0) - (line[a] ?? 0))
    }
    const turnAt = (i: number): number => {
        const turn = heading(i + 1) - heading(i)
        return Math.atan2(Math.sin(turn), Math.cos(turn))
    }
    /** Which way the road bends here: -1 left, 1 right, 0 as good as straight. */
    const sideAt = (i: number): number => (Math.abs(turnAt(i)) * BEND_RADIUS_M < stepM ? 0 : Math.sign(turnAt(i)))
    // Start where one stretch gives way to another, so that no bend is cut in two by the start line.
    let first = 0
    while (first < LINE_POINTS && sideAt(first) === sideAt(first + LINE_POINTS - 1)) {
        first += 1
    }
    const bends = { left: 0, right: 0 }
    let turned = 0
    for (let n = 0; n < LINE_POINTS; n++) {
        const i = first + n
        const side = sideAt(i)
        turned += side === 0 ? 0 : turnAt(i)
        if (n === LINE_POINTS - 1 || sideAt(i + 1) !== side) {
            if (Math.abs(turned) > BEND_TURN) {
                bends[turned < 0 ? 'left' : 'right'] += 1
            }
            turned = 0
        }
    }
    return bends
}

/** Steps in a number of seconds. */
export function stepsIn(seconds: number): number {
    return Math.round(seconds / STEP_S)
}
