/** Spike S3's worker: decodes each candidate format off the main thread and reports back. */
import { runSpike } from '@cutaway/spike-s3'
import type { SpikeSample } from '@cutaway/spike-s3'

interface SpikeJob {
    kit: ArrayBuffer
    samples: SpikeSample[]
    chunkSizeM: number
    rounds: number
}

function isJob(value: unknown): value is SpikeJob {
    return typeof value === 'object' && value !== null && 'kit' in value && 'samples' in value
}

addEventListener('message', (event: MessageEvent<unknown>) => {
    const job = event.data
    if (!isJob(job)) {
        return
    }
    void runSpike(job.kit, job.samples, job.chunkSizeM, job.rounds).then(
        (rows) => postMessage({ rows }),
        (error: unknown) => postMessage({ error: String(error) }),
    )
})
