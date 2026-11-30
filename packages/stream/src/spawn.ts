import type { WorkerLike } from './worker-pool.ts'

/**
 * Start one decode worker. Browser only: this is the single place in the package that
 * needs a `Worker`. The URL form below is what lets the bundler find and build the worker.
 */
export function spawnDecodeWorker(): WorkerLike {
    const worker = new Worker(new URL('./decode-worker.ts', import.meta.url), { type: 'module' })
    return {
        post: (message, transfer) => worker.postMessage(message, transfer),
        listen(handler) {
            worker.addEventListener('message', (event: MessageEvent<unknown>) => handler(event.data))
        },
        terminate: () => worker.terminate(),
    }
}
