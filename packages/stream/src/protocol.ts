import type { DecodedChunk } from './expand.ts'

/**
 * The messages between the main thread and a decode worker. Plain objects with a `type`
 * tag; buffers travel as transferables, so a decoded chunk changes hands without a copy.
 * `SharedArrayBuffer` is not used (decision D11).
 */
export interface InitMessage {
    readonly type: 'init'
    /** The kit's mesh table. Each worker gets its own copy, once. */
    readonly kit: ArrayBuffer
    readonly chunkSizeM: number
    readonly maxPartVertices: number
    readonly occlusion: boolean
}

export interface DecodeMessage {
    readonly type: 'decode'
    readonly id: number
    /** The chunk file as downloaded. Transferred. */
    readonly bytes: ArrayBuffer
}

export interface DecodedMessage {
    readonly type: 'decoded'
    readonly id: number
    /** Its vertex and index buffers are transferred. */
    readonly chunk: DecodedChunk
    /** Time the worker spent, by its own clock. For the HUD only. */
    readonly decodeMs: number
}

export interface FailedMessage {
    readonly type: 'failed'
    readonly id: number
    readonly message: string
}

export type ToWorker = InitMessage | DecodeMessage
export type FromWorker = DecodedMessage | FailedMessage

function tagOf(value: unknown): string {
    if (typeof value !== 'object' || value === null || !('type' in value)) {
        return ''
    }
    return typeof value.type === 'string' ? value.type : ''
}

export function isToWorker(value: unknown): value is ToWorker {
    const tag = tagOf(value)
    return tag === 'init' || tag === 'decode'
}

export function isFromWorker(value: unknown): value is FromWorker {
    const tag = tagOf(value)
    return tag === 'decoded' || tag === 'failed'
}

/** The buffers of a decoded chunk, for the transfer list of `postMessage`. */
export function transferList(chunk: DecodedChunk): ArrayBuffer[] {
    const list: ArrayBuffer[] = []
    for (const part of chunk.parts) {
        list.push(part.vertices.buffer, part.indices.buffer)
    }
    return list
}
