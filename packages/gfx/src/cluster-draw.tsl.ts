import { DoubleSide } from 'three'
import {
    Fn,
    If,
    atomicAdd,
    atomicStore,
    cross,
    instanceIndex,
    normalize,
    select,
    storage,
    uint,
    vec3,
    vec4,
    vertexIndex,
} from 'three/tsl'
import { IndirectStorageBufferAttribute, MeshBasicNodeMaterial, StorageBufferAttribute } from 'three/webgpu'
import type { ComputeNode, Node } from 'three/webgpu'

import { hatch, lensMask, swatch } from './stage.tsl.ts'
import type { StageUniforms } from './stage.tsl.ts'

/** The three draws, in the order of their indirect arguments: what is drawn, then the two kinds of ghost. */
export const CLUSTER_LIST_DRAWN = 0
export const CLUSTER_LIST_OUTSIDE = 1
export const CLUSTER_LIST_FACING_AWAY = 2
export const CLUSTER_LISTS = 3
/** u32s in one non-indexed indirect draw's arguments: vertexCount, instanceCount, firstVertex, firstInstance. */
export const CLUSTER_DRAW_ARGS = 4

/**
 * A mesh cut into clusters, as the bake writes it (D62). The draw reads three of a cluster's four words and hands
 * the caller the fourth; what the test reads (bounds, errors) is not here: it belongs to the exhibit whose test it is.
 */
export interface ClusterTables {
    /**
     * Four u32 per cluster. Word 0: where its vertices start in `vertices`. Word 1: where its triangles start, in
     * bytes. Word 3: how many triangles it has. Word 2 means what the caller's bake says: the draw reads it only to
     * hand it to the caller's material (`pullTriangle`'s `word2`).
     */
    readonly clusters: Uint32Array
    /** Every cluster's vertices, one run each: u32 indices into the model's positions. */
    readonly vertices: Uint32Array
    /** Three bytes a triangle, each a place in its cluster's run of vertices, packed little-endian into u32 words. */
    readonly triangleWords: Uint32Array
}

/**
 * What every draw of clusters shares, whatever decides which are drawn. The model's `positions` (three floats a
 * vertex) and the tables become storage buffers. A compute pass of the caller's, one thread per cluster, sorts
 * clusters into three lists with `append`, which counts each list straight into its indirect draw's instance count
 * (E2.4's pattern, D53). Each draw has an instance per cluster in its list and `maxTriangles * 3` vertices per
 * instance; the vertex stage pulls its own triangle (`pullTriangle`).
 *
 * Each frame: `reset`, then the caller's kernel, in one `renderer.compute`.
 */
export function createClusterDraw(positions: Float32Array, tables: ClusterTables, maxTriangles: number) {
    const count = tables.clusters.length / 4
    const positionBuffer = new StorageBufferAttribute(positions, 1)
    const clusterBuffer = new StorageBufferAttribute(tables.clusters, 1)
    const vertexBuffer = new StorageBufferAttribute(tables.vertices, 1)
    const triangleBuffer = new StorageBufferAttribute(tables.triangleWords, 1)
    const lists = new StorageBufferAttribute(new Uint32Array(count * CLUSTER_LISTS), 1)
    const args = new IndirectStorageBufferAttribute(
        new Uint32Array(CLUSTER_LISTS * CLUSTER_DRAW_ARGS),
        CLUSTER_DRAW_ARGS,
    )
    // Real triangles in the drawn clusters, padding not counted: the headline, read back a frame late.
    const stats = new StorageBufferAttribute(new Uint32Array(1), 1)

    const argsAtomic = storage(args, 'uint', CLUSTER_LISTS * CLUSTER_DRAW_ARGS).toAtomic()
    const statsAtomic = storage(stats, 'uint', 1).toAtomic()
    const listWrite = storage(lists, 'uint', count * CLUSTER_LISTS)
    const clusterRead = storage(clusterBuffer, 'uint', count * 4).toReadOnly()

    // One thread: every list empty, and the parts of the arguments that never change.
    const reset: ComputeNode = Fn(() => {
        for (let list = 0; list < CLUSTER_LISTS; list++) {
            atomicStore(argsAtomic.element(list * CLUSTER_DRAW_ARGS), uint(maxTriangles * 3))
            atomicStore(argsAtomic.element(list * CLUSTER_DRAW_ARGS + 1), uint(0))
            atomicStore(argsAtomic.element(list * CLUSTER_DRAW_ARGS + 2), uint(0))
            atomicStore(argsAtomic.element(list * CLUSTER_DRAW_ARGS + 3), uint(0))
        }
        atomicStore(statsAtomic.element(0), uint(0))
    })().compute(1)

    /**
     * For the caller's kernel: how many triangles this thread's cluster has. A kernel that counts triangles of its
     * own reads the table through this, the view `append` reads it through, and so adds no storage binding.
     */
    const triangles = clusterRead.element(instanceIndex.mul(4).add(3))

    /**
     * For the caller's kernel, inside its `Fn`, where a thread is a cluster: this thread's cluster takes the next
     * place in `list`. The counter that hands out places is that list's draw's instance count, and atomicAdd returns
     * what it was before: this cluster's place. A cluster whose thread never calls this is in no list, and nothing
     * is drawn for it.
     *
     * three runs whole workgroups of 64 threads, so unless `count` is a multiple of 64 the last workgroup has
     * threads that are no cluster. They never get here: the shader three writes for a compute pass returns at
     * once for a thread past the pass's count (r187's ComputeNode, as long as the kernel has no workgroup barrier).
     */
    const append = (list: Node<'uint'>): void => {
        const into = list.toVar()
        const place = atomicAdd(argsAtomic.element(into.mul(CLUSTER_DRAW_ARGS).add(1)), uint(1))
        listWrite.element(into.mul(uint(count)).add(place)).assign(instanceIndex)
        If(into.equal(uint(CLUSTER_LIST_DRAWN)), () => {
            atomicAdd(statsAtomic.element(0), triangles)
        })
    }

    return {
        /** Clusters: the threads the caller's kernel needs, and the most instances a list can hold. */
        count,
        maxTriangles,
        positionBuffer,
        clusterBuffer,
        vertexBuffer,
        triangleBuffer,
        lists,
        /** Read back for the HUD: list l's count is word `l * CLUSTER_DRAW_ARGS + 1`. */
        args,
        stats,
        reset,
        append,
        triangles,
        dispose() {
            reset.dispose()
            // The buffers are the draw's own: nothing else frees their GPU memory.
            positionBuffer.dispose()
            clusterBuffer.dispose()
            vertexBuffer.dispose()
            triangleBuffer.dispose()
            lists.dispose()
            args.dispose()
            stats.dispose()
        },
    }
}

