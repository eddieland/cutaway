import { RingBuffer } from './ring.ts'

/**
 * Frame-budget meter. Feed it one duration per frame; it answers "how are we doing against
 * the budget" without allocating. It never reads a clock itself.
 */
export class FrameMeter {
    readonly budgetMs: number
    readonly history: RingBuffer
    /** Frames over budget since the last reset. */
    overBudgetFrames = 0
    totalFrames = 0
    /** Exponential moving average, which is what the resolution governor steers by. */
    smoothedMs = 0

    constructor(budgetMs = 1000 / 60, capacity = 240) {
        this.budgetMs = budgetMs
        this.history = new RingBuffer(capacity)
    }

    push(frameMs: number): void {
        this.history.push(frameMs)
        this.totalFrames += 1
        if (frameMs > this.budgetMs) {
            this.overBudgetFrames += 1
        }
        this.smoothedMs = this.totalFrames === 1 ? frameMs : this.smoothedMs * 0.9 + frameMs * 0.1
    }

    averageMs(): number {
        const n = this.history.length
        if (n === 0) {
            return 0
        }
        let sum = 0
        for (let i = 0; i < n; i++) {
            sum += this.history.recent(i)
        }
        return sum / n
    }

    maxMs(): number {
        let max = 0
        for (let i = 0; i < this.history.length; i++) {
            max = Math.max(max, this.history.recent(i))
        }
        return max
    }

    reset(): void {
        this.history.clear()
        this.overBudgetFrames = 0
        this.totalFrames = 0
        this.smoothedMs = 0
    }
}
