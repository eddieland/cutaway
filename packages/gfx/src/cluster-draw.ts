import { BufferAttribute, BufferGeometry, Mesh } from 'three'
import type { MeshBasicNodeMaterial } from 'three/webgpu'

import { CLUSTER_DRAW_ARGS, CLUSTER_LIST_DRAWN } from './cluster-draw.tsl.ts'
import type { ClusterDraw } from './cluster-draw.tsl.ts'

/**
 * The indirect draw of one list of a cluster draw: `material` is built on `pullTriangle(draw, list)`, and `name` is
 * the exhibit's name for the object. The caller adds the mesh to its scene, and disposes of its geometry.
 */
export function createClusterListMesh(
    draw: ClusterDraw,
    list: number,
    material: MeshBasicNodeMaterial,
    name: string,
): Mesh {
    // The vertices are pulled from storage; this attribute only gives the draw its length. The real vertex and
    // instance counts are in the indirect arguments the cull writes.
    const geometry = new BufferGeometry()
    geometry.name = `${name}-draw`
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(draw.maxTriangles * 9), 3))
    geometry.setIndirect(draw.args, list * CLUSTER_DRAW_ARGS * 4)
    const mesh = new Mesh(geometry, material)
    mesh.name = name
    mesh.frustumCulled = false
    // Never moved: the positions pulled are the model's own.
    mesh.matrixAutoUpdate = false
    // Instanced, as far as three is concerned; the count that matters is the indirect one.
    mesh.count = draw.count
    // Ghosts over the drawn clusters, which they are seen through.
    mesh.renderOrder = list === CLUSTER_LIST_DRAWN ? 0 : 5
    return mesh
}
