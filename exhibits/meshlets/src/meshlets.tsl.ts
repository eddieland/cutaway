import { Vector2, Vector3, Vector4 } from 'three'
import {
    Fn,
    bool,
    cos,
    dot,
    instanceIndex,
    length,
    mix,
    select,
    storage,
    uint,
    uniform,
    varying,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial, StorageBufferAttribute } from 'three/webgpu'
import type { ComputeNode, Node } from 'three/webgpu'

import {
    CLUSTER_LIST_DRAWN,
    CLUSTER_LIST_FACING_AWAY,
    CLUSTER_LIST_OUTSIDE,
    fogged,
    lit,
    pullTriangle,
} from '@cutaway/gfx'
import type { ClusterDraw, StageUniforms } from '@cutaway/gfx'

/**
 * The GPU half of E2.7's test, for one cluster size. gfx's cluster draw holds the tables, the three lists and their
 * indirect draws (`createClusterDraw`); this is what decides. A compute pass tests every cluster (the same arithmetic
 * as `technique.ts`) against the bounds the bake wrote, and appends it to the list for its verdict.
 */
export function createClusterCull(draw: ClusterDraw, bounds: Float32Array) {
    const { count } = draw
    const boundsBuffer = new StorageBufferAttribute(bounds, 4)

    const uniforms = {
        /** The culling camera's six planes, as `extractPlanes` in core writes them. */
        planes: [0, 1, 2, 3, 4, 5].map(() => uniform(new Vector4())),
        eye: uniform(new Vector3()),
        /** x: the frustum test, y: the cone test. 1 is on. */
        tests: uniform(new Vector2(1, 1)),
    }

    const boundsRead = storage(boundsBuffer, 'vec4', count * 2).toReadOnly()

    // One thread per cluster: technique.ts's clusterVerdict, then a place in the list for that verdict.
    const kernel: ComputeNode = Fn(() => {
        const sphere = boundsRead.element(instanceIndex.mul(2)).toVar()
        const cone = boundsRead.element(instanceIndex.mul(2).add(1)).toVar()
        let inside: Node<'bool'> = bool(true)
        for (const p of uniforms.planes) {
            inside = inside.and(dot(p.xyz, sphere.xyz).add(p.w).greaterThanEqual(sphere.w.negate()))
        }
        const outside = inside.not().and(uniforms.tests.x.greaterThan(0.5)).toVar()
        const toCenter = sphere.xyz.sub(uniforms.eye).toVar()
        const away = dot(toCenter, cone.xyz)
            .greaterThanEqual(cone.w.mul(length(toCenter)).add(sphere.w))
            .and(uniforms.tests.y.greaterThan(0.5))
        const list = select(
            outside,
            uint(CLUSTER_LIST_OUTSIDE),
            select(away, uint(CLUSTER_LIST_FACING_AWAY), uint(CLUSTER_LIST_DRAWN)),
        )
        draw.append(list)
    })().compute(count)

    return {
        uniforms,
        kernel,
        dispose() {
            kernel.dispose()
            // The bounds are this test's own buffer: gfx's draw frees only what it made.
            boundsBuffer.dispose()
        },
    }
}

export type ClusterCull = ReturnType<typeof createClusterCull>

/** A color per cluster, spread round the hue circle by the golden ratio so neighbors differ. */
function clusterColor(cluster: Node<'uint'>): Node<'vec3'> {
    const hue = cluster.toFloat().mul(0.618034).fract()
    const rainbow = cos(vec3(hue, hue.add(0.333), hue.add(0.667)).mul(6.2832))
        .mul(0.5)
        .add(0.5)
    return mix(rainbow, vec3(0.62, 0.62, 0.6), 0.3)
}

/** The drawn clusters: each its own color, under the stage's one light rig. */
export function createClusterMaterial(stage: StageUniforms, draw: ClusterDraw): MeshBasicNodeMaterial {
    const pulled = pullTriangle(draw, CLUSTER_LIST_DRAWN)
    const material = new MeshBasicNodeMaterial()
    material.positionNode = pulled.position
    const normal = varying(pulled.normal)
    const albedo = varying(clusterColor(pulled.cluster))
    const world = varying(pulled.position)
    material.colorNode = vec4(fogged(stage, lit(stage, albedo, normal), world), 1)
    material.fog = false
    return material
}
