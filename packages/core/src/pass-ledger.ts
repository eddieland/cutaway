/**
 * Where a frame's milliseconds went, pass by pass, as data (Phase 7, D57).
 *
 * A frame is a list of passes: a shadow map, the scene, a blur, a compute dispatch. Where the device has timestamp
 * queries, the GPU writes the time at the start and end of each pass; the renderer names each pass with an id, and
 * the answer arrives a frame or more later, for several frames at once. The ledger turns that into "this frame, by
 * label": the caller notes which label each pass id belongs to as the frame is drawn, closes the frame, and later
 * hands over a lookup from id to milliseconds. A frame is settled only once every one of its passes has an answer.
 *
 * Where the device has no timer, the same labels are timed on the CPU: how long the main thread took to submit each
 * pass. That is a different quantity, and the ledger says which it holds (`source`), so nothing shows CPU time as if it
 * were GPU time.
 */
import { FrameSeries } from './device-pass.ts'
import type { FrameSummary } from './device-pass.ts'

export type PassSource = 'gpu' | 'cpu'

/** Passes drawn outside any labelled stretch: uploads, render-target swaps, anything nobody named. */
export const OTHER_PASS = 'other'

/** At most this many labels; any more are counted as `OTHER_PASS`. */
export const MAX_PASS_LABELS = 24
/** Frames whose answers may be outstanding at once. Older ones are dropped when the ring wraps. */
const RECORDS = 8
/** Passes per frame. Further passes in one frame are not timed. */
const PASSES_PER_RECORD = 96
/** Weight of the newest frame in the smoothed values: about a third of a second at 60 Hz. */
const SMOOTHING = 0.1

/** One label's share of the frame, as `rows()` reports it. */
export interface PassRow {
    readonly label: string
    readonly ms: number
}

/** One label's percentiles over a measurement, for the device pass. */
export interface PassSummaryRow {
    readonly label: string
    readonly p50Ms: number
    readonly p95Ms: number
    readonly frames: number
}

/** One frame's passes: the id three gave each, and the label it was drawn under. */
interface FrameRecord {
    readonly ids: string[]
    readonly labels: Uint8Array
    count: number
    /** Closed by `endFrame`; only closed frames are settled. */
    closed: boolean
    /** Order of closing, so the oldest frame is settled first. */
    serial: number
}

function emptyRecord(): FrameRecord {
    return {
        ids: Array.from({ length: PASSES_PER_RECORD }, () => ''),
        labels: new Uint8Array(PASSES_PER_RECORD),
        count: 0,
        closed: false,
        serial: 0,
    }
}

export class PassLedger {
    readonly source: PassSource
    /** Labels in the order they were first used. Index i of every array below is label i. */
    readonly labels: string[] = []
    /** The last settled frame's milliseconds per label. A label that did not draw in that frame reads 0. */
    readonly latestMs = new Float64Array(MAX_PASS_LABELS)
    /** The same, smoothed over about a third of a second: what a person can read. */
    readonly smoothedMs = new Float64Array(MAX_PASS_LABELS)
    /** Sum of `latestMs`, or -1 before the first frame settles. */
    latestTotalMs = -1
    smoothedTotalMs = -1
    /** Frames settled so far. */
    settledFrames = 0

    readonly #records: FrameRecord[] = []
    #current: FrameRecord
    #serial = 0
    /** CPU source: the open frame's sums per label. */
    readonly #frameMs = new Float64Array(MAX_PASS_LABELS)
    #series: FrameSeries[] | null = null
    #seriesCapacity = 0

    constructor(source: PassSource) {
        this.source = source
        this.#current = emptyRecord()
        this.#records.push(this.#current)
        for (let i = 1; i < RECORDS; i++) {
            this.#records.push(emptyRecord())
        }
        this.label(OTHER_PASS)
    }

    /** The index of a label, adding it the first time. Cheap enough to call every frame. */
    label(name: string): number {
        const index = this.labels.indexOf(name)
        if (index !== -1) {
            return index
        }
        if (this.labels.length === MAX_PASS_LABELS) {
            return 0
        }
        this.labels.push(name)
        return this.labels.length - 1
    }

    /** GPU source: a pass of the open frame, by the id its timestamps will come back under. */
    note(id: string, label: number): void {
        const record = this.#current
        if (record.count === PASSES_PER_RECORD) {
            return
        }
        record.ids[record.count] = id
        record.labels[record.count] = label
        record.count += 1
    }

    /** CPU source: `ms` of main-thread time spent submitting a pass of the open frame under `label`. */
    addCpuMs(label: number, ms: number): void {
        this.#frameMs[label] = (this.#frameMs[label] ?? 0) + ms
    }

