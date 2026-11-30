/**
 * Fixed-step clock. Simulation advances in whole steps of `stepS`; rendering happens once per
 * display frame. Real time only ever enters through `beginFrame`, so a run is repeatable.
 */
export class FixedClock {
    readonly stepS: number
    /** Simulated seconds since the start. Always `tick * stepS`. */
    timeS = 0
    tick = 0
    paused = false
    /** 1 is real time, 0.25 is quarter speed. */
    scale = 1
    /** Caps the catch-up after a stall so one slow frame cannot snowball into many. */
    maxStepsPerFrame = 4

    #accumulatorS = 0
    #pendingSingleSteps = 0

    constructor(stepS = 1 / 60) {
        this.stepS = stepS
    }

    /** Returns how many fixed steps to run this frame. Call `step()` once for each. */
    beginFrame(realDtS: number): number {
        if (this.paused) {
            const single = this.#pendingSingleSteps
            this.#pendingSingleSteps = 0
            this.#accumulatorS = 0
            return single
        }
        this.#pendingSingleSteps = 0
        this.#accumulatorS += Math.max(0, realDtS) * this.scale
        let steps = Math.floor(this.#accumulatorS / this.stepS + 1e-9)
        if (steps > this.maxStepsPerFrame) {
            steps = this.maxStepsPerFrame
            this.#accumulatorS = 0
        } else {
            this.#accumulatorS -= steps * this.stepS
        }
        return steps
    }

    /** Advance simulated time by exactly one step. */
    step(): void {
        this.tick += 1
        this.timeS = this.tick * this.stepS
    }

    /** While paused, run exactly one step on the next frame. */
    requestSingleStep(): void {
        this.#pendingSingleSteps += 1
    }

    reset(): void {
        this.tick = 0
        this.timeS = 0
        this.#accumulatorS = 0
        this.#pendingSingleSteps = 0
    }
}
