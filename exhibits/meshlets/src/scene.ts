import { BufferAttribute, BufferGeometry, Mesh } from 'three'
import type { Group } from 'three'
import type { MeshBasicNodeMaterial } from 'three/webgpu'

import { isMeshletManifest, parseMeshletSet } from '@cutaway/core'
import type { MeshletManifest, MeshletSizeEntry } from '@cutaway/core'
import type { ExhibitGfx } from '@cutaway/kit'

import {
    DRAW_ARGS,
    LIST_DRAWN,
    LIST_FACING_AWAY,
    LIST_OUTSIDE,
    createClusterGpu,
    createClusterMaterial,
    createGhostMaterial,
} from './meshlets.tsl.ts'
import type { ClusterGpu } from './meshlets.tsl.ts'

/** The moon, as one cluster size: its buffers and kernels, and the three indirect draws that read them. */
export interface MoonView {
    readonly entry: MeshletSizeEntry
    readonly gpu: ClusterGpu
    /** The CPU's copy of the tables, for the self-check and the padding count. */
    readonly clusters: Uint32Array
    readonly bounds: Float32Array
    dispose: () => void
}

export interface MoonFiles {
    readonly manifest: MeshletManifest
    readonly positions: Float32Array
}

async function fetchBytes(url: string, signal: AbortSignal): Promise<ArrayBuffer> {
    const response = await fetch(url, { signal })
    if (!response.ok) {
        throw new Error(`E2.7: ${url} answered ${response.status}`)
    }
    return response.arrayBuffer()
}

/** The manifest and the moon's vertices: what every cluster size shares. */
export async function loadMoon(assetsUrl: string, signal: AbortSignal): Promise<MoonFiles> {
    const response = await fetch(`${assetsUrl}meshlets.json`, { signal })
    const manifest: unknown = await response.json()
    if (!isMeshletManifest(manifest)) {
        throw new Error('E2.7: meshlets.json is not a meshlet manifest')
    }
    const positions = new Float32Array(await fetchBytes(`${assetsUrl}${manifest.dir}moon.bin`, signal))
    return { manifest, positions }
}

/** One cluster size: fetched when first chosen, then drawn by three indirect draws. */
export async function loadMoonView(
    gfx: ExhibitGfx,
    group: Group,
    files: MoonFiles,
    entry: MeshletSizeEntry,
    assetsUrl: string,
    signal: AbortSignal,
): Promise<MoonView> {
    const buffer = await fetchBytes(`${assetsUrl}${files.manifest.dir}${entry.file}`, signal)
    const set = parseMeshletSet(buffer, entry)
    const gpu = createClusterGpu(files.positions, set, entry.maxTriangles)
    const materials: MeshBasicNodeMaterial[] = [
        createClusterMaterial(gfx.stage, gpu),
        createGhostMaterial(gfx.stage, gpu, LIST_OUTSIDE),
        createGhostMaterial(gfx.stage, gpu, LIST_FACING_AWAY),
    ]
    const names = ['meshlets-moon-clusters', 'meshlets-ghosts-outside', 'meshlets-ghosts-facing-away']
    const meshes = [LIST_DRAWN, LIST_OUTSIDE, LIST_FACING_AWAY].map((list, i) => {
        // The vertices are pulled from storage; this attribute only gives the draw its length. The real vertex and
        // instance counts are in the indirect arguments the cull writes.
        const geometry = new BufferGeometry()
        geometry.name = `${names[i] ?? 'meshlets'}-draw`
        geometry.setAttribute('position', new BufferAttribute(new Float32Array(entry.maxTriangles * 9), 3))
        geometry.setIndirect(gpu.args, list * DRAW_ARGS * 4)
        const mesh = new Mesh(geometry, materials[i])
        mesh.name = names[i] ?? 'meshlets'
        mesh.frustumCulled = false
        mesh.matrixAutoUpdate = false
        // Instanced, as far as three is concerned; the count that matters is the indirect one.
        mesh.count = gpu.count
        // Ghosts over the moon, which they are seen through.
        mesh.renderOrder = list === LIST_DRAWN ? 0 : 5
        return mesh
    })
    group.add(...meshes)
    return {
        entry,
        gpu,
        clusters: set.clusters,
        bounds: set.bounds,
        dispose() {
            group.remove(...meshes)
            for (const mesh of meshes) {
                mesh.geometry.dispose()
            }
            for (const material of materials) {
                material.dispose()
            }
            gpu.dispose()
        },
    }
}
