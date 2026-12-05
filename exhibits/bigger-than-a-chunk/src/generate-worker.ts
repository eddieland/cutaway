/**
 * The generator worker's entry point: E3.6's, with `buildStructures` from technique.ts run on each chunk's blocks
 * before its surface is found. This file only speaks the protocol.
 */
import { createColumnScratch, generateColumn } from '@cutaway/core'

import { isGenerateMessage } from './protocol.ts'
import type { GenerateFailedMessage, GeneratedMessage } from './protocol.ts'
import { buildStructures, createReach } from './technique.ts'

/** Reused for every job: a worker makes one column at a time. */
const scratch = createColumnScratch()
const reach = createReach()

function reply(message: GeneratedMessage | GenerateFailedMessage, transfer: ArrayBuffer[]): void {
    postMessage(message, { transfer })
}

addEventListener('message', (event: MessageEvent<unknown>) => {
    const job = event.data
    if (!isGenerateMessage(job)) {
        return
    }
    try {
        // The clock only measures the work, for the HUD. Nothing is scheduled from it.
        const startMs = performance.now()
        const bytes = generateColumn(job.seed, job.cx, job.cz, scratch, (blocks, cx, cy, cz) => {
            buildStructures(job.seed, job, cx, cy, cz, blocks, reach)
        })
        const generateMs = performance.now() - startMs
        reply({ type: 'generated', id: job.id, bytes, generateMs }, [bytes])
    } catch (error) {
        reply({ type: 'failed', id: job.id, message: String(error) }, [])
    }
})
