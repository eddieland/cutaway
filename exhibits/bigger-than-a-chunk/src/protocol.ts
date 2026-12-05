/**
 * The messages between the main thread and a generator worker: E3.6's, with the settings for the structures
 * added to the request. Still a handful of numbers out, and the finished column back without a copy. No
 * structure is ever sent: the worker asks the same function the main thread would.
 */
import type { BuildSettings } from './technique.ts'

export interface GenerateRequest extends BuildSettings {
    readonly seed: number
    readonly cx: number
    readonly cz: number
}

export interface GenerateMessage extends GenerateRequest {
    readonly type: 'generate'
    readonly id: number
}

export interface GeneratedMessage {
    readonly type: 'generated'
    readonly id: number
    /** The column, as `generateColumn` wrote it. Transferred. */
    readonly bytes: ArrayBuffer
    /** Time the worker spent, by its own clock. For the HUD only. */
    readonly generateMs: number
}

export interface GenerateFailedMessage {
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

export function isGenerateMessage(value: unknown): value is GenerateMessage {
    return tagOf(value) === 'generate'
}

export function isGenerateReply(value: unknown): value is GeneratedMessage | GenerateFailedMessage {
    const tag = tagOf(value)
    return tag === 'generated' || tag === 'failed'
}