    /**
     * Close the open frame. On the CPU source it settles at once; on the GPU source it waits for `settle`. The next
     * frame takes the oldest slot, so a frame whose answers never came is forgotten after `RECORDS` frames.
     */
    endFrame(): void {
        if (this.source === 'cpu') {
            this.#commit(this.#frameMs)
            this.#frameMs.fill(0)
            return
        }
        const closing = this.#current
        if (closing.count > 0) {
            closing.closed = true
            this.#serial += 1
            closing.serial = this.#serial
        }
        let next = this.#records[0] ?? closing
        for (const record of this.#records) {
            if (!record.closed) {
                next = record
                break
            }
            if (record.serial < next.serial) {
                next = record
            }
        }
        next.closed = false
        next.count = 0
        this.#current = next
    }

    /**
     * GPU source: settle every closed frame whose passes all have an answer, oldest first. `lookupMs` returns a
     * pass's milliseconds by id, or a negative number when it has none yet. A frame still waiting is dropped once a
     * newer one settles, since its answers will not come now. Returns how many frames settled.
     */
    settle(lookupMs: (id: string) => number): number {
        let settled = 0
        for (;;) {
            let oldest: FrameRecord | null = null
            for (const record of this.#records) {
                if (record.closed && (oldest === null || record.serial < oldest.serial)) {
                    oldest = record
                }
            }
            if (oldest === null) {
                return settled
            }
            const sums = this.#frameMs
            sums.fill(0)
            let complete = true
            for (let i = 0; i < oldest.count; i++) {
                const ms = lookupMs(oldest.ids[i] ?? '')
                if (ms < 0) {
                    complete = false
                    break
                }
                const label = oldest.labels[i] ?? 0
                sums[label] = (sums[label] ?? 0) + ms
            }
            if (!complete && !this.#newerSettles(oldest, lookupMs)) {
                return settled
            }
            oldest.closed = false
            oldest.count = 0
            if (complete) {
                this.#commit(sums)
                settled += 1
            }
        }
    }

    /** Keep every settled frame's values from now on, for `summary`. */
    measure(capacity: number): void {
        this.#seriesCapacity = capacity
        this.#series = Array.from({ length: MAX_PASS_LABELS }, () => new FrameSeries(capacity))
    }

    /** Forget what `measure` kept, and keep from here. */
    clearMeasurement(): void {
        for (const series of this.#series ?? []) {
            series.clear()
        }
    }

    /** Percentiles per label since `measure` or `clearMeasurement`, for labels that drew at least once. */
    summary(): PassSummaryRow[] {
        const rows: PassSummaryRow[] = []
        const series = this.#series
        if (series === null || this.#seriesCapacity === 0) {
            return rows
        }
        for (const [i, label] of this.labels.entries()) {
            const s: FrameSummary | undefined = series[i]?.summary()
            if (s !== undefined && s.frames > 0 && s.maxMs > 0) {
                rows.push({ label, p50Ms: s.p50Ms, p95Ms: s.p95Ms, frames: s.frames })
            }
        }
        return rows
    }

    /** The smoothed milliseconds of every label that drew recently, in the order they were first used. */
    rows(): PassRow[] {
        const rows: PassRow[] = []
        for (const [i, label] of this.labels.entries()) {
            const ms = this.smoothedMs[i] ?? 0
            if (ms > 0.0005) {
                rows.push({ label, ms })
            }
        }
        return rows
    }

    /** Smoothed milliseconds of one label, or 0 if it has not drawn. */
    ms(name: string): number {
        const index = this.labels.indexOf(name)
        return index === -1 ? 0 : (this.smoothedMs[index] ?? 0)
    }

    #newerSettles(than: FrameRecord, lookupMs: (id: string) => number): boolean {
        for (const record of this.#records) {
            if (!record.closed || record.serial <= than.serial || record.count === 0) {
                continue
            }
            let complete = true
            for (let i = 0; i < record.count && complete; i++) {
                complete = lookupMs(record.ids[i] ?? '') >= 0
            }
            if (complete) {
                return true
            }
        }
        return false
    }

    #commit(frameMs: Float64Array): void {
        const first = this.settledFrames === 0
        let total = 0
        for (let i = 0; i < this.labels.length; i++) {
            const ms = frameMs[i] ?? 0
            total += ms
            this.latestMs[i] = ms
            const before = this.smoothedMs[i] ?? 0
            this.smoothedMs[i] = first ? ms : before + (ms - before) * SMOOTHING
            if (ms > 0) {
                this.#series?.[i]?.push(ms)
            }
        }
        this.latestTotalMs = total
        this.smoothedTotalMs = first ? total : this.smoothedTotalMs + (total - this.smoothedTotalMs) * SMOOTHING
        this.settledFrames += 1
    }
}
