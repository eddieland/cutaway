/**
 * E10 First Frame: startup is the first streaming problem.
 *
 * Before anything is on screen, something has to arrive. The question is what, and in what
 * order. Ship the page as one bundle and the answer is "everything, then a picture". Split
 * it into files, ask for them in order of how soon each one lets you draw something, and
 * the answer becomes "a little, then a picture, then a better one".
 *
 * Three ideas, in the order they appear below:
 *
 *   1. A manifest with priorities. Each file says how big it is and what it unlocks. The
 *      order is the design: the file that unlocks the first pixels goes first.
 *   2. A loader that follows it: the page first and alone (nothing can ask for anything
 *      until the page's own code has arrived), then the rest in order, a few at a time.
 *   3. Placeholders. What is drawn depends only on what has arrived: boxes when only the
 *      layout is here, real shapes when the models are, colour and light when those are.
 *
 * Nothing here knows about the GPU. The loader talks to a `Transport`, so the same code runs
 * against the real network or the simulated one, and the tests run it in plain Node.
 *
 * A note on `!`: TypeScript cannot prove a typed-array index is in range, so reads are marked
 * with `!`. It means "this index exists" and costs nothing at run time.
 */
import type { MeshSource } from '@cutaway/core'
import type { Transport } from '@cutaway/stream'

/** What a file lets the page draw once it is here. */
export type Unlock = 'page' | 'layout' | 'shapes' | 'colour' | 'light'
export const UNLOCKS: readonly Unlock[] = ['page', 'layout', 'shapes', 'colour', 'light']

export interface LoadFile {
    /** Also its URL on the transport. */
    readonly id: string
    readonly label: string
    readonly bytes: number
    /** What arrives with this file. One thing for a staged file; everything for the bundle. */
    readonly unlocks: readonly Unlock[]
}

/** The sizes the manifest is built from. The exhibit reads them from the real files. */
export interface LoadSizes {
    /** The HTML, the stylesheet and the script that runs before the first frame, as served. */
    readonly pageBytes: number
    /** The world's manifest and the recipes of the chunks in view: where everything stands. */
    readonly layoutBytes: number
    /** The art kit's mesh table: what everything looks like. */
    readonly shapesBytes: number
    /** The kit's one palette texture. */
    readonly colourBytes: number
    /** The code that bakes and shades light: the decode worker. */
    readonly lightBytes: number
}

/**
 * Step 1. The manifest, in priority order.
 *
 * The order answers "what would improve the picture soonest?". Code first, because without
 * it there is no page. Then the layout: it is tiny, and with it every building can be drawn
 * as a box in its place. Then the models, which are most of the bytes. Colour and light
 * improve a picture that is already there, so they can wait.
 */
export function stagedManifest(sizes: LoadSizes): LoadFile[] {
    return [
        { id: 'page', label: 'page and code', bytes: sizes.pageBytes, unlocks: ['page'] },
        { id: 'layout', label: 'layout', bytes: sizes.layoutBytes, unlocks: ['layout'] },
        { id: 'shapes', label: 'models', bytes: sizes.shapesBytes, unlocks: ['shapes'] },
        { id: 'colour', label: 'palette', bytes: sizes.colourBytes, unlocks: ['colour'] },
        { id: 'light', label: 'lighting code', bytes: sizes.lightBytes, unlocks: ['light'] },
    ]
}

/** The break-it switch: the same bytes as one file. Nothing is unlocked until all of it is here. */
export function bundledManifest(sizes: LoadSizes): LoadFile[] {
    const bytes = stagedManifest(sizes).reduce((sum, file) => sum + file.bytes, 0)
    return [{ id: 'bundle', label: 'one big bundle', bytes, unlocks: UNLOCKS }]
}

/** How far the transport has got with a URL, 0 to 1, or -1 if it is not in flight. */
export type Progress = (url: string) => number

/**
 * Step 2. The loader.
 *
 * `step` is called once per simulation step, after the transport has been moved on. It
 * notes what arrived, then starts what may start. Promises deliver the bytes, but only leave
 * a note; every decision is made inside `step`, in a fixed order, so a load with the same
 * seed is the same load every time.
 */
export class StagedLoad {
    readonly files: readonly LoadFile[]
    /** Requests in flight at once, after the page itself. */
    readonly parallel: number
    /** Per file, in seconds since the load began. -1 until it happens. */
    readonly startedAtS: Float64Array
    readonly firstByteAtS: Float64Array
    readonly arrivedAtS: Float64Array
    timeS = 0
    arrivedBytes = 0
    readonly #transport: Transport
    readonly #progress: Progress
    readonly #signal: AbortSignal
    readonly #inbox: number[] = []

    constructor(
        transport: Transport,
        progress: Progress,
        files: readonly LoadFile[],
        parallel: number,
        signal: AbortSignal,
    ) {
        this.files = files
        this.parallel = Math.max(1, parallel)
        this.startedAtS = new Float64Array(files.length).fill(-1)
        this.firstByteAtS = new Float64Array(files.length).fill(-1)
        this.arrivedAtS = new Float64Array(files.length).fill(-1)
        this.#transport = transport
        this.#progress = progress
        this.#signal = signal
    }

