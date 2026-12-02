import type { WebGPURenderer } from 'three/webgpu'

import { PassLedger } from '@cutaway/core'

/**
 * Times the frame pass by pass (D57). Wrap each stretch of drawing in `begin(label)` and `end()`; call `endFrame()`
 * once the frame is submitted.
 *
 * Where the device has timestamp queries, three already writes a pair around every render and compute pass it
 * encodes, into one query pool per kind, keyed by an id of its own (`r:<call>:<context>:f<frame>`). It reads them back
 * only as one total. This reads the same pools: the ids added between `begin` and `end` are that label's passes,
 * and once three has resolved the pool, each id's milliseconds are in its `timestamps` map. Nothing is added to the
 * GPU's work, and three's own total is unchanged.
 *
 * Elsewhere each label is timed on the main thread instead, and the ledger says so (`source` is 'cpu').
 */
export class PassTimer {
    readonly ledger: PassLedger

    readonly #renderer: WebGPURenderer
    #label = 0
    #startMs = 0
    /** How many ids of each pool have been given a label. */
    #renderCursor = 0
    #computeCursor = 0
    #pending = false
    #disposed = false
    /** Scratch for `#take`, so iterating a pool allocates no closure per frame. */
    #from = 0
    #index = 0
    #takeLabel = 0
    readonly #visit = (_offset: number, id: string): void => {
        if (this.#index >= this.#from) {
            this.ledger.note(id, this.#takeLabel)
        }
        this.#index += 1
    }
    readonly #lookup = (id: string): number => {
        const pool = poolOf(this.#renderer, id.startsWith('c:') ? 'compute' : 'render')
        return pool?.timestamps.get(id) ?? -1
    }

    constructor(renderer: WebGPURenderer, gpuTiming: boolean) {
        this.#renderer = renderer
        this.ledger = new PassLedger(gpuTiming ? 'gpu' : 'cpu')
        // Passes drawn before this exhibit was mounted (the art kit's warm-up, the last exhibit) are not its own.
        this.#renderCursor = poolOf(renderer, 'render')?.queryOffsets.size ?? 0
        this.#computeCursor = poolOf(renderer, 'compute')?.queryOffsets.size ?? 0
    }

    /** Everything drawn from here to `end()` is counted under `label`. Labels do not nest. */
    begin(label: string): void {
        this.#attribute(0)
        this.#label = this.ledger.label(label)
        // performance.now() measures; nothing is scheduled from it.
        this.#startMs = performance.now()
    }

    end(): void {
        if (this.ledger.source === 'cpu') {
            this.ledger.addCpuMs(this.#label, performance.now() - this.#startMs)
            return
        }
        this.#attribute(this.#label)
    }

    /** The frame is submitted: count anything unlabelled as other, close the frame, and ask for answers. */
    endFrame(): void {
        if (this.ledger.source === 'cpu') {
            this.ledger.endFrame()
            return
        }
        this.#attribute(0)
        this.ledger.endFrame()
        // three ends each pass's id with the frame number, but advances it only under its own animation loop, which
        // kit does not use. Left alone, the same pass gets the same id every frame, and a later frame overwrites an
        // earlier one in the pool. (The property is typed read-only; three itself assigns it.)
        Reflect.set(this.#renderer.info, 'frame', this.#renderer.info.frame + 1)
        if (this.#pending) {
            return
        }
        this.#pending = true
        void this.#resolve()
    }

    dispose(): void {
        this.#disposed = true
    }

    /** Give every id the pools gained since the last call to `label`. */
    #attribute(label: number): void {
        if (this.ledger.source === 'cpu') {
            return
        }
        this.#renderCursor = this.#take(poolOf(this.#renderer, 'render'), this.#renderCursor, label)
        this.#computeCursor = this.#take(poolOf(this.#renderer, 'compute'), this.#computeCursor, label)
    }

    #take(pool: QueryPool | null, cursor: number, label: number): number {
        if (pool === null) {
            return 0
        }
        const size = pool.queryOffsets.size
        // The pool was emptied by a resolve (ours, or three's own when it fills): start again from its first id.
        this.#from = cursor > size ? 0 : cursor
        this.#index = 0
        this.#takeLabel = label
        if (this.#from < size) {
            pool.queryOffsets.forEach(this.#visit)
        }
        return size
    }

    async #resolve(): Promise<void> {
        const renderer = this.#renderer
        try {
            // Each call empties its pool before its first await, so the cursors restart from what is left.
            const render = renderer.resolveTimestampsAsync('render')
            const compute = poolOf(renderer, 'compute') === null ? null : renderer.resolveTimestampsAsync('compute')
            this.#renderCursor = poolOf(renderer, 'render')?.queryOffsets.size ?? 0
            this.#computeCursor = poolOf(renderer, 'compute')?.queryOffsets.size ?? 0
            await render
            await compute
            if (!this.#disposed) {
                this.ledger.settle(this.#lookup)
            }
        } catch {
            // A lost device or a refused read leaves the last values in place.
        }
        this.#pending = false
    }
}

/** The parts of three's timestamp query pool this reads. */
interface QueryPool {
    readonly queryOffsets: Map<string, number>
    readonly timestamps: Map<string, number>
}

function isQueryPool(value: unknown): value is QueryPool {
    return (
        typeof value === 'object' &&
        value !== null &&
        'queryOffsets' in value &&
        value.queryOffsets instanceof Map &&
        'timestamps' in value &&
        value.timestamps instanceof Map
    )
}

/** three's pool for one kind of pass, once its first pass of that kind has been timed. */
function poolOf(renderer: WebGPURenderer, kind: 'render' | 'compute'): QueryPool | null {
    const pools: unknown = 'timestampQueryPool' in renderer.backend ? renderer.backend.timestampQueryPool : null
    if (typeof pools !== 'object' || pools === null || !(kind in pools)) {
        return null
    }
    const pool: unknown = kind === 'render' ? Reflect.get(pools, 'render') : Reflect.get(pools, 'compute')
    return isQueryPool(pool) ? pool : null
}
