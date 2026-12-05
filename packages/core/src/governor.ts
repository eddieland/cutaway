/**
 * Resolution governor: trades pixels for frame time. When frames run long it lowers the
 * device pixel ratio a notch; when they have been comfortable for a while it tries a notch
 * higher, and backs off for longer each time that attempt fails. E5.3 explains it on screen.
 *
 * Pure logic. Feed it one frame time per frame; it never reads a clock.
 */
export class ResolutionGovernor {
    /** The floor. An exhibit may move it (E5.3 lowers it below 1, so a plain screen has room to scale too). */
    minRatio: number
    readonly maxRatio: number
    readonly budgetMs: number
    ratio: number
    enabled = true

    #slowFrames = 0
    #calmFrames = 0
    #raiseAfterFrames = 180
    #justRaised = false

    constructor(maxRatio: number, budgetMs = 1000 / 60, minRatio = 1) {
        this.maxRatio = Math.max(minRatio, maxRatio)
        this.minRatio = minRatio
        this.budgetMs = budgetMs
        this.ratio = this.maxRatio
    }

    /** Returns true when `ratio` changed and the drawing buffer should be resized. */
    update(frameMs: number): boolean {
        if (!this.enabled) {
            return false
        }
        // 20% over budget is a dropped frame on a 60 Hz display, not timer jitter.
        if (frameMs > this.budgetMs * 1.2) {
            this.#slowFrames += 1
            this.#calmFrames = 0
        } else {
            this.#calmFrames += 1
            if (this.#slowFrames > 0) {
                this.#slowFrames -= 1
            }
        }

        if (this.#slowFrames >= 20 && this.ratio > this.minRatio) {
            this.ratio = Math.max(this.minRatio, this.ratio - 0.25)
            this.#slowFrames = 0
            this.#calmFrames = 0
            // A raise that immediately had to be undone means we are at the edge: wait longer.
            if (this.#justRaised) {
                this.#raiseAfterFrames = Math.min(this.#raiseAfterFrames * 2, 3600)
            }
            this.#justRaised = false
            return true
        }
        if (this.#calmFrames >= this.#raiseAfterFrames && this.ratio < this.maxRatio) {
            this.ratio = Math.min(this.maxRatio, this.ratio + 0.25)
            this.#calmFrames = 0
            this.#slowFrames = 0
            this.#justRaised = true
            return true
        }
        if (this.#calmFrames >= this.#raiseAfterFrames) {
            this.#justRaised = false
        }
        return false
    }
}