    step(dtS: number): void {
        this.timeS += dtS
        // What finished since the last step.
        for (const index of this.#inbox) {
            this.arrivedAtS[index] = this.timeS
            this.arrivedBytes += this.files[index]!.bytes
        }
        this.#inbox.length = 0

        let inFlight = 0
        for (let i = 0; i < this.files.length; i++) {
            const waiting = this.startedAtS[i]! >= 0 && this.arrivedAtS[i]! < 0
            inFlight += waiting ? 1 : 0
            // The first byte: the end of the wait that latency imposes on every request.
            if (waiting && this.firstByteAtS[i]! < 0 && this.#progress(this.files[i]!.id) > 0) {
                this.firstByteAtS[i] = this.timeS
            }
        }
        // The first file is the page. Until it is here there is no code to ask for the rest.
        const cap = this.arrivedAtS[0]! < 0 ? 1 : this.parallel
        for (let i = 0; i < this.files.length && inFlight < cap; i++) {
            if (this.startedAtS[i]! < 0 && (i === 0 || this.arrivedAtS[0]! >= 0)) {
                this.startedAtS[i] = this.timeS
                inFlight += 1
                void this.#fetch(i)
            }
        }
    }

    /** The promise side of a request. It decides nothing: it leaves a note for `step`. */
    async #fetch(index: number): Promise<void> {
        try {
            await this.#transport.fetch(this.files[index]!.id, null, this.#signal)
            this.#inbox.push(index)
        } catch {
            // Aborted: the load was replaced by another, or the exhibit closed.
        }
    }

    /** Has the file that unlocks this arrived? */
    has(unlock: Unlock): boolean {
        return this.unlockedAtS(unlock) >= 0
    }

    /** When the file that unlocks this arrived, or -1. */
    unlockedAtS(unlock: Unlock): number {
        for (let i = 0; i < this.files.length; i++) {
            if (this.files[i]!.unlocks.includes(unlock)) {
                return this.arrivedAtS[i]!
            }
        }
        return -1
    }

    get done(): boolean {
        return this.arrivedAtS.every((at) => at >= 0)
    }

    /** How much of file `index` is here, 0 to 1. */
    fraction(index: number): number {
        if (this.arrivedAtS[index]! >= 0) {
            return 1
        }
        return Math.max(0, this.#progress(this.files[index]!.id))
    }
}

/** What is on screen. Each flag is one visible improvement. */
export interface Picture {
    /** The stage and its streets: drawn by code alone, so they are the first pixels. */
    ground: boolean
    /** A grey box where each building will stand. */
    blocks: boolean
    /** The real models, replacing the boxes. */
    shapes: boolean
    colour: boolean
    light: boolean
}

/**
 * Step 3. What to draw with what has arrived.
 *
 * This is the placeholder rule, and the whole of "staged". The picture is a function of the
 * files that are here, never of the order they came in. `has` answers "is the file that
 * unlocks this here yet?". Colour and light need the shapes they belong to: a palette that
 * arrives before its models waits.
 */
export function pictureFor(has: (unlock: Unlock) => boolean, out: Picture): Picture {
    const page = has('page')
    const shapes = page && has('layout') && has('shapes')
    out.ground = page
    out.blocks = page && has('layout') && !shapes
    out.shapes = shapes
    out.colour = shapes && has('colour')
    out.light = shapes && has('light')
    return out
}

/** How many of the five improvements are on screen: 0 is a blank page, 5 the finished picture. */
export function stageOf(picture: Picture): number {
    if (!picture.ground) {
        return 0
    }
    if (!picture.blocks && !picture.shapes) {
        return 1
    }
    return 2 + Number(picture.shapes) + Number(picture.colour) + Number(picture.light)
}

/**
 * A placeholder: the box that bounds a model, as a mesh in the kit's vertex layout (position,
 * normal, uv). The layout file carries one of these per model: six numbers each, so a building
 * can be drawn the right size, in the right place, before its 600 kB of shape has arrived.
 */
export function boxMesh(min: ArrayLike<number>, max: ArrayLike<number>): MeshSource {
    const vertices = new Float32Array(24 * 8)
    const indices = new Uint16Array(36)
    for (let face = 0; face < 6; face++) {
        const axis = face >> 1
        const positive = (face & 1) === 0
        const u = (axis + 1) % 3
        const v = (axis + 2) % 3
        for (let corner = 0; corner < 4; corner++) {
            const at = (face * 4 + corner) * 8
            // Round the face: (0,0) (1,0) (1,1) (0,1), the other way round when it looks along -axis.
            const alongU = positive ? corner === 1 || corner === 2 : corner >= 2
            const alongV = positive ? corner >= 2 : corner === 1 || corner === 2
            vertices[at + axis] = positive ? max[axis]! : min[axis]!
            vertices[at + u] = alongU ? max[u]! : min[u]!
            vertices[at + v] = alongV ? max[v]! : min[v]!
            vertices[at + 3 + axis] = positive ? 1 : -1
        }
        indices.set([face * 4, face * 4 + 1, face * 4 + 2, face * 4, face * 4 + 2, face * 4 + 3], face * 6)
    }
    return { vertices, indices, min: [min[0]!, min[1]!, min[2]!], max: [max[0]!, max[1]!, max[2]!] }
}
