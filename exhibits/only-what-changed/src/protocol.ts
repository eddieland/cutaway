/**
 * The messages between the main thread and a generator worker: E3.6's, with what makes this world not quite a
 * function of position. A request carries the terrain's one changeable constant and the edits that fall in the
 * chunk; the reply is the finished column, handed over without a copy.
 */
export interface GenerateRequest {
    readonly seed: number
    readonly cx: number
    readonly cz: number
    /** The terrain's roughness: the generator's version, in effect. */
    readonly gain: number
    /** The player's edits in this chunk and its border: x, y, z, block for each, in world blocks. */
    readonly edits: Int32Array<ArrayBuffer>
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
