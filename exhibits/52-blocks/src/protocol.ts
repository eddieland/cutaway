import type { ChunkMesh } from './technique.ts'

/**
 * The messages between the main thread and a mesh worker. A request names a chunk; the reply
 * carries its surface. The mesh's buffers travel as transferables, so they change hands
 * without a copy.
 */
export interface MeshRequest {
    readonly seed: number
    readonly cx: number
    readonly cy: number
    readonly cz: number
    /** The break-it switch: build all six faces of every solid block. */
    readonly everyFace: boolean
    /** Every dug or placed block, as (x, y, z, block). The worker uses the ones that touch this chunk. */
    readonly edits: Int32Array
}

export interface MeshMessage extends MeshRequest {
    readonly type: 'mesh'
    readonly id: number
}

export interface MeshedMessage {
    readonly type: 'meshed'
    readonly id: number
    readonly cx: number
    readonly cy: number
    readonly cz: number
    /** Solid blocks in the chunk, edits included. */
    readonly solid: number
    readonly everyFace: boolean
    readonly mesh: ChunkMesh
    /** Time the worker spent filling and meshing, by its own clock. For the HUD only. */
    readonly meshMs: number
}

export interface MeshFailedMessage {
    readonly type: 'failed'
    readonly id: number
    readonly message: string
}

function tagOf(value: unknown): string {
    if (typeof value !== 'object' || value === null || !('type' in value)) {
        return ''
    }
    return typeof value.type === 'string' ? value.type : ''
}

export function isMeshMessage(value: unknown): value is MeshMessage {
    return tagOf(value) === 'mesh'
}

export function isMeshReply(value: unknown): value is MeshedMessage | MeshFailedMessage {
    const tag = tagOf(value)
    return tag === 'meshed' || tag === 'failed'
}
