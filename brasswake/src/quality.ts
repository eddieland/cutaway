export const levels = ['Low', 'Medium', 'High']
export class Quality {
    level = 1
    manual = -1
    elapsed = 0
    frames = 0
    late = 0
    sampling = true
    select(index: number) {
        this.manual = index
        this.level = index < 0 ? 1 : index
        this.sampling = index < 0
        this.elapsed = 0
        this.frames = 0
        this.late = 0
    }

    // Measure presented intervals, not the cost of enqueuing a GL command. Ignore background pauses.
    sample(ms: number) {
        if (this.manual >= 0 || ms <= 0 || ms >= 1000) {
            return
        }
        this.frames++
        this.elapsed += ms
        if (ms > 25) {
            this.late++
        }
        if (this.elapsed < (this.sampling ? 1800 : 1250)) {
            return
        }
        if (this.sampling) {
            const mean = this.elapsed / this.frames
            this.level = mean > 26 ? 0 : mean < 18.5 && this.late < this.frames * 0.08 ? 2 : 1
            this.sampling = false
        } else if (this.late > this.frames * 0.22 && this.late >= 3) {
            this.level = Math.max(0, this.level - 1)
        }
        this.frames = 0
        this.late = 0
        this.elapsed = 0
    }
}
