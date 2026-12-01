/**
 * A worker that decompresses texture levels with the Zstandard decoder three ships (`zstddec`, WebAssembly). One
 * level per message; the result is transferred back, not copied. Used by `createLevelDecoder` (texture-levels.ts).
 */
import { ZSTDDecoder } from 'three/examples/jsm/libs/zstddec.module.js'

import { isZstdJob } from './zstd-protocol.ts'
import type { ZstdReply } from './zstd-protocol.ts'

const decoder = new ZSTDDecoder()
const ready = decoder.init()

function reply(message: ZstdReply, transfer: ArrayBuffer[]): void {
    postMessage(message, { transfer })
}

addEventListener('message', (event: MessageEvent<unknown>) => {
    const job = event.data
    if (!isZstdJob(job)) {
        return
    }
    void (async () => {
        try {
            await ready
            const pixels = decoder.decode(new Uint8Array(job.bytes), job.size)
            const buffer = new ArrayBuffer(pixels.byteLength)
            new Uint8Array(buffer).set(pixels)
            reply({ type: 'unzstd', id: job.id, pixels: buffer }, [buffer])
        } catch (error) {
            reply({ type: 'failed', id: job.id, message: String(error) }, [])
        }
    })()
})
