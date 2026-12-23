import {
    WEIGHTS,
    breed,
    champion,
    createCar,
    createCrowd,
    createThought,
    decodeCorners,
    firstGeneration,
    layTrack,
    startSideM,
    toStart,
} from '@cutaway/sim'
import type { Car, Crowd, Track } from '@cutaway/sim'

import { EXAM_S, FULL_MARKS, driveOne, finished, marks, stepsIn } from './technique.ts'

export { EXAM_ROADS, PRACTICE_ROADS } from './roads.ts'

/** The road the lesson opens on: an oval, clockwise, so every bend on it is to the right. */
export const OVAL_CORNERS: readonly number[] = Array.from({ length: 40 }, (_, i) => {
    const angle = (Math.floor(i / 2) / 20) * Math.PI * 2
    return i % 2 === 0 ? Math.cos(angle) * 43 : Math.sin(angle) * 27
})

/** Roads as text, laid. */
export function roadsFrom(texts: readonly string[]): Track[] {
    return texts.map((text) => layTrack(decodeCorners(text) ?? OVAL_CORNERS))
}

/**
 * The driving one update is worth, in steps of one car, and the most steps a car takes in it. A third more than E8.1's
 * script. With only as much as E8.1's, a crowd on four roads took half as long again to learn.
 */
export const CAR_STEPS = 1536
export const MOST_STEPS = 8

/** Fewer learn far worse: 48, twelve generations after leaving the oval, passed 10 to 19 of 24 new roads. */
export const DRIVERS = 192
/** The most practice roads a crowd is on at once: every driver drives each of them. */
export const MOST_ROADS = 4
/** A generation's time to practice, in seconds: short while they crash at once, then long enough for a lap. */
const FIRST_S = 7
const MORE_S = 1.5
const LONGEST_S = 24
/** How much a child differs from its parent. */
const CHANGE = 0.2

export type Verdict = 'none' | 'passed' | 'failed'

/**
 * A crowd that practices, and its champion, that sits the exam. Every generation the two go on side by side: all the
 * drivers on all the practice roads, and a copy of the last generation's champion on each exam road. When both are
 * over the crowd breeds. The exam's results are shown and never used: `breed` is not told of them.
 */
export class School {
    readonly examRoads: readonly Track[]
    practiceRoads: readonly Track[]
    generation = 0
    /** Every driver on every practice road: driver d on road r is car `d * practiceRoads.length + r`. */
    readonly practiceCars: readonly Car[]
    readonly examCars: readonly Car[]
    /** The last verdict on each exam road. It stands until the next champion has had its turn there. */
    readonly verdicts: Verdict[]
    /** What the last champion scored in practice, from 0 to 1. */
    practiceScore = 0
    /** The champion's thinking, for a screen to show. */
    readonly thought = createThought()
    readonly #seed: number
    #crowd: Crowd = createCrowd(DRIVERS)
    #next: Crowd = createCrowd(DRIVERS)
    #taken = 0
    #practicing = 0
    #examining = 0

    constructor(seed: number, practiceRoads: readonly Track[], examRoads: readonly Track[]) {
        this.#seed = seed
        this.practiceRoads = practiceRoads
        this.examRoads = examRoads
        this.practiceCars = Array.from({ length: DRIVERS * MOST_ROADS }, createCar)
        this.examCars = Array.from({ length: examRoads.length }, createCar)
        this.verdicts = examRoads.map(() => 'none')
        this.startOver()
    }

    /** Ninety numbers a driver. Driver 0 is the last generation's champion, unchanged. */
    get weights(): Float32Array {
        return this.#crowd.weights
    }

    get families(): Uint32Array {
        return this.#crowd.families
    }

    get passed(): number {
        let passed = 0
        for (const verdict of this.verdicts) {
            passed += verdict === 'passed' ? 1 : 0
        }
        return passed
    }

    /** Practice cars in use: the drivers, times the roads each of them drives. */
    get practiceCount(): number {
        return DRIVERS * this.practiceRoads.length
    }

