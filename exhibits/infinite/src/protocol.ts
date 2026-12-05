/**
 * The messages between the main thread and a generator worker. A request is three numbers;
 * the reply is the finished column, handed over without a copy.
 */
export interface GenerateRequest {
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