export type ClusterDraw = ReturnType<typeof createClusterDraw>

/**
 * Vertex pulling for one list: instance N of the draw is the Nth cluster in the list, vertex V is corner V % 3 of
 * its triangle V / 3. Past the cluster's own triangles every corner lands on one point: a degenerate triangle,
 * which the rasterizer drops. Returns the corner's position, the triangle's flat normal, the cluster's number and
 * the cluster's word 2 (the caller's own, read through the binding the other three words already use), all in the
 * vertex stage: a material passes what its fragments need through `varying`.
 *
 * The position is the model's own, so the mesh that draws it stays at the origin.
 */
export function pullTriangle(draw: ClusterDraw, list: number) {
    const { count } = draw
    const listRead = storage(draw.lists, 'uint', count * CLUSTER_LISTS).toReadOnly()
    const clusterRead = storage(draw.clusterBuffer, 'uint', count * 4).toReadOnly()
    const vertexRead = storage(draw.vertexBuffer, 'uint', draw.vertexBuffer.count).toReadOnly()
    const triangleRead = storage(draw.triangleBuffer, 'uint', draw.triangleBuffer.count).toReadOnly()
    const positionRead = storage(draw.positionBuffer, 'float', draw.positionBuffer.count).toReadOnly()

    const cluster = listRead.element(instanceIndex.add(uint(list * count))).toVar()
    const vertexOffset = clusterRead.element(cluster.mul(4)).toVar()
    const byteOffset = clusterRead.element(cluster.mul(4).add(1)).toVar()
    const triangles = clusterRead.element(cluster.mul(4).add(3)).toVar()
    const word2 = clusterRead.element(cluster.mul(4).add(2))
    const triangle = vertexIndex.div(uint(3)).toVar()
    const corner = vertexIndex.mod(uint(3)).toVar()
    const real = triangle.lessThan(triangles).toVar()

    // A corner's position: its byte in the triangle table, the cluster's vertex that byte names, that vertex.
    const cornerAt = (k: number): Node<'vec3'> => {
        const at = byteOffset
            .add(select(real, triangle, triangles.sub(uint(1))).mul(uint(3)))
            .add(uint(k))
            .toVar()
        const word = triangleRead.element(at.div(uint(4)))
        const local = word.shiftRight(at.mod(uint(4)).mul(uint(8))).bitAnd(uint(255))
        const vertex = vertexRead.element(vertexOffset.add(local)).mul(3).toVar()
        return vec3(
            positionRead.element(vertex),
            positionRead.element(vertex.add(1)),
            positionRead.element(vertex.add(2)),
        )
    }
    const a = cornerAt(0).toVar()
    const b = cornerAt(1).toVar()
    const c = cornerAt(2).toVar()
    const mine = select(corner.equal(uint(0)), a, select(corner.equal(uint(1)), b, c))
    const position = select(real, mine, a)
    const normal = normalize(cross(b.sub(a), c.sub(a)))
    return { position, normal, cluster, word2 }
}

/**
 * A list of culled clusters as ghosts, in `hex`, one of the shared colors. Hatched rather than wire: the triangles
 * of a dense mesh are a pixel or two across, so a line along every edge would fill them solid. Drawn through
 * everything and from both sides (a cluster facing away shows its back), inside the Lens and in the observer's view.
 */
export function createClusterGhostMaterial(
    stage: StageUniforms,
    draw: ClusterDraw,
    list: number,
    hex: number,
): MeshBasicNodeMaterial {
    const pulled = pullTriangle(draw, list)
    const material = new MeshBasicNodeMaterial()
    material.positionNode = pulled.position
    const seen = lensMask(stage).greaterThan(0.5).or(stage.xray.greaterThan(0.5))
    material.maskNode = hatch(7).greaterThan(0.5).and(seen)
    material.colorNode = vec4(swatch(hex), 1)
    material.side = DoubleSide
    material.depthTest = false
    material.depthWrite = false
    material.fog = false
    return material
}
