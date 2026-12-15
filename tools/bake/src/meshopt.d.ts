/**
 * Types for the meshoptimizer simplifier that ships in three's addons. three's own type package has none for it.
 * Only what the bake calls is declared; the signatures were read from the installed file
 * (`node_modules/three/examples/jsm/libs/meshopt_simplifier.module.js`, meshoptimizer 1.1 in three r187).
 */
declare module 'three/examples/jsm/libs/meshopt_simplifier.module.js' {
    export type SimplifyFlag =
        | 'LockBorder'
        | 'Sparse'
        | 'ErrorAbsolute'
        | 'Prune'
        | 'Regularize'
        | 'Permissive'
        | 'RegularizeLight'

    export const MeshoptSimplifier: {
        readonly supported: boolean
        /** Resolves when the WebAssembly module has been compiled. */
        readonly ready: Promise<void>
        /**
         * Edge-collapse simplification. Returns the new index list (into the same vertices) and the error it
         * introduced: a distance in the mesh's own units when `ErrorAbsolute` is given, else a fraction of its extent.
         */
        simplify: (
            indices: Uint32Array,
            vertexPositions: Float32Array,
            vertexPositionsStride: number,
            targetIndexCount: number,
            targetError: number,
            flags?: SimplifyFlag[],
        ) => [Uint32Array, number]
        /**
         * `simplify` with more said about each vertex: attributes to keep (normals, colors), each with a weight,
         * and `vertexLock`, one byte a vertex, 1 for a vertex that must stay where it is and may not be removed.
         * With no attributes, pass an empty array, a stride of 0 and no weights.
         */
        simplifyWithAttributes: (
            indices: Uint32Array,
            vertexPositions: Float32Array,
            vertexPositionsStride: number,
            vertexAttributes: Float32Array,
            vertexAttributesStride: number,
            attributeWeights: number[],
            vertexLock: Uint8Array | null,
            targetIndexCount: number,
            targetError: number,
            flags?: SimplifyFlag[],
        ) => [Uint32Array, number]
        /** Vertex clustering on a grid: ignores topology, so it can merge separate objects. Same result shape. */
        simplifySloppy: (
            indices: Uint32Array,
            vertexPositions: Float32Array,
            vertexPositionsStride: number,
            vertexLock: Uint8Array | null,
            targetIndexCount: number,
            targetError: number,
        ) => [Uint32Array, number]
        /** The factor between a relative error and a distance, for these positions. */
        getScale: (vertexPositions: Float32Array, vertexPositionsStride: number) => number
    }
}

/**
 * Types for the meshoptimizer clusterizer that ships in three's addons, read from the installed file
 * (`node_modules/three/examples/jsm/libs/meshopt_clusterizer.module.js`). Only what the bake calls (E2.7, E2.8).
 */
declare module 'three/examples/jsm/libs/meshopt_clusterizer.module.js' {
    export interface MeshletBuffers {
        /** Four u32 per meshlet: vertex offset, triangle offset (in bytes), vertex count, triangle count. */
        readonly meshlets: Uint32Array
        /** Each meshlet's vertices, as indices into the mesh's own. */
        readonly vertices: Uint32Array
        /** Three u8 per triangle, indices into the meshlet's own vertices. */
        readonly triangles: Uint8Array
        readonly meshletCount: number
    }

    /** meshopt_Bounds: a bounding sphere and a cone that holds every triangle's normal. */
    export interface MeshletBounds {
        readonly centerX: number
        readonly centerY: number
        readonly centerZ: number
        readonly radius: number
        readonly coneApexX: number
        readonly coneApexY: number
        readonly coneApexZ: number
        readonly coneAxisX: number
        readonly coneAxisY: number
        readonly coneAxisZ: number
        readonly coneCutoff: number
    }

    export const MeshoptClusterizer: {
        readonly supported: boolean
        readonly ready: Promise<void>
        buildMeshlets: (
            indices: Uint32Array,
            vertexPositions: Float32Array,
            vertexPositionsStride: number,
            maxVertices: number,
            maxTriangles: number,
            coneWeight?: number,
        ) => MeshletBuffers
        /**
         * meshoptimizer's builder for ray tracing: it splits the mesh the way a ray tracer's tree is built, by
         * surface area, into clusters of `minTriangles` to `maxTriangles` that are each compact in space.
         * `fillWeight` (0 to 1) favors clusters near the maximum over the best split; its documentation calls 0.5
         * a safe default.
         */
        buildMeshletsSpatial: (
            indices: Uint32Array,
            vertexPositions: Float32Array,
            vertexPositionsStride: number,
            maxVertices: number,
            minTriangles: number,
            maxTriangles: number,
            fillWeight?: number,
        ) => MeshletBuffers
        computeMeshletBounds: (
            buffers: MeshletBuffers,
            vertexPositions: Float32Array,
            vertexPositionsStride: number,
        ) => MeshletBounds[]
        /**
         * A sphere round a set of spheres (or of points, with no radii). Only the center and radius of the result
         * mean anything. Computed in f32: it can come out a few micrometers short of a member.
         */
        computeSphereBounds: (
            positions: Float32Array,
            positionsStride: number,
            radii?: Float32Array | null,
            radiiStride?: number,
        ) => MeshletBounds
    }
}
