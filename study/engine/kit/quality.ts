// Realgameplay kit/quality, reduced to pixels. If a 30 Hz cap survives every cut, give the pixels back.
const ratios = [1.5, 1.25, 1] as const
export class Quality {
    private level = 0
    private skip = 40
    private samples = new Float64Array(50)
    private count = 0
    private limit = 21
    private costs = new Float64Array(ratios.length)
    get ratio() {
        return ratios[this.level] ?? 1
    }
    sample(ms: number) {
        if (ms <= 0 || ms > 400) {
            return false
        }
        if (this.skip > 0) {
            this.skip--
            return false
        }
        this.samples[this.count++] = ms
        if (this.count < this.samples.length) {
            return false
        }
        this.count = 0
        // oxlint-disable-next-line unicorn/no-array-sort -- reuse the sample buffer during play.
        const median = this.samples.sort()[25] ?? 0
        if (median < this.limit) {
            return false
        }
        const was = this.level
        this.costs[was] = median
        if (this.level < ratios.length - 1) {
            this.level++
        } else {
            this.level = this.costs.findIndex((cost) => cost < median * 1.1)
            this.limit = median * 1.25
        }
        this.skip = 30
        return this.level !== was
    }
}
