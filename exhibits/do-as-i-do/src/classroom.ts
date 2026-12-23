/**
 * What happens around the learning: your lap is written down as examples, lessons are taken from it, and a crowd of
 * copies is let loose. No drawing and no page in here, so that all of it can be tested.
 */
import type { Rng } from '@cutaway/core'
import {
    INPUTS,
    STEP_S,
    createCar,
    createThought,
    drive,
    lookAheadM,
    putOnLine,
    roomAt,
    sense,
    steerTowards,
    think,
    toStart,
} from '@cutaway/sim'
import type { Car, Track } from '@cutaway/sim'

import { EXAMPLE, blame, createLearner, nudge } from './technique.ts'
import type { Learner } from './technique.ts'

/** Examples kept: about five laps. When it is full the oldest goes. */
export const MOST_EXAMPLES = 4096
/** One example is written down every so many steps: neighbors are nearly the same. */
const WRITE_EVERY = 3
/** Examples in one lesson, and how far each lesson moves the weights. */
const LESSON = 64
const PACE = 0.003
/** The end of a lap that ended in a crash is not something to copy. */
const FORGET_BEFORE_CRASH = 20
/** How far off your line a made-up slip is, at most: meters to the side, and radians. */
const SLIP_M = 4
const SLIP_TURN = 0.8
/**
 * And the pedal comes up by this much, the further off and the harder the steering. Without it the copies steer back
 * at full speed and overshoot: in the fourth round at most 30 of 100 last, and with it 98 to 100 (seeds 1 to 30).
 */
const SLIP_EASE = 0.5
/** A round for the copies, in seconds on the road. */
export const ROUND_S = 12

export const COPIES = 100

export class Classroom {
    track: Track
    readonly you = createCar()
    readonly copies: Car[] = Array.from({ length: COPIES }, createCar)
    readonly watched: Car
    readonly thought = createThought()
    learner: Learner
    /** The road the examples come from: on another one your line means nothing. */
    taughtOn: Track
    examples = 0
    /** The average mistake on examples of your own driving, squared, over the last few lessons. */
    mistake = 0
    /** Whose weights the crowd drives with: null for your copies, or a driver trained somewhere else. */
    guest: Float32Array | null = null
    onRoad = 0
    /** Copies that lasted the whole of the last round. */
    lasted = 0
    rounds = 0
    /** Where the last few made-up slips were, and where each was told to steer: four numbers each, for drawing. */
    readonly slips = new Float32Array(4 * 24)
    slipsMade = 0
    /** Where you were at each example: x, z, heading, speed. */
    readonly line = new Float32Array(MOST_EXAMPLES * 4)
    readonly #examples = new Float32Array(MOST_EXAMPLES * EXAMPLE)
    readonly #slip = new Float32Array(EXAMPLE)
    readonly #ghost = createCar()
    readonly #rng: Rng
    readonly #seed: number
    #next = 0
    #sinceWritten = 0
    #roundSteps = 0

    constructor(track: Track, seed: number, rng: Rng) {
        this.track = track
        this.taughtOn = track
        this.#seed = seed
        this.#rng = rng
        this.learner = createLearner(seed)
        this.watched = this.copies[0] ?? createCar()
        toStart(this.you, track, 0)
    }

