/**
 * The generator worker's entry point: E3.6's, with the player's edits laid over each chunk's blocks by E6.3's
 * `applyEdits` before its surface is found. This file only speaks the protocol.
 */
import { applyEdits, createColumnScratch, generateColumn } from '@cutaway/core'

import { isGenerateMessage } from './protocol.ts'
import type { GenerateFailedMessage, GeneratedMessage } from './protocol.ts'

/** Reused for every job: a worker makes one column at a time. */
const scratch = createColumnScratch()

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
        const bytes = generateColumn(
            job.seed,
            job.cx,
            job.cz,
            scratch,
            (blocks, cx, cy, cz) => {
                applyEdits(blocks, cx, cy, cz, job.edits)
            },
            job.gain,
        )
        const generateMs = performance.now() - startMs
        reply({ type: 'generated', id: job.id, bytes, generateMs }, [bytes])
    } catch (error) {
        reply({ type: 'failed', id: job.id, message: String(error) }, [])
    }
})
