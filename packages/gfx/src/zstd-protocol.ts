/** Messages to and from the texture-level decode worker. Buffers travel as transferables. */
export interface ZstdJob {
    readonly type: 'zstd'
    readonly id: number
    /** One level, compressed. Transferred. */
    readonly bytes: ArrayBuffer
    /** Its size once decompressed, from the KTX2 level index. */
    readonly size: number
}

export type ZstdReply =
    | { readonly type: 'unzstd'; readonly id: number; readonly pixels: ArrayBuffer }
    | { readonly type: 'failed'; readonly id: number; readonly message: string }

function tagOf(value: unknown): string {
    if (typeof value !== 'object' || value === null || !('type' in value)) {
        return ''
    }
    return typeof value.type === 'string' ? value.type : ''
}

export function isZstdJob(value: unknown): value is ZstdJob {
    return tagOf(value) === 'zstd'
}

export function isZstdReply(value: unknown): value is ZstdReply {
    const tag = tagOf(value)
    return tag === 'unzstd' || tag === 'failed'
}
