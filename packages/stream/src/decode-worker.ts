/**
 * The decode worker's entry point. It holds the kit's mesh table and turns chunk files
 * into upload-ready vertices, one at a time. All of the real work is `expandChunk`; this
 * file only speaks the protocol.
 */
import { parseChunkRecipe, parseMeshTable } from '@cutaway/core'
import type { MeshTable } from '@cutaway/core'

import { expandChunk } from './expand.ts'
import { isToWorker, transferList } from './protocol.ts'
import type { FromWorker, InitMessage } from './protocol.ts'

let kit: MeshTable | null = null
let settings: InitMessage | null = null

function reply(message: FromWorker, transfer: ArrayBuffer[]): void {
    postMessage(message, { transfer })
}

addEventListener('message', (event: MessageEvent<unknown>) => {
    const message = event.data
    if (!isToWorker(message)) {
        return
    }
    if (message.type === 'init') {
        kit = parseMeshTable(message.kit)
        settings = message
        return
    }
    try {
        if (kit === null || settings === null) {
            throw new Error('decode before init')
        }
        const { chunkSizeM, maxPartVertices, occlusion } = settings
        // The clock only measures the work, for the HUD. Nothing is scheduled from it.
        const startMs = performance.now()
        const recipe = parseChunkRecipe(message.bytes, chunkSizeM)
        const chunk = expandChunk(recipe, kit, { chunkSizeM, maxPartVertices, occlusion })
        const decodeMs = performance.now() - startMs
        reply({ type: 'decoded', id: message.id, chunk, decodeMs }, transferList(chunk))
    } catch (error) {
        reply({ type: 'failed', id: message.id, message: String(error) }, [])
    }
})