    /** A blank page and a new student. */
    forget(): void {
        this.learner = createLearner(this.#seed)
        this.examples = 0
        this.#next = 0
        this.mistake = 0
        this.rounds = 0
        this.lasted = 0
        this.slipsMade = 0
        this.taughtOn = this.track
        toStart(this.you, this.track, 0)
    }

    /** Take the wheel: on the start line, whatever you did before. What you showed it stays. */
    sitDown(): void {
        if (this.track !== this.taughtOn) {
            this.forget()
        }
        toStart(this.you, this.track, 0)
    }

    /** One step at the wheel. True when a lap is finished. */
    driveYou(steer: number, pedal: number): boolean {
        const { you, track } = this
        if (this.#sinceWritten === 0) {
            this.#write(steer, pedal)
        }
        this.#sinceWritten = (this.#sinceWritten + 1) % WRITE_EVERY
        drive(track, you, steer, pedal)
        if (you.crashed) {
            const { alongM, gainedM } = you
            this.examples = Math.max(0, this.examples - FORGET_BEFORE_CRASH)
            this.#next = (this.#next + MOST_EXAMPLES - FORGET_BEFORE_CRASH) % MOST_EXAMPLES
            // Back on the road a little before the place, standing.
            putOnLine(you, track, (alongM - 8 + track.lengthM) % track.lengthM, 0, 0, 0)
            you.gainedM = gainedM - 8
        }
        return you.gainedM >= track.lengthM
    }

    /** Write down what the car senses now, and what you are doing about it. */
    #write(steer: number, pedal: number): void {
        const { you, thought } = this
        sense(this.track, you, thought.senses)
        const at = this.#next * EXAMPLE
        this.#examples.set(thought.senses, at)
        this.#examples[at + INPUTS] = steer
        this.#examples[at + INPUTS + 1] = pedal
        this.line[this.#next * 4] = you.x
        this.line[this.#next * 4 + 1] = you.z
        this.line[this.#next * 4 + 2] = you.heading
        this.line[this.#next * 4 + 3] = you.speed
        this.#next = (this.#next + 1) % MOST_EXAMPLES
        this.examples = Math.min(MOST_EXAMPLES, this.examples + 1)
    }

    /** The place in memory of a random example of yours. */
    #pick(): number {
        return (this.#next - 1 - this.#rng.int(this.examples) + MOST_EXAMPLES) % MOST_EXAMPLES
    }

    /**
     * An example nobody drove: the car somewhere beside your line, pointing a little wrong, and the right thing to do
     * there, which is to ease off and steer back to your line. That is what your perfect lap could never show.
     */
    #makeSlip(): boolean {
        const { line, taughtOn } = this
        const ghost = this.#ghost
        const i = this.#pick()
        const heading = line[i * 4 + 2] ?? 0
        const side = (this.#rng.next() * 2 - 1) * SLIP_M
        ghost.x = (line[i * 4] ?? 0) - Math.sin(heading) * side
        ghost.z = (line[i * 4 + 1] ?? 0) + Math.cos(heading) * side
        ghost.heading = heading + (this.#rng.next() * 2 - 1) * SLIP_TURN
        ghost.speed = line[i * 4 + 3] ?? 0
        if (roomAt(taughtOn, ghost.x, ghost.z) < 0.4) {
            return false
        }
        // Follow your line forward from there until it is far enough ahead to steer for.
        const farM = lookAheadM(ghost.speed)
        let aim = i
        for (let k = 0; k < 40; k++) {
            const next = (aim + 1) % MOST_EXAMPLES
            const stepM = Math.hypot(
                (line[next * 4] ?? 0) - (line[aim * 4] ?? 0),
                (line[next * 4 + 1] ?? 0) - (line[aim * 4 + 1] ?? 0),
            )
            // The newest example, or a jump: the end of this piece of driving.
            if (next === this.#next || stepM > 4) {
                return false
            }
            aim = next
            if (Math.hypot((line[aim * 4] ?? 0) - ghost.x, (line[aim * 4 + 1] ?? 0) - ghost.z) > farM) {
                break
            }
        }
        const slip = this.#slip
        const aimX = line[aim * 4] ?? 0
        const aimZ = line[aim * 4 + 1] ?? 0
        sense(taughtOn, ghost, this.thought.senses)
        slip.set(this.thought.senses)
        const steer = steerTowards(ghost, aimX, aimZ)
        slip[INPUTS] = steer
        const off = Math.abs(side) / SLIP_M + Math.abs(steer)
        slip[INPUTS + 1] = Math.max(-1, (this.#examples[i * EXAMPLE + INPUTS + 1] ?? 0) - SLIP_EASE * off)
        const shown = (this.slipsMade % (this.slips.length / 4)) * 4
        this.slips[shown] = ghost.x
        this.slips[shown + 1] = ghost.z
        this.slips[shown + 2] = aimX
        this.slips[shown + 3] = aimZ
        this.slipsMade += 1
        return true
    }

    /** Lessons: a handful of examples each, and after each one a nudge. With `slips`, every second example is one. */
    teach(lessons: number, slips: boolean): void {
        if (this.examples < LESSON) {
            return
        }
        const { learner } = this
        for (let n = 0; n < lessons; n++) {
            let wrong = 0
            let yours = 0
            for (let e = 0; e < LESSON; e++) {
                if (slips && e % 2 === 1 && this.#makeSlip()) {
                    blame(learner, this.#slip, 0)
                } else {
                    wrong += blame(learner, this.#examples, this.#pick() * EXAMPLE)
                    yours += 1
                }
            }
            nudge(learner, LESSON, PACE)
            const now = wrong / Math.max(1, yours)
            this.mistake = this.mistake === 0 ? now : this.mistake + (now - this.mistake) * 0.02
        }
    }

    /**
     * A new round: the copies are spread round the track and each is knocked off the line, up to `knockM` to the
     * side and turned a little with it. Copy 0, the one you watch, starts clean from the start line.
     */
    newRound(knockM: number): void {
        const { track, line } = this
        const known = this.examples > 0 && track === this.taughtOn
        for (const [i, copy] of this.copies.entries()) {
            if (i === 0) {
                toStart(copy, track, 0)
                continue
            }
            const side = (this.#rng.next() * 2 - 1) * knockM
            const turn = (this.#rng.next() * 2 - 1) * knockM * 0.17
            if (known) {
                const at = this.#pick()
                const heading = line[at * 4 + 2] ?? 0
                toStart(copy, track, 0)
                copy.x = (line[at * 4] ?? 0) - Math.sin(heading) * side
                copy.z = (line[at * 4 + 1] ?? 0) + Math.cos(heading) * side
                copy.heading = heading + turn
                copy.speed = line[at * 4 + 3] ?? 0
            }
            // Knocked right off the road, or on a road you never drove: knocked off its middle instead.
            if (!known || roomAt(track, copy.x, copy.z) < 0.4) {
                const alongM = this.#rng.next() * track.lengthM
                putOnLine(copy, track, alongM, side, turn, 8)
                if (roomAt(track, copy.x, copy.z) < 0.4) {
                    putOnLine(copy, track, alongM, 0, turn, 8)
                }
            }
        }
        this.onRoad = COPIES
        this.#roundSteps = 0
    }

    get crowdWeights(): Float32Array {
        return this.guest ?? this.learner.weights
    }

    /** One step for every copy, all with the same network, as it is at this moment. */
    stepCopies(knockM: number): void {
        const { track, thought } = this
        const weights = this.crowdWeights
        let onRoad = 0
        for (const copy of this.copies) {
            if (!copy.crashed) {
                sense(track, copy, thought.senses)
                think(weights, 0, thought)
                drive(track, copy, thought.action[0] ?? 0, thought.action[1] ?? 0)
            }
            onRoad += copy.crashed ? 0 : 1
        }
        this.onRoad = onRoad
        this.#roundSteps += 1
        if (this.#roundSteps * STEP_S >= ROUND_S || onRoad === 0) {
            this.lasted = onRoad
            this.rounds += 1
            this.newRound(knockM)
        }
    }

    /** A new road under the same student. Your line stays where you drove it. */
    changeRoad(track: Track, knockM: number): void {
        this.track = track
        toStart(this.you, track, 0)
        this.rounds = 0
        this.lasted = 0
        this.newRound(knockM)
    }
}
