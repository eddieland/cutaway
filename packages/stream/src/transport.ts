/** An inclusive-exclusive byte range of a file: [start, end). */
export interface ByteRange {
    readonly start: number
    readonly end: number
}

/**
 * The one way bytes enter the system. Two implementations: the real network, and a simulated
 * one with seeded latency, bandwidth and failures. Tests and the in-world throttle sliders
 * use the same simulated transport.
 */
export interface Transport {
    fetch: (url: string, range: ByteRange | null, signal: AbortSignal) => Promise<ArrayBuffer>
    /**
     * True when the bytes are made on this device instead of downloaded (generator.ts). The
     * streamer treats them the same in every way but one: it counts them apart.
     */
    readonly generates?: boolean
}

/**
 * The real network. `baseUrl` ends with a slash; request URLs are relative to it.
 *
 * A server may answer a Range request with the whole file (status 200 instead of 206). The bytes asked for are cut
 * out of it, so the caller still gets its range, and `onRangeIgnored` is told: the whole file crossed the wire.
 */
export function createFetchTransport(baseUrl: string, onRangeIgnored?: () => void): Transport {
    return {
        async fetch(url, range, signal) {
            const headers: Record<string, string> = {}
            if (range !== null) {
                headers['Range'] = `bytes=${range.start}-${range.end - 1}`
            }
            const response = await fetch(`${baseUrl}${url}`, { signal, headers })
            if (!response.ok) {
                throw new Error(`${url}: HTTP ${response.status}`)
            }
            const bytes = await response.arrayBuffer()
            if (range !== null && response.status === 200) {
                onRangeIgnored?.()
                return bytes.slice(range.start, range.end)
            }
            return bytes
        },
    }
}
