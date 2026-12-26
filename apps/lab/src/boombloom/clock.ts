import { BPM } from './score.ts'

export const patterns = { March: '0011', Strike: '2232', Guard: '3300', Bloom: '1212' } as const
export type Order = keyof typeof patterns
export interface Call {
    order: Order | 'Miss'
    quality: number
}

export const section = 22 * 8
export const endBeat = section * BPM.length
const middle = (section * 60) / BPM[0]
const last = middle + (section * 60) / BPM[1]
export const windowSec = 0.155

// Each note is an address, including the pickup at -4. Never add a period to the previous deadline.
export function at(beat: number): number {
    if (beat < section) {
        return (beat * 60) / BPM[0]
    }
    if (beat < 2 * section) {
        return middle + ((beat - section) * 60) / BPM[1]
    }
    return last + ((beat - 2 * section) * 60) / BPM[2]
}

export function position(sec: number): number {
    if (sec < middle) {
        return (sec * BPM[0]) / 60
    }
    if (sec < last) {
        return section + ((sec - middle) * BPM[1]) / 60
    }
    return 2 * section + ((sec - last) * BPM[2]) / 60
}

const orders: Order[] = ['March', 'Strike', 'Guard', 'Bloom']

export function judge(pads: string, offsets: readonly number[]): Call {
    const order = orders.find((key) => patterns[key] === pads)
    if (order === undefined || offsets.length !== 4 || offsets.some((v) => !(Math.abs(v) <= windowSec))) {
        return { order: 'Miss', quality: 0 }
    }
    const error = offsets.reduce((total, value) => total + Math.abs(value), 0)
    return { order, quality: 1 - error / (4 * 0.22) }
}

// Convert the time of the physical event, even when the browser delivered it a little late.
// getOutputTimestamp pairs a rendered sample with the DOM timestamp at which it left the speakers.
export function audible(pair: AudioTimestamp, eventMs: number, fallbackSec: number): number {
    if (
        pair.contextTime === undefined ||
        pair.performanceTime === undefined ||
        pair.performanceTime === 0 ||
        Math.abs(eventMs - pair.performanceTime) > 1000
    ) {
        return fallbackSec
    }
    return pair.contextTime + (eventMs - pair.performanceTime) / 1000
}

export function calibration(taps: number[]): number {
    const sorted = taps.toSorted((a, b) => a - b)
    return Math.round(
        (1000 * ((sorted[Math.floor(sorted.length / 2)] ?? 0) + (sorted[Math.floor((sorted.length - 1) / 2)] ?? 0))) /
            2,
    )
}

// At high output latency reserve the end of the fourth hit window before committing the answer.
// Leave at least 55 ms for the graph, even when the requested correction is physically impossible.
export function answerLead(beat: number, latencySec: number): number {
    return Math.min(0.32, Math.max(0.055, at(beat) - at(beat - 1) - windowSec - latencySec - 0.03))
}

export class Drums {
    readonly pads = new Int8Array(endBeat).fill(-1)
    readonly offsets = new Float64Array(endBeat)
    readonly lastHit = new Float64Array(4).fill(-10)
    last = -10
    feedback = ''

    hit(pad: number, timeSec: number, secondFinger = false): void {
        const beat = Math.round(position(timeSec))
        const offset = timeSec - at(beat)
        this.lastHit[pad] = timeSec
        // Two simultaneous touches sound together. The first still owns this beat of the order.
        const previous = this.pads[beat] ?? -1
        if (secondFinger && previous >= 0 && previous !== pad) {
            return
        }
        this.last = timeSec
        this.feedback = ''
        if (beat < 0 || beat >= endBeat || beat % 8 >= 4) {
            return
        }
        if (previous !== -1) {
            this.pads[beat] = -2
            this.feedback = 'Double'
            return
        }
        this.pads[beat] = pad
        this.offsets[beat] = offset
        this.feedback = Math.abs(offset) < 0.065 ? 'Perfect' : offset < 0 ? 'Early' : 'Late'
    }

    call(first: number): Call {
        return judge(this.pads.subarray(first, first + 4).join(''), [...this.offsets.subarray(first, first + 4)])
    }
}
