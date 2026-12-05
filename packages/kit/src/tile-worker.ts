/**
 * The tile worker's entry point. It turns a tile's file into vertices, whatever the tile's level:
 *
 *   chunk, recipe   a recipe, expanded against the kit and its LOD levels (`expandChunk`, as E3.3's decode
 *                   worker does), with ambient occlusion baked so near and far tiles are shaded alike.
 *   mesh            geometry already, copied out of the file.
 *
 * All of the real work is in `stream` and `core`; this file only speaks the protocol.
 */
import { concatMeshTables, parseChunkRecipe, parseMeshTable, parseTileMesh } from '@cutaway/core'
import type { MeshTable } from '@cutaway/core'
import { expandChunk, transferList } from '@cutaway/stream'
import type { DecodedChunk } from '@cutaway/stream'

import { isToTileWorker } from './tile-protocol.ts'
import type { TileDecodedMessage, TileFailedMessage, TileInitMessage } from './tile-protocol.ts'

let table: MeshTable | null = null
let settings: TileInitMessage | null = null

function reply(message: TileDecodedMessage | TileFailedMessage, transfer: ArrayBuffer[]): void {
    postMessage(message, { transfer })
}

addEventListener('message', (event: MessageEvent<unknown>) => {
    const message = event.data
    if (!isToTileWorker(message)) {
        return
    }
    if (message.type === 'init') {
        // A recipe stand-in numbers its models through the kit and then through every LOD level.
        table = concatMeshTables(parseMeshTable(message.kit), parseMeshTable(message.lods))
        settings = message
        return
    }
    try {
        const level = settings?.levels[message.level]
        if (table === null || settings === null || level === undefined) {
            throw new Error('tile before init')
        }
        if (level.kind === 'mesh') {
            // A mesh stand-in belongs to no one chunk or district: the streamer knows which tile this is.
            const chunk: DecodedChunk = { ...parseTileMesh(message.bytes), cx: 0, cz: 0, district: 0 }
            reply({ type: 'decoded', id: message.id, chunk }, transferList(chunk))
            return
        }
        const recipe = parseChunkRecipe(message.bytes, level.tileSizeM)
        const chunk = expandChunk(recipe, table, {
            chunkSizeM: level.tileSizeM,
            maxPartVertices: settings.maxPartVertices,
            occlusion: true,
        })
        reply({ type: 'decoded', id: message.id, chunk }, transferList(chunk))
    } catch (error) {
        reply({ type: 'failed', id: message.id, message: String(error) }, [])
    }
})
