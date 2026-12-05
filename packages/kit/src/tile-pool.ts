import { WorkerPool } from '@cutaway/stream'
import type { DecodedChunk, PoolWorker } from '@cutaway/stream'

import { isTileReply } from './tile-protocol.ts'
import type { TileInitMessage, TileRequest, ToTileWorker } from './tile-protocol.ts'

export type TilePool = WorkerPool<TileRequest, ToTileWorker, DecodedChunk>

/** Start one tile worker. The URL form is what lets the bundler find and build the worker. */
function spawnTileWorker(): PoolWorker<ToTileWorker> {
    const worker = new Worker(new URL('./tile-worker.ts', import.meta.url), { type: 'module' })
    return {
        post: (message, transfer) => worker.postMessage(message, transfer),
        listen(handler) {
            worker.addEventListener('message', (event: MessageEvent<unknown>) => handler(event.data))
        },
        terminate: () => worker.terminate(),
    }
}

/**
 * E3.3's worker pool, with tiles of any level as its jobs. One pool serves every level's streamer, so the
 * levels share the workers as they share the network.
 */
export function createTilePool(size: number, init: Omit<TileInitMessage, 'type'>): TilePool {
    const workers = Array.from({ length: size }, () => {
        const worker = spawnTileWorker()
        // Each worker owns its copies of the two mesh tables; the originals stay usable on this thread.
        const kit = structuredClone(init.kit)
        const lods = structuredClone(init.lods)
        worker.post({ ...init, type: 'init', kit, lods }, [kit, lods])
        return worker
    })
    return new WorkerPool<TileRequest, ToTileWorker, DecodedChunk>(workers, {
        request: (id, request) => ({ message: { ...request, type: 'tile', id }, transfer: [request.bytes] }),
        reply(data) {
            if (!isTileReply(data)) {
                return null
            }
            return data.type === 'failed' ? { id: data.id, error: data.message } : { id: data.id, result: data.chunk }
        },
    })
}
