import { WorkerPool } from '@cutaway/stream'
import type { PoolWorker } from '@cutaway/stream'

import { isBuildReply } from './protocol.ts'
import type { BuildMessage, BuildRequest, BuildResult } from './protocol.ts'

export type Builder = WorkerPool<BuildRequest, BuildMessage, BuildResult>

/** Start the build worker. The URL form is what lets the bundler find and build the worker. */
function spawnBuildWorker(): PoolWorker<BuildMessage> {
    const worker = new Worker(new URL('./build-worker.ts', import.meta.url), { type: 'module' })
    return {
        post: (message, transfer) => worker.postMessage(message, transfer),
        listen(handler) {
            worker.addEventListener('message', (event: MessageEvent<unknown>) => handler(event.data))
        },
        terminate: () => worker.terminate(),
    }
}

/**
 * One worker, on the pool Phase 3 built. One, because it keeps the town it scattered and
 * builds the structures from that copy: a second worker would not have it.
 */
export function createBuilder(): Builder {
    return new WorkerPool<BuildRequest, BuildMessage, BuildResult>([spawnBuildWorker()], {
        request: (id, request) => ({ message: { ...request, type: 'build', id }, transfer: [] }),
        reply(data) {
            if (!isBuildReply(data)) {
                return null
            }
            return data.type === 'failed' ? { id: data.id, error: data.message } : { id: data.id, result: data.result }
        },
    })
}
