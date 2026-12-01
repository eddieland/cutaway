import type { HlodKind } from '@cutaway/core'
import type { DecodedChunk } from '@cutaway/stream'

/**
 * The messages between the main thread and a tile worker. One worker decodes every level of the tree: a
 * chunk, a recipe stand-in or a mesh stand-in all come back as the same upload-ready `DecodedChunk`, whose
 * buffers travel as transferables.
 */
export interface TileInitMessage {
    readonly type: 'init'
    /** The kit's mesh table, and the mesh table of its LOD levels. Each worker gets its own copies, once. */
    readonly kit: ArrayBuffer
    readonly lods: ArrayBuffer
    /** Per level of the tree: what its files are and how big a tile is. */
    readonly levels: readonly { readonly kind: HlodKind; readonly tileSizeM: number }[]
    readonly maxPartVertices: number
}

export interface TileRequest {
    readonly level: number
    /** The tile's file as downloaded. Transferred. */
    readonly bytes: ArrayBuffer
}

export interface TileMessage extends TileRequest {
    readonly type: 'tile'
    readonly id: number
}

export interface TileDecodedMessage {
    readonly type: 'decoded'
    readonly id: number
    readonly chunk: DecodedChunk
}

export interface TileFailedMessage {
    readonly type: 'failed'
    readonly id: number
    readonly message: string
}

export type ToTileWorker = TileInitMessage | TileMessage

function tagOf(value: unknown): string {
    if (typeof value !== 'object' || value === null || !('type' in value)) {
        return ''
    }
    return typeof value.type === 'string' ? value.type : ''
}

export function isToTileWorker(value: unknown): value is ToTileWorker {
    const tag = tagOf(value)
    return tag === 'init' || tag === 'tile'
}

export function isTileReply(value: unknown): value is TileDecodedMessage | TileFailedMessage {
    const tag = tagOf(value)
    return tag === 'decoded' || tag === 'failed'
}
