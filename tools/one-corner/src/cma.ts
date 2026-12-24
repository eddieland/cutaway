/** CMA-ES, the plain version: a cloud of guesses that learns its own shape. Seeded, so a run can be repeated. */
import type { Rng } from '../../../packages/core/src/rng.ts'

function gauss(rng: Rng): number {
    return Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next())
}

function get(m: readonly Float64Array[], i: number, j: number): number {
    return m[i]?.[j] ?? 0
}

function put(m: readonly Float64Array[], i: number, j: number, value: number): void {
    const row = m[i]
    if (row !== undefined) {
        row[j] = value
    }
}

/** Eigenvectors (columns) and values of a symmetric matrix, by Jacobi rotations. */
function eigen(source: readonly Float64Array[]): { vectors: Float64Array[]; values: Float64Array } {
    const n = source.length
    const a = source.map((row) => Float64Array.from(row))
    const v = a.map((_, i) => Float64Array.from({ length: n }, (__, j) => (i === j ? 1 : 0)))
    for (let sweep = 0; sweep < 30; sweep++) {
        let rest = 0
        for (let p = 0; p < n; p++) {
            for (let q = p + 1; q < n; q++) {
                const apq = get(a, p, q)
                rest += apq * apq
                if (Math.abs(apq) < 1e-14) {
                    continue
                }
                const theta = (get(a, q, q) - get(a, p, p)) / (2 * apq)
                const t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1))
                const c = 1 / Math.sqrt(t * t + 1)
                const s = t * c
                for (let k = 0; k < n; k++) {
                    const akp = get(a, k, p)
                    const akq = get(a, k, q)
                    put(a, k, p, c * akp - s * akq)
                    put(a, k, q, s * akp + c * akq)
                }
                for (let k = 0; k < n; k++) {
                    const apk = get(a, p, k)
                    const aqk = get(a, q, k)
                    put(a, p, k, c * apk - s * aqk)
                    put(a, q, k, s * apk + c * aqk)
                    const vkp = get(v, k, p)
                    const vkq = get(v, k, q)
                    put(v, k, p, c * vkp - s * vkq)
                    put(v, k, q, s * vkp + c * vkq)
                }
            }
        }
        if (rest < 1e-18) {
            break
        }
    }
    return { vectors: v, values: Float64Array.from({ length: n }, (_, i) => Math.max(1e-16, get(a, i, i))) }
}

export function minimize(
    cost: (x: Float64Array) => number,
    start: Float64Array,
    spread: number,
    generations: number,
    rng: Rng,
    crowd = 0,
): { best: Float64Array; cost: number } {
    const n = start.length
    const lambda = crowd > 0 ? crowd : 4 + Math.floor(3 * Math.log(n)) * 2
    const mu = Math.floor(lambda / 2)
    const raw = Array.from({ length: mu }, (_, i) => Math.log(mu + 0.5) - Math.log(i + 1))
    const rawSum = raw.reduce((a, b) => a + b, 0)
    const w = raw.map((value) => value / rawSum)
    const muEff = 1 / w.reduce((a, b) => a + b * b, 0)
    const cc = (4 + muEff / n) / (n + 4 + (2 * muEff) / n)
    const cs = (muEff + 2) / (n + muEff + 5)
    const c1 = 2 / ((n + 1.3) ** 2 + muEff)
    const cmu = Math.min(1 - c1, (2 * (muEff - 2 + 1 / muEff)) / ((n + 2) ** 2 + muEff))
    const damps = 1 + 2 * Math.max(0, Math.sqrt((muEff - 1) / (n + 1)) - 1) + cs
    const chi = Math.sqrt(n) * (1 - 1 / (4 * n) + 1 / (21 * n * n))
    const mean = Float64Array.from(start)
    let sigma = spread
    const pc = new Float64Array(n)
    const ps = new Float64Array(n)
    const cov = Array.from({ length: n }, (_, i) => Float64Array.from({ length: n }, (__, j) => (i === j ? 1 : 0)))
    let { vectors, values } = eigen(cov)
    let best = Float64Array.from(start)
    let bestCost = cost(best)
    for (let g = 0; g < generations; g++) {
        // oxlint-disable-next-line no-loop-func -- called at once, inside this turn of the loop
        const tries = Array.from({ length: lambda }, () => {
            const z = Float64Array.from({ length: n }, () => gauss(rng))
            const y = Float64Array.from({ length: n }, (_, i) => {
                let sum = 0
                for (let k = 0; k < n; k++) {
                    sum += (vectors[i]?.[k] ?? 0) * Math.sqrt(values[k] ?? 0) * (z[k] ?? 0)
                }
                return sum
            })
            const x = Float64Array.from(mean, (m, i) => m + sigma * (y[i] ?? 0))
            return { x, y, cost: cost(x) }
        }).toSorted((a, b) => a.cost - b.cost)
        const first = tries[0]
        if (first !== undefined && first.cost < bestCost) {
            bestCost = first.cost
            best = first.x
        }
        const yw = new Float64Array(n)
        for (let k = 0; k < mu; k++) {
            for (let i = 0; i < n; i++) {
                yw[i] = (yw[i] ?? 0) + (w[k] ?? 0) * (tries[k]?.y[i] ?? 0)
            }
        }
        for (let i = 0; i < n; i++) {
            mean[i] = (mean[i] ?? 0) + sigma * (yw[i] ?? 0)
        }
        // Whiten the step to see whether the walk goes anywhere.
        const back = new Float64Array(n)
        for (let k = 0; k < n; k++) {
            let along = 0
            for (let i = 0; i < n; i++) {
                along += (vectors[i]?.[k] ?? 0) * (yw[i] ?? 0)
            }
            along /= Math.sqrt(values[k] ?? 1)
            for (let i = 0; i < n; i++) {
                back[i] = (back[i] ?? 0) + (vectors[i]?.[k] ?? 0) * along
            }
        }
        let length = 0
        for (let i = 0; i < n; i++) {
            ps[i] = (1 - cs) * (ps[i] ?? 0) + Math.sqrt(cs * (2 - cs) * muEff) * (back[i] ?? 0)
            length += (ps[i] ?? 0) ** 2
        }
        length = Math.sqrt(length)
        const going = length / Math.sqrt(1 - (1 - cs) ** (2 * (g + 1))) / chi < 1.4 + 2 / (n + 1) ? 1 : 0
        for (let i = 0; i < n; i++) {
            pc[i] = (1 - cc) * (pc[i] ?? 0) + going * Math.sqrt(cc * (2 - cc) * muEff) * (yw[i] ?? 0)
        }
        for (let i = 0; i < n; i++) {
            const row = cov[i]
            if (row === undefined) {
                continue
            }
            for (let j = 0; j < n; j++) {
                let rank = 0
                for (let k = 0; k < mu; k++) {
                    rank += (w[k] ?? 0) * (tries[k]?.y[i] ?? 0) * (tries[k]?.y[j] ?? 0)
                }
                row[j] = (1 - c1 - cmu) * (row[j] ?? 0) + c1 * (pc[i] ?? 0) * (pc[j] ?? 0) + cmu * rank
            }
        }
        sigma *= Math.exp((cs / damps) * (length / chi - 1))
        if (g % 4 === 0) {
            ;({ vectors, values } = eigen(cov))
        }
    }
    return { best, cost: bestCost }
}
