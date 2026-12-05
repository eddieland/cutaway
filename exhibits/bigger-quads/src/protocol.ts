import type { MeshSettings, QuadMesh } from './technique.ts'

/**
 * The messages between the main thread and a mesh worker. A request names a chunk and says
 * how to mesh it; the reply carries its surface. The mesh's buffers travel as transferables,
 * so they change hands without a copy.
 */
export interface MeshRequest extends MeshSettings {
    readonly seed: number
    readonly cx: number
    readonly cy: number
    readonly cz: number
    /** Terrain roughness: how strong each finer octave is (E6.2). */
    readonly gain: number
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
    readonly mesh: QuadMesh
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
