import type { Bvh, KindBox, TownBounds, TownLayout, UniformGrid } from '@cutaway/core'

/**
 * The messages between the main thread and the build worker. Everything slow that happens
 * once (scattering half a million objects, measuring them, sorting them into a grid and a
 * tree) happens there, at load. The frame loop only ever reads the results.
 */
export interface TownRequest {
    readonly job: 'town'
    readonly seed: number
    readonly count: number
    /** Each kind's local bounding box, from the art kit. */
    readonly boxes: readonly KindBox[]
}

export interface StructuresRequest {
    readonly job: 'structures'
    /** Objects per leaf of the tree, and per cell of the grid on average. */
    readonly leafSize: number
}

export type BuildRequest = TownRequest | StructuresRequest
export type BuildMessage = BuildRequest & { readonly type: 'build'; readonly id: number }

/** The town, as the scene and the cull need it. The worker keeps its own copy to build structures from. */
export interface TownResult {
    readonly job: 'town'
    readonly layout: TownLayout
    readonly seed: number
    readonly x: Float32Array<ArrayBuffer>
    readonly z: Float32Array<ArrayBuffer>
    readonly yawRad: Float32Array<ArrayBuffer>
    readonly scale: Float32Array<ArrayBuffer>
    readonly kind: Uint8Array<ArrayBuffer>
    readonly kindStart: Uint32Array<ArrayBuffer>
    readonly bounds: TownBounds
    /** The ground the objects cover, for turning "objects per cell" into a cell size. */
    readonly areaM2: number
    readonly buildMs: number
}

export interface StructuresResult {
    readonly job: 'structures'
    readonly leafSize: number
    readonly bvh: Bvh
    readonly grid: UniformGrid
    /** Time the worker spent on each, by its own clock. For the HUD only. */
    readonly bvhMs: number
    readonly gridMs: number
}

export type BuildResult = TownResult | StructuresResult

export interface BuiltMessage {
    readonly type: 'built'
    readonly id: number
    readonly result: BuildResult
}

export interface BuildFailedMessage {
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

export function isBuildMessage(value: unknown): value is BuildMessage {
    return tagOf(value) === 'build'
}

export function isBuildReply(value: unknown): value is BuiltMessage | BuildFailedMessage {
    const tag = tagOf(value)
    return tag === 'built' || tag === 'failed'
}
