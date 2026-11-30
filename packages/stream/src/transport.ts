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
}

/** The real network. `baseUrl` ends with a slash; request URLs are relative to it. */
export function createFetchTransport(baseUrl: string): Transport {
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
            return response.arrayBuffer()
        },
    }
}
