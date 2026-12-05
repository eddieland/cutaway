/**
 * The mesh worker's entry point. All of the real work is in technique.ts: fill the chunk
 * from the terrain function, lay the edits over it, build the faces. This file only speaks
 * the protocol.
 */
import { isMeshMessage } from './protocol.ts'
import type { MeshFailedMessage, MeshedMessage } from './protocol.ts'
import { CHUNK, PADDED, applyEdits, fillChunk, meshChunk } from './technique.ts'

/** One chunk's blocks, border included. Reused for every job: a worker meshes one chunk at a time. */
const blocks = new Uint8Array(PADDED ** 3)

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
        const { id, seed, cx, cy, cz, everyFace } = job
        const solid = fillChunk(seed, cx, cy, cz, blocks) + applyEdits(blocks, cx, cy, cz, job.edits)
        const mesh = meshChunk(blocks, cx * CHUNK, cy * CHUNK, cz * CHUNK, everyFace)
        const meshMs = performance.now() - startMs
        reply({ type: 'meshed', id, cx, cy, cz, solid, everyFace, mesh, meshMs }, [
            mesh.positions.buffer,
            mesh.normals.buffer,
            mesh.uvs.buffer,
            mesh.indices.buffer,
        ])
    } catch (error) {
        reply({ type: 'failed', id: job.id, message: String(error) }, [])
    }
})
