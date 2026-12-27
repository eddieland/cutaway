import { rate } from './forge.ts'

// Peak-hold spectra across the whole strike, including late modes. A Hann window suppresses leakage.
// At 24 kHz a 2048 point transform resolves 11.72 Hz before grouping for the display.
const size = 2048
const tau = 2 * Math.PI
function transform(re: Float64Array, im: Float64Array) {
    let j = 0
    for (let i = 1; i < size; i++) {
        let bit = size >> 1
        while (j & bit) {
            j ^= bit
            bit >>= 1
        }
        j ^= bit
        if (i < j) {
            const v = re[i] ?? 0
            re[i] = re[j] ?? 0
            re[j] = v
        }
    }
    for (let length = 2; length <= size; length *= 2) {
        const half = length / 2
        for (let k = 0; k < half; k++) {
            const c = Math.cos((-tau * k) / length)
            const s = Math.sin((-tau * k) / length)
            for (let a = k; a < size; a += length) {
                const b = a + half
                const x = (re[b] ?? 0) * c - (im[b] ?? 0) * s
                const y = (im[b] ?? 0) * c + (re[b] ?? 0) * s
                re[b] = (re[a] ?? 0) - x
                im[b] = (im[a] ?? 0) - y
                re[a] = (re[a] ?? 0) + x
                im[a] = (im[a] ?? 0) + y
            }
        }
    }
}

export function spectrum(pcm: Float32Array) {
    const peak = new Float32Array(size / 2)
    const re = new Float64Array(size)
    const im = new Float64Array(size)
    for (let at = -size / 2; at < pcm.length; at += size / 2) {
        im.fill(0)
        for (let i = 0; i < size; i++) {
            re[i] = (pcm[at + i] ?? 0) * (0.5 - 0.5 * Math.cos((tau * i) / size))
        }
        transform(re, im)
        for (let i = 0; i < peak.length; i++) {
            peak[i] = Math.max(peak[i] ?? 0, (4 * Math.hypot(re[i] ?? 0, im[i] ?? 0)) / size)
        }
    }
    return peak
}

export function envelope(pcm: Float32Array, columns: number) {
    const high = new Float32Array(columns)
    const low = new Float32Array(columns)
    const rms = new Float32Array(columns)
    for (let i = 0; i < columns; i++) {
        const start = Math.floor((pcm.length * i) / columns)
        const end = Math.floor((pcm.length * (i + 1)) / columns)
        let power = 0
        for (let j = start; j < end; j++) {
            const x = pcm[j] ?? 0
            high[i] = Math.max(x, high[i] ?? 0)
            low[i] = Math.min(x, low[i] ?? 0)
            power += x * x
        }
        rms[i] = Math.sqrt(power / Math.max(1, end - start))
    }
    return { high, low, rms }
}

export function wave(c: CanvasRenderingContext2D, pcm: Float32Array, ink: string, amplitude = 1) {
    const { width, height } = c.canvas
    const { high, low } = envelope(pcm, width)
    c.fillStyle = ink
    for (let i = 0; i < width; i++) {
        const a = (high[i] ?? 0) * amplitude * height
        const b = (low[i] ?? 0) * amplitude * height
        c.fillRect(i, height / 2 - a, 1, 1 + a - b)
    }
}

function db(x: number) {
    return 20 * Math.log10(Math.max(1e-5, x))
}
export function bands(c: CanvasRenderingContext2D, pcm: Float32Array, ink: string) {
    const peak = spectrum(pcm)
    const { width, height } = c.canvas
    c.fillStyle = ink
    const x = (i: number) => (width * Math.log2((i * rate) / size / 50)) / Math.log2(200)
    for (let i = 4; i < peak.length; i++) {
        const h = height * Math.max(0, 1 + db(peak[i] ?? 0) / 90)
        c.fillRect(x(i), height - h, Math.max(1, x(i + 1) - x(i)), h)
    }
}
export function curve(c: CanvasRenderingContext2D, pcm: Float32Array, ink: string) {
    const { width, height } = c.canvas
    const { rms } = envelope(pcm, Math.ceil(pcm.length / (rate * 0.01)))
    c.strokeStyle = ink
    c.lineWidth = 2
    c.beginPath()
    for (let i = 0; i < rms.length; i++) {
        c.lineTo((width * (i + 0.5)) / rms.length, Math.min(height, (-height * db(rms[i] ?? 0)) / 90))
    }
    c.stroke()
}
