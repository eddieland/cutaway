import type { Group } from 'three'

import { PALETTE, isMeshletManifest, parseMeshletSet } from '@cutaway/core'
import type { MeshletManifest, MeshletSizeEntry } from '@cutaway/core'
import {
    CLUSTER_LIST_DRAWN,
    CLUSTER_LIST_FACING_AWAY,
    CLUSTER_LIST_OUTSIDE,
    createClusterDraw,
    createClusterGhostMaterial,
    createClusterListMesh,
} from '@cutaway/gfx'
import type { ClusterDraw } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import { createClusterCull, createClusterMaterial } from './meshlets.tsl.ts'
import type { ClusterCull } from './meshlets.tsl.ts'

/** The moon, as one cluster size: its buffers, its three indirect draws, and the kernel that sorts it into them. */
export interface MoonView {
    readonly entry: MeshletSizeEntry
    readonly draw: ClusterDraw
    readonly cull: ClusterCull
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
    const draw = createClusterDraw(files.positions, set, entry.maxTriangles)
    const cull = createClusterCull(draw, set.bounds)
    // The ghosts are in the shared colors: red outside the frustum, blue facing away (as a face hidden by its
    // neighbor in E6.3).
    const materials = [
        createClusterMaterial(gfx.stage, draw),
        createClusterGhostMaterial(gfx.stage, draw, CLUSTER_LIST_OUTSIDE, PALETTE.rejectedFrustum.hex),
        createClusterGhostMaterial(gfx.stage, draw, CLUSTER_LIST_FACING_AWAY, PALETTE.faceHidden.hex),
    ] as const
    const meshes = [
        createClusterListMesh(draw, CLUSTER_LIST_DRAWN, materials[0], 'meshlets-moon-clusters'),
        createClusterListMesh(draw, CLUSTER_LIST_OUTSIDE, materials[1], 'meshlets-ghosts-outside'),
        createClusterListMesh(draw, CLUSTER_LIST_FACING_AWAY, materials[2], 'meshlets-ghosts-facing-away'),
    ]
    group.add(...meshes)
    return {
        entry,
        draw,
        cull,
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
            draw.dispose()
            cull.dispose()
        },
    }
}
