import { DoubleSide, Vector2, Vector3, Vector4 } from 'three'
import {
    Fn,
    If,
    atomicAdd,
    atomicStore,
    bool,
    cos,
    cross,
    dot,
    instanceIndex,
    length,
    mix,
    normalize,
    select,
    storage,
    uint,
    uniform,
    varying,
    vec3,
    vec4,
    vertexIndex,
} from 'three/tsl'
import { IndirectStorageBufferAttribute, MeshBasicNodeMaterial, StorageBufferAttribute } from 'three/webgpu'
import type { ComputeNode, Node } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import type { MeshletSet } from '@cutaway/core'
import { fogged, hatch, lensMask, lit, swatch } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

/** The three draws, in the order of their indirect arguments: what is drawn, then the two kinds of ghost. */
export const LIST_DRAWN = 0
export const LIST_OUTSIDE = 1
export const LIST_FACING_AWAY = 2
const LISTS = 3
/** u32s in one non-indexed indirect draw's arguments: vertexCount, instanceCount, firstVertex, firstInstance. */
export const DRAW_ARGS = 4

/**
 * The GPU half of E07, for one cluster size. The tables the bake wrote become storage buffers; a compute pass
 * tests every cluster (the same arithmetic as `technique.ts`) and appends it to one of three lists, counting each
 * list straight into its indirect draw's instance count (E04's pattern, D53). Each draw has an instance per cluster
 * in its list and `maxTriangles * 3` vertices per instance; the vertex stage pulls its own triangle.
 */
export function createClusterGpu(positions: Float32Array, set: MeshletSet, maxTriangles: number) {
    const count = set.clusters.length / 4
    const positionBuffer = new StorageBufferAttribute(positions, 1)
    const clusterBuffer = new StorageBufferAttribute(set.clusters, 1)
    const boundsBuffer = new StorageBufferAttribute(set.bounds, 4)
    const vertexBuffer = new StorageBufferAttribute(set.vertices, 1)
    const triangleBuffer = new StorageBufferAttribute(set.triangleWords, 1)
    const lists = new StorageBufferAttribute(new Uint32Array(count * LISTS), 1)
    const args = new IndirectStorageBufferAttribute(new Uint32Array(LISTS * DRAW_ARGS), DRAW_ARGS)
    // Real triangles in the drawn clusters, padding not counted: the headline, read back a frame late.
    const stats = new StorageBufferAttribute(new Uint32Array(1), 1)

    const uniforms = {
        /** The culling camera's six planes, as `extractPlanes` in core writes them. */
        planes: [0, 1, 2, 3, 4, 5].map(() => uniform(new Vector4())),
        eye: uniform(new Vector3()),
        /** x: the frustum test, y: the cone test. 1 is on. */
        tests: uniform(new Vector2(1, 1)),
    }

    const argsAtomic = storage(args, 'uint', LISTS * DRAW_ARGS).toAtomic()
    const statsAtomic = storage(stats, 'uint', 1).toAtomic()
    const listWrite = storage(lists, 'uint', count * LISTS)
    const boundsRead = storage(boundsBuffer, 'vec4', count * 2).toReadOnly()
    const clusterRead = storage(clusterBuffer, 'uint', count * 4).toReadOnly()

    // One thread: every list empty, and the parts of the arguments that never change.
    const reset: ComputeNode = Fn(() => {
        for (let list = 0; list < LISTS; list++) {
            atomicStore(argsAtomic.element(list * DRAW_ARGS), uint(maxTriangles * 3))
            atomicStore(argsAtomic.element(list * DRAW_ARGS + 1), uint(0))
            atomicStore(argsAtomic.element(list * DRAW_ARGS + 2), uint(0))
            atomicStore(argsAtomic.element(list * DRAW_ARGS + 3), uint(0))
        }
        atomicStore(statsAtomic.element(0), uint(0))
    })().compute(1)

    // One thread per cluster: technique.ts's clusterVerdict, then a place in the list for that verdict.
    const cull: ComputeNode = Fn(() => {
        const sphere = boundsRead.element(instanceIndex.mul(2)).toVar()
        const cone = boundsRead.element(instanceIndex.mul(2).add(1)).toVar()
        let inside: Node<'bool'> = bool(true)
        for (const p of uniforms.planes) {
            inside = inside.and(dot(p.xyz, sphere.xyz).add(p.w).greaterThanEqual(sphere.w.negate()))
        }
        const outside = inside.not().and(uniforms.tests.x.greaterThan(0.5)).toVar()
        const toCentre = sphere.xyz.sub(uniforms.eye).toVar()
        const away = dot(toCentre, cone.xyz)
            .greaterThanEqual(cone.w.mul(length(toCentre)).add(sphere.w))
            .and(uniforms.tests.y.greaterThan(0.5))
        const list = select(outside, uint(LIST_OUTSIDE), select(away, uint(LIST_FACING_AWAY), uint(LIST_DRAWN))).toVar()
        const place = atomicAdd(argsAtomic.element(list.mul(DRAW_ARGS).add(1)), uint(1))
        listWrite.element(list.mul(uint(count)).add(place)).assign(instanceIndex)
        If(list.equal(uint(LIST_DRAWN)), () => {
            atomicAdd(statsAtomic.element(0), clusterRead.element(instanceIndex.mul(4).add(3)))
        })
    })().compute(count)

    return {
        count,
        maxTriangles,
        positionBuffer,
        clusterBuffer,
        boundsBuffer,
        vertexBuffer,
        triangleBuffer,
        lists,
        args,
        stats,
        uniforms,
        reset,
        cull,
        dispose() {
            reset.dispose()
            cull.dispose()
        },
    }
}

