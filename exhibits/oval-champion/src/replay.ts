import { WEIGHTS, createCar, createThought, toStart } from '@cutaway/sim'
import type { Track } from '@cutaway/sim'

import { EXAM_S, driveOne, finished, stepsIn } from './technique.ts'

/** How long the end of a drive stands before it begins again, in steps: a second and a half. */
const PAUSE_STEPS = 90

/**
 * The champion on one exam road, at the speed it really drives, again and again. The exam itself runs as fast as the
 * crowd learns, which is a fifth of a second for a champion that wrecks at once: too fast to see why.
 */
export class Replay {
    readonly car = createCar()
    readonly thought = createThought()
    /** The champion as it was when this drive began: the crowd goes on learning meanwhile. */
    readonly weights = new Float32Array(WEIGHTS)
    /** Which exam road, or -1. */
    road = -1
    #ended = 0
    #taken = 0

    /** The drive is over: it wrecked, it got round, or its time was up, as in the exam. */
    get over(): boolean {
        return this.#ended > 0
    }

    #begin(track: Track, crowd: Float32Array): void {
        for (let i = 0; i < WEIGHTS; i++) {
            this.weights[i] = crowd[i] ?? 0
        }
        toStart(this.car, track, 0)
        this.#ended = 0
        this.#taken = 0
    }

    /** One step. `crowd` holds every driver's numbers, the champion's first. */
    step(road: number, track: Track, crowd: Float32Array): void {
        if (road !== this.road || this.#ended > PAUSE_STEPS) {
            this.road = road
            this.#begin(track, crowd)
        }
        const timeIsUp = this.#taken >= stepsIn(EXAM_S)
        if (!timeIsUp && !this.car.crashed && !finished(track, this.car)) {
            driveOne(track, this.car, this.weights, 0, this.thought)
            this.#taken += 1
        }
        if (timeIsUp || this.car.crashed || finished(track, this.car)) {
            this.#ended += 1
        }
    }

    stop(): void {
        this.road = -1
        this.#ended = 0
    }
}
