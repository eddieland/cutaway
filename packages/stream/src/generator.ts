import type { ChunkCatalog } from './grid.ts'
import type { Transport } from './transport.ts'

/**
 * A generator as a transport: the world is made here instead of downloaded.
 *
 * E15 Infinite is the exhibit that teaches this. The streamer asks its transport for a chunk
 * by URL and gets bytes back, some time later. It never asks where they came from. So a
 * function that *makes* the chunk can stand where the network stood, and everything the
 * streamer does (priority, the two radii, the concurrency cap, cancellation, the memory
 * budget, sliced upload) carries on unchanged. Streaming is scheduling and budgets, whatever
 * the source.
 *
 * What the pieces mean with a generator behind them:
 *
 *   URL               the chunk's coordinates, written "cx,cz". There is no file to name.
 *   concurrency cap   how many chunks are being generated at once: the number of workers.
 *   abort             the chunk left the keep region before its turn came, or while a worker
 *                     was on it. A job still waiting is never started.
 *   wire bytes        none. The catalogue only says that every chunk exists.
 *   live bytes        an estimate, the same for every chunk: nobody knows how big a chunk is
 *                     before it has been made, and the memory budget has to plan before that.
 */

/** Makes the bytes of chunk (cx, cz). In the browser this hands the job to a worker pool. */
export type ChunkGenerate = (cx: number, cz: number, signal: AbortSignal) => Promise<ArrayBuffer>

/** A world with no manifest and no edge: every chunk exists, and none has been made yet. */
export function generatedCatalog(liveBytesPerChunk: number): ChunkCatalog {
    return {
        // Not a size: the streamer reads 0 as "no chunk here", and here there always is one.
        wireBytes: () => 1,
        liveBytes: () => liveBytesPerChunk,
        url: (cx, cz) => `${cx},${cz}`,
    }
}

/** The transport: parse the coordinates back out of the URL and ask the generator. */
export function createGeneratorTransport(generate: ChunkGenerate): Transport {
    return {
        generates: true,
        fetch(url, _range, signal) {
            const comma = url.indexOf(',')
            const cx = Number(url.slice(0, comma))
            const cz = Number(url.slice(comma + 1))
            if (comma === -1 || !Number.isInteger(cx) || !Number.isInteger(cz)) {
                return Promise.reject(new Error(`"${url}" is not a generated chunk`))
            }
            return generate(cx, cz, signal)
        },
    }
}
