import { WorkerPool } from '@cutaway/stream'
import type { PoolWorker } from '@cutaway/stream'

import { isMeshReply } from './protocol.ts'
import type { MeshMessage, MeshRequest, MeshedMessage } from './protocol.ts'

export type MeshPool = WorkerPool<MeshRequest, MeshMessage, MeshedMessage>

/** Start one mesh worker. The URL form is what lets the bundler find and build the worker. */
function spawnMeshWorker(): PoolWorker<MeshMessage> {
    const worker = new Worker(new URL('./mesh-worker.ts', import.meta.url), { type: 'module' })
    return {
        post: (message, transfer) => worker.postMessage(message, transfer),
        listen(handler) {
            worker.addEventListener('message', (event: MessageEvent<unknown>) => handler(event.data))
        },
        terminate: () => worker.terminate(),
    }
}

/**
 * The worker pool Phase 3 built for decoding chunk files, given a second kind of job: mesh
 * this chunk. Jobs queue, each worker takes one at a time, and a job that is cancelled or
 * superseded is thrown away.
 */
export function createMeshPool(size: number): MeshPool {
    const workers = Array.from({ length: size }, spawnMeshWorker)
    return new WorkerPool<MeshRequest, MeshMessage, MeshedMessage>(workers, {
        // The edits are copied to the worker, not handed over: other jobs carry the same list.
        request: (id, request) => ({ message: { ...request, type: 'mesh', id }, transfer: [] }),
        reply(data) {
            if (!isMeshReply(data)) {
                return null
            }
            return data.type === 'failed' ? { id: data.id, error: data.message } : { id: data.id, result: data }
        },
    })
}
