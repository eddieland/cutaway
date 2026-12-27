import { gainToDb } from './dsp.ts'

/** Nobody who works on these sounds can hear them. This is what they have instead. Used by the lab and the tests. */
export interface Measures {
    /** Largest sample. */
    peak: number
    /** Samples at or over full scale. */
    clipped: number
    /** Mean sample. */
    dc: number
    /** Loudest 0.4 s, in LUFS, after ITU-R BS.1770. */
    loudest: number
    /** The whole, gated at -70: how loud it is to live with. */
    average: number
    /** Time from the first moment within 45 dB of the peak to the last. */
    lengthS: number
    centroidHz: number
    /** Share of the energy a phone's speaker can play, above 300 Hz. */
    phone: number
    /** Frames with a clear pitch, of those that sound. */
    voiced: number
    /** Median pitch, and its 10th and 90th percentiles. 0 if there is none. */
    pitchHz: number
    lowHz: number
    highHz: number
    /** Semitones from the first third of the pitch track to the last. */
    rise: number
    /** Separate onsets a second. */
    onsets: number
    /** Balance, in dB against the whole: below 500, to 1000, to 2000, to 4000, and above. */
    b500: number
    b1000: number
    b2000: number
    b4000: number
    b12000: number
    /** Depth of loudness change between 15 and 60 times a second: a growl, a roll, a snore. */
    flutter: number
}

export interface Picture {
    columns: number
    rows: number
    /** Column by column from the lowest row, in dB. */
    db: Float32Array
    /** One for each column, 0 where there is none. */
    pitch: Float32Array
}

const SIZE = 2048
const HOP = 480

/** The highest frequency drawn. */
export const TOP_HZ = 12_000

export function measure(left: Float32Array, right: Float32Array, rate: number): { m: Measures; picture: Picture } {
    const mono = left.map((x, i) => (x + right[i]) / 2)
    let peak = 0
    let clipped = 0
    let sum = 0
    for (let i = 0; i < left.length; i++) {
        const x = Math.max(Math.abs(left[i]), Math.abs(right[i]))
        peak = Math.max(peak, x)
        clipped += x >= 0.999 ? 1 : 0
        sum += mono[i]
    }
    const { loudest, average } = lufs(left, right, rate)
    const spectrum = picture(mono, rate)
    const { centroidHz, phone, bands } = balance(spectrum)
    const env = envelope(mono, rate)
    const top = Math.max(...env)
    const first = env.findIndex((x) => x > top * 0.0056)
    const last = env.findLastIndex((x) => x > top * 0.0056)
    const track = [...spectrum.pitch].filter((hz) => hz > 0)
    const sorted = track.toSorted((a, b) => a - b)
    const at = (share: number): number => sorted.at(Math.floor(share * (sorted.length - 1))) ?? 0
    const loud = spectrum.pitch.length > 0 ? env.filter((x) => x > top * 0.05).length * (0.005 / (HOP / rate)) : 0
    const third = Math.max(1, Math.floor(track.length / 3))
    return {
        m: {
            peak,
            clipped,
            dc: sum / mono.length,
            loudest,
            average,
            lengthS: (last - first + 1) * 0.005,
            centroidHz,
            phone,
            voiced: Math.min(1, track.length / Math.max(1, loud)),
            pitchHz: at(0.5),
            lowHz: at(0.1),
            highHz: at(0.9),
            rise: track.length > 5 ? 12 * Math.log2(middle(track.slice(-third)) / middle(track.slice(0, third))) : 0,
            onsets: onsets(env) / Math.max(0.1, (last - first) * 0.005),
            b500: bands[0],
            b1000: bands[1],
            b2000: bands[2],
            b4000: bands[3],
            b12000: bands[4],
            flutter: flutterOf(env.slice(first, last + 1)),
        },
        picture: spectrum,
    }
}

const middle = (list: readonly number[]): number => list.toSorted((a, b) => a - b).at(Math.floor(list.length / 2)) ?? 1

const toDb = (energy: number): number => -0.691 + 10 * Math.log10(energy + 1e-12)

/** Mean level every 5 ms. */
function envelope(mono: Float32Array, rate: number): number[] {
    const hop = Math.round(rate * 0.005)
    const out: number[] = []
    for (let i = 0; i + hop <= mono.length; i += hop) {
        let sum = 0
        for (let k = i; k < i + hop; k++) {
            sum += mono[k] * mono[k]
        }
        out.push(Math.sqrt(sum / hop))
    }
    return out
}

/** Counts rises of 6 dB within 40 ms, at least 60 ms apart. */
function onsets(env: readonly number[]): number {
    const top = Math.max(...env)
    let count = 0
    let quiet = 0
    for (let i = 8; i < env.length; i++) {
        quiet++
        if (env[i] > top * 0.12 && env[i] > 2 * env[i - 8] && quiet > 12) {
            count++
            quiet = 0
        }
    }
    return count
}

function flutterOf(env: readonly number[]): number {
    // Difference between the level and its own 70 ms average, against that average.
    let change = 0
    let total = 0
    for (let i = 7; i < env.length - 7; i++) {
        let mean = 0
        for (let k = i - 7; k <= i + 7; k++) {
            mean += env[k] / 15
        }
        change += Math.abs(env[i] - mean)
        total += mean
    }
    return total ? change / total : 0
}

