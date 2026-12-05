/**
 * E2.1 The Draw Call Tax: every draw call costs CPU time, however little it draws.
 *
 * A draw call is the renderer telling the GPU "draw this mesh, with this material, with
 * these settings". Before it can say so it has work to do on the CPU: find the object's
 * pipeline, bind its buffers and textures, update its uniforms, check what changed since the
 * last call. That work is about the same whether the call draws one triangle or a million.
 * So the bill for a frame has a part that follows how many *calls* there are, whatever is in
 * them, and that part is the tax.
 *
 * Instancing is how to stop paying it: one call that says "draw this mesh 20,000 times, and
 * here is a table of where". The GPU does the same work as before; the CPU does one call's
 * worth.
 *
 * This exhibit draws the same 20,000 objects either way and lets you choose how many go in
 * each call. Nothing about the picture changes. The instancing itself is in
 * packages/gfx/src/instances.ts (decision D12: instances are looked up through a list held in
 * a texture). This file is the arithmetic around it: how a count is cut into calls, and how
 * the tax is read off the measurements.
 *
 * A note on `!`: TypeScript cannot prove a typed-array index is in range, so reads are marked
 * with `!`. It means "this index exists" and costs nothing at run time.
 */
import { createRng, sortByKind } from '@cutaway/core'
import type { LoosePlacement, Placement } from '@cutaway/core'

/** The kit models in the park, and how many of each: 20,000 objects of three kinds. */
export const PARK_KINDS = ['bush', 'bench', 'streetlight'] as const
export const PARK_COUNTS = [17_000, 2000, 1000] as const
export const PARK_TOTAL = 20_000
export const PARK_RADIUS_M = 60

/**
 * The most draw calls the exhibit will ever make of one kind of object. This is the cap on
 * the worst case: one call per object would be 20,000 calls, and a phone asked for that
 * stops answering. Two thousand is enough to see the line and still be able to turn it off.
 */
export const MAX_DRAWS_PER_KIND = 1700

/** The slider's positions: objects per draw call, from "all of them" down to the cap. */
export const PER_DRAW_STEPS = [20_000, 10_000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10] as const

/**
 * Step 1. Cut `count` objects into draw calls of at most `perDraw` each.
 *
 * Returns how many calls that takes. If it would be more than `maxDraws`, the calls are made
 * bigger instead: that is the cap. `packages/gfx`'s `InstanceSet.setPerDraw` does this same
 * sum when it lays its meshes out; a test keeps the two in step by counting.
 */
export function drawsFor(count: number, perDraw: number, maxDraws: number): number {
    if (count === 0) {
        return 0
    }
    return Math.min(maxDraws, Math.max(1, Math.ceil(count / perDraw)))
}

/** The whole park's draw calls at one slider position: each kind is cut up separately. */
export function parkDraws(perDraw: number): number {
    let draws = 0
    for (const count of PARK_COUNTS) {
        draws += drawsFor(count, perDraw, MAX_DRAWS_PER_KIND)
    }
    return draws
}

/** The park: three kinds of object scattered over a disk, sorted so that each kind is one run. */
export function scatterPark(seed: number): Placement {
    const rng = createRng(seed).fork('park')
    const loose: LoosePlacement = { x: [], z: [], yaw: [], scale: [], kind: [] }
    PARK_COUNTS.forEach((count, kind) => {
        for (let i = 0; i < count; i++) {
            // The square root spreads points evenly over the disk instead of bunching them at the middle.
            const r = PARK_RADIUS_M * Math.sqrt(rng.next())
            const angle = rng.range(0, Math.PI * 2)
            loose.x.push(Math.cos(angle) * r)
            loose.z.push(Math.sin(angle) * r)
            loose.yaw.push(rng.range(0, Math.PI * 2))
            loose.scale.push(kind === 0 ? rng.range(0.8, 1.9) : 1)
            loose.kind.push(kind)
        }
    })
    return sortByKind(loose, PARK_KINDS.length, PARK_TOTAL)
}

/**
 * Step 2. The plot: what the renderer's call cost, against how many draw calls it made.
 *
 * One point per slider position that has been visited. A single frame's time is noisy, so
 * each point is a running average: every new measurement moves it a tenth of the way.
 */
export class TaxPlot {
    /** Per point: its draw calls, its averaged cost in ms, and how many frames went into it. */
    readonly draws: Float32Array
    readonly ms: Float32Array
    readonly frames: Uint32Array
    count = 0

    constructor(capacity = 32) {
        this.draws = new Float32Array(capacity)
        this.ms = new Float32Array(capacity)
        this.frames = new Uint32Array(capacity)
    }

    /** Record that a frame with `draws` draw calls took `ms` in the renderer. */
    add(draws: number, ms: number): void {
        let at = 0
        while (at < this.count && this.draws[at]! !== draws) {
            at += 1
        }
        if (at === this.count) {
            if (this.count === this.draws.length) {
                return
            }
            this.count += 1
            this.draws[at] = draws
            this.ms[at] = ms
        } else if (this.frames[at] === 1) {
            // A point's first frame is cold: new meshes are being set up. The second replaces it.
            this.ms[at] = ms
        } else {
            this.ms[at] = this.ms[at]! * 0.9 + ms * 0.1
        }
        this.frames[at] = this.frames[at]! + 1
    }

    clear(): void {
        this.count = 0
        this.frames.fill(0)
    }
}

/** A straight line through the plot: `ms = baseMs + msPerDraw * draws`. */
export interface Tax {
    /** The slope: what one more draw call costs. This is the tax. */
    msPerDraw: number
    /** Where the line meets zero draw calls: everything in the frame that is not per call. */
    baseMs: number
}

/**
 * Step 3. Read the tax off the plot: the straight line that fits the points best (least
 * squares). If the cost of a frame really is "something fixed, plus so much per call", the
 * points lie on a line and its slope is the price of a call. Needs two points that differ.
 */
export function fitTax(plot: TaxPlot, out: Tax): boolean {
    const n = plot.count
    let sumX = 0
    let sumY = 0
    for (let i = 0; i < n; i++) {
        sumX += plot.draws[i]!
        sumY += plot.ms[i]!
    }
    const meanX = sumX / Math.max(1, n)
    const meanY = sumY / Math.max(1, n)
    let spread = 0
    let together = 0
    for (let i = 0; i < n; i++) {
        const dx = plot.draws[i]! - meanX
        spread += dx * dx
        together += dx * (plot.ms[i]! - meanY)
    }
    if (n < 2 || spread === 0) {
        return false
    }
    out.msPerDraw = together / spread
    out.baseMs = meanY - out.msPerDraw * meanX
    return true
}