    /** Throw everything learned away. */
    startOver(): void {
        this.generation = 0
        this.practiceScore = 0
        this.verdicts.fill('none')
        firstGeneration(this.#seed, this.#crowd)
        this.#lineUp()
    }

    /** The same drivers, on other roads from now on. What they learned stays. */
    practiceOn(roads: readonly Track[]): void {
        this.practiceRoads = roads
        this.practiceScore = 0
        this.#lineUp()
    }

    #lineUp(): void {
        const roads = this.practiceRoads
        for (let i = 0; i < this.practiceCount; i++) {
            const car = this.practiceCars[i]
            const track = roads[i % roads.length]
            if (car !== undefined && track !== undefined) {
                toStart(car, track, startSideM(this.#seed, this.generation, Math.floor(i / roads.length)))
            }
        }
        for (let i = 0; i < this.examCars.length; i++) {
            const car = this.examCars[i]
            const track = this.examRoads[i]
            if (car !== undefined && track !== undefined) {
                toStart(car, track, 0)
            }
        }
        this.#taken = 0
        this.#practicing = this.practiceCount
        this.#examining = this.examCars.length
    }

    /**
     * One update's worth of driving. The work is what is fixed, `carSteps`, not the time: when most of the crowd has
     * crashed the rest drive faster, up to `mostSteps` a car. It is a count and not a clock, so the same seed gives the
     * same history on a slow phone.
     */
    advance(carSteps: number, mostSteps: number): void {
        const driving = Math.max(1, this.#practicing + this.#examining)
        const steps = Math.min(mostSteps, Math.max(1, Math.floor(carSteps / driving)))
        const practiceLeft = stepsIn(Math.min(LONGEST_S, FIRST_S + MORE_S * this.generation)) - this.#taken
        const examLeft = stepsIn(EXAM_S) - this.#taken
        this.#practice(Math.min(steps, practiceLeft))
        this.#exam(Math.min(steps, examLeft))
        this.#taken += steps
        if (steps >= practiceLeft) {
            this.#practicing = 0
        }
        if (steps >= examLeft && this.#examining > 0) {
            this.#timeIsUp()
        }
        if (this.#practicing === 0 && this.#examining === 0) {
            this.#breed()
        }
    }

    #practice(steps: number): void {
        const roads = this.practiceRoads
        if (this.#practicing === 0) {
            return
        }
        let practicing = 0
        for (let i = 0; i < this.practiceCount; i++) {
            const car = this.practiceCars[i]
            const track = roads[i % roads.length]
            if (car === undefined || track === undefined) {
                continue
            }
            const driver = Math.floor(i / roads.length)
            for (let s = 0; s < steps && !car.crashed && !finished(track, car); s++) {
                driveOne(track, car, this.#crowd.weights, driver * WEIGHTS, this.thought)
            }
            practicing += car.crashed || finished(track, car) ? 0 : 1
        }
        this.#practicing = practicing
    }

    #exam(steps: number): void {
        let examining = 0
        for (let i = 0; i < this.examCars.length; i++) {
            const car = this.examCars[i]
            const track = this.examRoads[i]
            if (car === undefined || track === undefined) {
                continue
            }
            for (let s = 0; s < steps && !car.crashed && !finished(track, car); s++) {
                driveOne(track, car, this.#crowd.weights, 0, this.thought)
            }
            if (finished(track, car)) {
                this.verdicts[i] = 'passed'
            } else if (car.crashed) {
                this.verdicts[i] = 'failed'
            } else {
                examining += 1
            }
        }
        this.#examining = examining
    }

    #timeIsUp(): void {
        for (let i = 0; i < this.examCars.length; i++) {
            const car = this.examCars[i]
            const track = this.examRoads[i]
            if (car !== undefined && track !== undefined && !car.crashed && !finished(track, car)) {
                this.verdicts[i] = 'failed'
            }
        }
        this.#examining = 0
    }

    #breed(): void {
        const roads = this.practiceRoads
        const { scores } = this.#crowd
        for (let driver = 0; driver < DRIVERS; driver++) {
            let sum = 0
            for (let r = 0; r < roads.length; r++) {
                const car = this.practiceCars[driver * roads.length + r]
                const track = roads[r]
                sum += car === undefined || track === undefined ? 0 : marks(track, car)
            }
            scores[driver] = sum
        }
        this.practiceScore = (scores[champion(this.#crowd)] ?? 0) / (roads.length * FULL_MARKS)
        this.generation += 1
        breed(this.#seed, this.generation, this.#crowd, CHANGE, true, this.#next)
        const spent = this.#crowd
        this.#crowd = this.#next
        this.#next = spent
        this.#lineUp()
    }
}
