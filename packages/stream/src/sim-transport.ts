import type { Rng } from '@cutaway/core'

import type { ByteRange, Transport } from './transport.ts'

/** A named network condition. Numbers are nominal; see docs/DECISIONS.md, D18. */
export interface NetworkPreset {
    readonly id: string
    readonly label: string
    readonly latencyMs: number
    readonly bandwidthBytesPerS: number
}

export const NETWORK_PRESETS: readonly NetworkPreset[] = [
    { id: '4g', label: '4G', latencyMs: 165, bandwidthBytesPerS: 1_125_000 },
    { id: '3g', label: '3G', latencyMs: 560, bandwidthBytesPerS: 200_000 },
    { id: 'slow3g', label: 'slow 3G', latencyMs: 2000, bandwidthBytesPerS: 50_000 },
    // Not a real network class: a link thin enough that small chunk payloads become
    // bandwidth-bound, which is where a concurrency cap earns its keep.
    { id: 'thin', label: 'thin link', latencyMs: 165, bandwidthBytesPerS: 6_000 },
]

export interface SimulatedTransportOptions {
    /**
     * Where the bytes really come from: another transport in the browser, a function that
     * makes them up in tests. It is called the moment a request starts, so the real fetch runs
     * alongside the simulated one and the result is delivered when both have finished.
     */
    readonly source: (url: string, range: ByteRange | null, signal: AbortSignal) => ArrayBuffer | Promise<ArrayBuffer>
    /** Size of a whole file, from the manifest. Transfer time is planned from this. */
    readonly sizeOf: (url: string) => number
    readonly rng: Rng
}

interface Request {
    readonly url: string
    readonly sizeBytes: number
    readonly signal: AbortSignal
    readonly payload: ArrayBuffer | Promise<ArrayBuffer>
    readonly resolve: (bytes: ArrayBuffer | Promise<ArrayBuffer>) => void
    readonly reject: (reason: unknown) => void
    readonly onAbort: () => void
    /** Seconds of latency still to wait before the first byte moves. */
    latencyLeftS: number
    receivedBytes: number
    /** The transfer breaks when it has received this many bytes. -1 means it succeeds. */
    failAtBytes: number
}

/**
 * A network you can hold in your hand. Every request waits out a latency, then receives
 * bytes at a rate that all transferring requests share equally, and may fail part-way.
 *
 * Time only moves when `advance` is called, so a test can run an hour of travel in a moment
 * and get the same answer every time. The randomness (jitter, failures) is seeded.
 */
export class SimulatedTransport implements Transport {
    latencyMs = 165
    /** Each request's latency is scaled by a random factor in [1 - jitter, 1 + jitter]. */
    jitter = 0.2
    bandwidthBytesPerS = 1_125_000
    /** Probability that a request fails. */
    failureRate = 0

    readonly stats = {
        started: 0,
        completed: 0,
        failed: 0,
        aborted: 0,
        /** Bytes of requests that completed. */
        deliveredBytes: 0,
        /** Bytes that crossed the wire for requests that were then aborted or failed. */
        wastedBytes: 0,
        /** The most requests ever in flight at once. */
        peakInFlight: 0,
    }

    readonly #options: SimulatedTransportOptions
    readonly #active: Request[] = []

    constructor(options: SimulatedTransportOptions) {
        this.#options = options
    }

    get inFlight(): number {
        return this.#active.length
    }

    /** Fraction of `url` received so far, or -1 if it is not in flight. For the HUD. */
    progress(url: string): number {
        for (const request of this.#active) {
            if (request.url === url) {
                return request.receivedBytes / Math.max(1, request.sizeBytes)
            }
        }
        return -1
    }

    fetch(url: string, range: ByteRange | null, signal: AbortSignal): Promise<ArrayBuffer> {
        const { rng, sizeOf, source } = this.#options
        const sizeBytes = range === null ? sizeOf(url) : range.end - range.start
        const scale = 1 + (rng.next() * 2 - 1) * this.jitter
        const fails = rng.chance(this.failureRate)
        const failAtBytes = fails ? Math.floor(rng.next() * sizeBytes) : -1
        this.stats.started += 1

        return new Promise<ArrayBuffer>((resolve, reject) => {
            if (signal.aborted) {
                this.stats.aborted += 1
                // oxlint-disable-next-line typescript/prefer-promise-reject-errors -- an aborted request rejects with the signal's own reason, as fetch does
                reject(signal.reason)
                return
            }
            const onAbort = (): void => {
                const at = this.#active.indexOf(request)
                if (at === -1) {
                    return
                }
                this.#active.splice(at, 1)
                this.stats.aborted += 1
                this.stats.wastedBytes += request.receivedBytes
                // oxlint-disable-next-line typescript/prefer-promise-reject-errors -- an aborted request rejects with the signal's own reason, as fetch does
                reject(signal.reason)
            }
            const request: Request = {
                url,
                sizeBytes,
                signal,
                payload: source(url, range, signal),
                resolve,
                reject,
                onAbort,
                latencyLeftS: (this.latencyMs / 1000) * scale,
                receivedBytes: 0,
                failAtBytes,
            }
            // A real fetch that fails while the simulated one is still "in flight" must not
            // become an unhandled rejection; the failure is reported when the request settles.
            if (request.payload instanceof Promise) {
                request.payload.catch(() => {})
            }
            signal.addEventListener('abort', onAbort, { once: true })
            this.#active.push(request)
            this.stats.peakInFlight = Math.max(this.stats.peakInFlight, this.#active.length)
        })
    }

    /** Move simulated time forward. Requests that finish settle their promises here. */
    advance(dtS: number): void {
        const active = this.#active
        let transferring = 0
        for (const request of active) {
            if (request.latencyLeftS <= dtS) {
                transferring += 1
            }
        }
        // One link, shared equally: more requests in flight means each one moves more slowly.
        const share = transferring === 0 ? 0 : this.bandwidthBytesPerS / transferring

        for (let i = active.length - 1; i >= 0; i--) {
            const request = active[i]
            if (request === undefined) {
                continue
            }
            let timeS = dtS
            if (request.latencyLeftS > 0) {
                const waited = Math.min(timeS, request.latencyLeftS)
                request.latencyLeftS -= waited
                timeS -= waited
                if (request.latencyLeftS > 0) {
                    continue
                }
            }
            request.receivedBytes = Math.min(request.sizeBytes, request.receivedBytes + share * timeS)
            const broke = request.failAtBytes >= 0 && request.receivedBytes >= request.failAtBytes
            if (!broke && request.receivedBytes < request.sizeBytes) {
                continue
            }

            active.splice(i, 1)
            request.signal.removeEventListener('abort', request.onAbort)
            if (broke) {
                this.stats.failed += 1
                this.stats.wastedBytes += request.failAtBytes
                request.reject(new Error(`simulated network failure: ${request.url}`))
            } else {
                this.stats.completed += 1
                this.stats.deliveredBytes += request.sizeBytes
                request.resolve(request.payload)
            }
        }
    }
}
