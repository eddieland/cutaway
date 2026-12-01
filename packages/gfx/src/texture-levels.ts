import {
    DataTexture,
    LinearFilter,
    LinearMipmapLinearFilter,
    RGBAFormat,
    RepeatWrapping,
    SRGBColorSpace,
    UnsignedByteType,
} from 'three'
import type { CompressedTextureMipmap } from 'three'

import { WorkerPool } from '@cutaway/stream'
import type { LevelDecoder, PoolWorker, TextureStreamer } from '@cutaway/stream'

import { isZstdReply } from './zstd-protocol.ts'
import type { ZstdJob } from './zstd-protocol.ts'

/**
 * The GPU half of texture streaming. The streamer (`stream/textures.ts`) decides which levels each texture holds;
 * this turns what it holds into a texture three can sample.
 *
 * A texture holds its levels from `finest` down to one texel. When that changes, a new GPU texture is made at the
 * finest level's size with the others as its mip chain, and the old one is freed. The coarse levels are uploaded
 * again each time, about a third more than the new level alone: the price of a graphics API with no sparse or
 * partially resident textures, which is what WebGPU and WebGL 2 are.
 */
export class MipTextures {
    /** The texture to sample for each slot: a flat placeholder until its first levels arrive. */
    readonly textures: DataTexture[]
    /** Bytes on the GPU for each slot, by the size of its levels. */
    readonly bytes: Float64Array
    /** Rebuilds so far, for the HUD. */
    rebuilds = 0

    readonly #placeholder: DataTexture
    readonly #onSwap: (slot: number, texture: DataTexture) => void

    constructor(
        count: number,
        placeholderRgb: readonly [number, number, number],
        onSwap: (slot: number, texture: DataTexture) => void,
    ) {
        const [r, g, b] = placeholderRgb
        this.#placeholder = new DataTexture(Uint8Array.from([r, g, b, 255]), 1, 1, RGBAFormat, UnsignedByteType)
        this.#placeholder.name = 'mip-placeholder'
        this.#placeholder.colorSpace = SRGBColorSpace
        this.#placeholder.needsUpdate = true
        this.textures = Array.from({ length: count }, () => this.#placeholder)
        this.bytes = new Float64Array(count)
        this.#onSwap = onSwap
    }

    /**
     * Rebuild the textures whose levels changed, at most `maxPerFrame` of them: each is an upload of up to 21 MB,
     * so they are spread over frames. Returns how many were rebuilt.
     */
    sync(streamer: TextureStreamer, maxPerFrame: number): number {
        let rebuilt = 0
        for (let t = 0; t < streamer.count && rebuilt < maxPerFrame; t++) {
            if (streamer.dirty[t] !== 1) {
                continue
            }
            streamer.dirty[t] = 0
            this.#rebuild(t, streamer)
            rebuilt += 1
        }
        return rebuilt
    }

    /** The flat texture every slot shows before its first levels arrive. */
    get placeholder(): DataTexture {
        return this.#placeholder
    }

    /** Back to the placeholder everywhere, freeing every texture: for a streamer that starts again. */
    reset(): void {
        for (let slot = 0; slot < this.textures.length; slot++) {
            const old = this.textures[slot]
            this.textures[slot] = this.#placeholder
            this.bytes[slot] = 0
            this.#onSwap(slot, this.#placeholder)
            if (old !== undefined && old !== this.#placeholder) {
                old.dispose()
            }
        }
    }

    dispose(): void {
        for (const texture of this.textures) {
            texture.dispose()
        }
        this.#placeholder.dispose()
    }

    #rebuild(slot: number, streamer: TextureStreamer): void {
        const finest = streamer.finest[slot] ?? -1
        const levels = streamer.index[slot]?.levels ?? []
        const held = streamer.pixels[slot] ?? []
        const old = this.textures[slot]
        let next = this.#placeholder
        let bytes = 0
        const first = held[finest]
        const width = levels[finest]?.width ?? 0
        if (finest >= 0 && finest < levels.length && first !== null && first !== undefined) {
            next = new DataTexture(first, width, width, RGBAFormat, UnsignedByteType)
            next.name = `mip-texture-${slot}`
            const mipmaps: CompressedTextureMipmap[] = []
            for (let l = finest; l < levels.length; l++) {
                const data = held[l]
                const size = levels[l]?.width ?? 1
                if (data !== null && data !== undefined) {
                    mipmaps.push({ data, width: size, height: size })
                    bytes += data.byteLength
                }
            }
            next.mipmaps = mipmaps
            next.colorSpace = SRGBColorSpace
            next.generateMipmaps = false
            next.minFilter = LinearMipmapLinearFilter
            next.magFilter = LinearFilter
            next.wrapS = RepeatWrapping
            next.wrapT = RepeatWrapping
            next.anisotropy = 4
            next.needsUpdate = true
        }
        this.textures[slot] = next
        this.bytes[slot] = bytes
        this.rebuilds += 1
        this.#onSwap(slot, next)
        if (old !== undefined && old !== this.#placeholder) {
            old.dispose()
        }
    }
}

function spawnZstdWorker(): PoolWorker<ZstdJob> {
    const worker = new Worker(new URL('./zstd-worker.ts', import.meta.url), { type: 'module' })
    return {
        post: (message, transfer) => worker.postMessage(message, transfer),
        listen(handler) {
            worker.addEventListener('message', (event: MessageEvent<unknown>) => handler(event.data))
        },
        terminate: () => worker.terminate(),
    }
}

/** A decoder for the texture streamer: Zstandard in `size` workers, off the main thread. */
export function createLevelDecoder(size: number): { decode: LevelDecoder; dispose: () => void } {
    const workers = Array.from({ length: size }, spawnZstdWorker)
    const pool = new WorkerPool<{ bytes: ArrayBuffer; size: number }, ZstdJob, ArrayBuffer>(workers, {
        request: (id, request) => ({
            message: { type: 'zstd', id, bytes: request.bytes, size: request.size },
            transfer: [request.bytes],
        }),
        reply(data) {
            if (!isZstdReply(data)) {
                return null
            }
            return data.type === 'failed' ? { id: data.id, error: data.message } : { id: data.id, result: data.pixels }
        },
    })
    return {
        async decode(compressed, uncompressedBytes, signal) {
            // A copy: the level is a view into a range that may hold other levels, which must not be detached.
            const bytes = new Uint8Array(compressed).buffer
            return new Uint8Array(await pool.run({ bytes, size: uncompressedBytes }, signal))
        },
        dispose: () => pool.dispose(),
    }
}