export type ClusterGpu = ReturnType<typeof createClusterGpu>

/**
 * Vertex pulling for one list: instance N of the draw is the Nth cluster in the list, vertex V is corner V % 3 of
 * its triangle V / 3. Past the cluster's own triangles every corner lands on one point: a degenerate triangle,
 * which the rasteriser drops. Returns the corner's position, the triangle's flat normal and the cluster's number.
 */
function pullTriangle(gpu: ClusterGpu, list: number) {
    const { count } = gpu
    const listRead = storage(gpu.lists, 'uint', count * LISTS).toReadOnly()
    const clusterRead = storage(gpu.clusterBuffer, 'uint', count * 4).toReadOnly()
    const vertexRead = storage(gpu.vertexBuffer, 'uint', gpu.vertexBuffer.count).toReadOnly()
    const triangleRead = storage(gpu.triangleBuffer, 'uint', gpu.triangleBuffer.count).toReadOnly()
    const positionRead = storage(gpu.positionBuffer, 'float', gpu.positionBuffer.count).toReadOnly()

    const cluster = listRead.element(instanceIndex.add(uint(list * count))).toVar()
    const vertexOffset = clusterRead.element(cluster.mul(4)).toVar()
    const byteOffset = clusterRead.element(cluster.mul(4).add(1)).toVar()
    const triangles = clusterRead.element(cluster.mul(4).add(3)).toVar()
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
    return { position, normal, cluster, corner }
}

/** A colour per cluster, spread round the hue circle by the golden ratio so neighbours differ. */
function clusterColour(cluster: Node<'uint'>): Node<'vec3'> {
    const hue = cluster.toFloat().mul(0.618034).fract()
    const rainbow = cos(vec3(hue, hue.add(0.333), hue.add(0.667)).mul(6.2832))
        .mul(0.5)
        .add(0.5)
    return mix(rainbow, vec3(0.62, 0.62, 0.6), 0.3)
}

/** The drawn clusters: each its own colour, under the stage's one light rig. */
export function createClusterMaterial(stage: StageUniforms, gpu: ClusterGpu): MeshBasicNodeMaterial {
    const pulled = pullTriangle(gpu, LIST_DRAWN)
    const material = new MeshBasicNodeMaterial()
    material.positionNode = pulled.position
    const normal = varying(pulled.normal)
    const albedo = varying(clusterColour(pulled.cluster))
    const world = varying(pulled.position)
    material.colorNode = vec4(fogged(stage, lit(stage, albedo, normal), world), 1)
    material.fog = false
    return material
}

/**
 * Culled clusters as ghosts, in the shared colours: red outside the frustum, blue facing away (as a face hidden by its
 * neighbour in E52). Hatched rather than wire: the moon's triangles are a pixel or two across, so a line along every
 * edge would fill them solid. Drawn through everything and from both sides (a cluster facing away shows its back),
 * inside the Lens and in the observer's view.
 */
export function createGhostMaterial(stage: StageUniforms, gpu: ClusterGpu, list: number): MeshBasicNodeMaterial {
    const pulled = pullTriangle(gpu, list)
    const material = new MeshBasicNodeMaterial()
    material.positionNode = pulled.position
    const seen = lensMask(stage).greaterThan(0.5).or(stage.xray.greaterThan(0.5))
    material.maskNode = hatch(7).greaterThan(0.5).and(seen)
    const hex = list === LIST_OUTSIDE ? PALETTE.rejectedFrustum.hex : PALETTE.faceHidden.hex
    material.colorNode = vec4(swatch(hex), 1)
    material.side = DoubleSide
    material.depthTest = false
    material.depthWrite = false
    material.fog = false
    return material
}