/** Both filters of BS.1770, from their analog prototypes so that any rate works. */
function weigh(data: Float32Array, rate: number): Float64Array {
    const out = Float64Array.from(data)
    const k1 = Math.tan((Math.PI * 1681.97) / rate)
    const vh = 10 ** (3.99984 / 20)
    const vb = vh ** 0.499667
    const a = 1 + k1 / 0.707175 + k1 * k1
    biquad(out, [
        (vh + (vb * k1) / 0.707175 + k1 * k1) / a,
        (2 * (k1 * k1 - vh)) / a,
        (vh - (vb * k1) / 0.707175 + k1 * k1) / a,
        (2 * (k1 * k1 - 1)) / a,
        (1 - k1 / 0.707175 + k1 * k1) / a,
    ])
    const k2 = Math.tan((Math.PI * 38.13547) / rate)
    const c = 1 + k2 / 0.500327 + k2 * k2
    biquad(out, [1, -2, 1, (2 * (k2 * k2 - 1)) / c, (1 - k2 / 0.500327 + k2 * k2) / c])
    return out
}

function biquad(data: Float64Array, [b0, b1, b2, a1, a2]: readonly number[]): void {
    let x1 = 0
    let x2 = 0
    let y1 = 0
    let y2 = 0
    for (let i = 0; i < data.length; i++) {
        const x = data[i]
        const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2 = x1
        x1 = x
        y2 = y1
        y1 = y
        data[i] = y
    }
}

function lufs(left: Float32Array, right: Float32Array, rate: number): { loudest: number; average: number } {
    const l = weigh(left, rate)
    const r = weigh(right, rate)
    const step = Math.floor(rate * 0.1)
    const parts: number[] = []
    for (let i = 0; i + step <= l.length; i += step) {
        let sum = 0
        for (let k = i; k < i + step; k++) {
            sum += l[k] * l[k] + r[k] * r[k]
        }
        parts.push(sum / step)
    }
    let loudest = 0
    const blocks: number[] = []
    for (let i = 0; i + 4 <= parts.length; i++) {
        const mean = (parts[i] + parts[i + 1] + parts[i + 2] + parts[i + 3]) / 4
        loudest = Math.max(loudest, mean)
        if (toDb(mean) > -70) {
            blocks.push(mean)
        }
    }
    const mean = blocks.reduce((sum, x) => sum + x, 0) / Math.max(1, blocks.length)
    return { loudest: toDb(loudest), average: toDb(mean) }
}

function picture(mono: Float32Array, rate: number): Picture {
    const columns = Math.max(1, Math.floor((mono.length - SIZE) / HOP) + 1)
    const rows = Math.floor((TOP_HZ / rate) * SIZE)
    const db = new Float32Array(columns * rows)
    const pitch = new Float32Array(columns)
    const re = new Float64Array(SIZE)
    const im = new Float64Array(SIZE)
    let top = 0
    for (const x of mono) {
        top = Math.max(top, Math.abs(x))
    }
    for (let c = 0; c < columns; c++) {
        let energy = 0
        for (let i = 0; i < SIZE; i++) {
            const x = mono.at(c * HOP + i) ?? 0
            re[i] = x * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE))
            im[i] = 0
            energy += x * x
        }
        fft(re, im)
        for (let k = 0; k < rows; k++) {
            db[c * rows + k] = gainToDb(Math.hypot(re[k], im[k]) / (SIZE / 4))
        }
        if (Math.sqrt(energy / SIZE) > top * 0.03) {
            pitch[c] = pitchAt(mono, c * HOP, rate)
        }
    }
    return { columns, rows, db, pitch }
}

/** YIN: the first lag at which the wave looks like itself again. */
function pitchAt(mono: Float32Array, start: number, rate: number): number {
    const window = 1024
    const longest = Math.min(Math.floor(rate / 45), mono.length - start - window - 1)
    let sum = 0
    let best = 0
    let bestValue = 0.22
    let before = 1
    for (let lag = 1; lag < longest; lag++) {
        let d = 0
        for (let i = 0; i < window; i += 2) {
            const x = mono[start + i] - mono[start + i + lag]
            d += x * x
        }
        sum += d
        const value = sum ? (d * lag) / sum : 1
        if (lag > rate / 5000 && value < bestValue) {
            best = lag
            bestValue = value
        } else if (best && value > before && bestValue < 0.15) {
            break
        }
        before = value
    }
    return best ? rate / best : 0
}

const EDGES = [500, 1000, 2000, 4000, TOP_HZ]

function balance(p: Picture): { centroidHz: number; phone: number; bands: number[] } {
    const bands = EDGES.map(() => 0)
    let total = 0
    let weighted = 0
    let high = 0
    for (let c = 0; c < p.columns; c++) {
        for (let k = 1; k < p.rows; k++) {
            const energy = 10 ** (p.db[c * p.rows + k] / 10)
            const hz = (k / p.rows) * TOP_HZ
            total += energy
            weighted += energy * hz
            high += hz > 300 ? energy : 0
            bands[EDGES.findIndex((edge) => hz < edge)] += energy
        }
    }
    return {
        centroidHz: weighted / total,
        phone: high / total,
        bands: bands.map((x) => gainToDb(Math.sqrt(x / total))),
    }
}

function fft(re: Float64Array, im: Float64Array): void {
    const n = re.length
    for (let i = 1, j = 0; i < n; i++) {
        let bit = n >> 1
        for (; j & bit; bit >>= 1) {
            j ^= bit
        }
        j ^= bit
        if (i < j) {
            ;[re[i], re[j]] = [re[j], re[i]]
            ;[im[i], im[j]] = [im[j], im[i]]
        }
    }
    for (let size = 2; size <= n; size <<= 1) {
        const w = (-2 * Math.PI) / size
        for (let k = 0; k < size / 2; k++) {
            const c = Math.cos(w * k)
            const s = Math.sin(w * k)
            for (let i = k; i < n; i += size) {
                const j = i + size / 2
                const x = re[j] * c - im[j] * s
                const y = re[j] * s + im[j] * c
                re[j] = re[i] - x
                im[j] = im[i] - y
                re[i] += x
                im[i] += y
            }
        }
    }
}
