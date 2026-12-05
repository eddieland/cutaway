/**
 * The mesh worker's entry point. The real work is elsewhere: `fillChunk` (E6.3) fills the
 * chunk from the terrain function and technique.ts meshes it. This file only speaks the
 * protocol.
 */
import { CHUNK, PADDED, QuadList, fillChunk } from '@cutaway/core'

import { isMeshMessage } from './protocol.ts'
import type { MeshFailedMessage, MeshedMessage } from './protocol.ts'
import { meshChunkQuads } from './technique.ts'

/** One chunk's blocks, border included, and its quads. Reused: a worker meshes one chunk at a time. */
const blocks = new Uint8Array(PADDED ** 3)
const quads = new QuadList()

function reply(message: MeshedMessage | MeshFailedMessage, transfer: ArrayBuffer[]): void {
    postMessage(message, { transfer })
}

addEventListener('message', (event: MessageEvent<unknown>) => {
    const job = event.data
    if (!isMeshMessage(job)) {
        return
    }
    try {
        // The clock only measures the work, for the HUD. Nothing is scheduled from it.
        const startMs = performance.now()
        const { id, seed, cx, cy, cz } = job
        fillChunk(seed, cx, cy, cz, blocks, job.gain)
        const mesh = meshChunkQuads(blocks, cx * CHUNK, cy * CHUNK, cz * CHUNK, job, quads)
        const meshMs = performance.now() - startMs
        reply({ type: 'meshed', id, cx, cy, cz, mesh, meshMs }, [
            mesh.positions.buffer,
            mesh.normals.buffer,
            mesh.uvs.buffer,
            mesh.rects.buffer,
            mesh.indices.buffer,
        ])
    } catch (error) {
        reply({ type: 'failed', id: job.id, message: String(error) }, [])
    }
})
