import {
    DataTexture,
    Group,
    LinearFilter,
    LinearMipmapLinearFilter,
    Mesh,
    PlaneGeometry,
    RGBAFormat,
    UnsignedByteType,
} from 'three'

import { PALETTE, isCutManifest, parseCutIsland } from '@cutaway/core'
import type { CutIsland, CutManifest } from '@cutaway/core'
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

import { packHeights } from './heights.ts'
import { createIslandMaterial, createUnderlayMaterial } from './island.tsl.ts'
import { createCut } from './near-and-far.tsl.ts'
import type { Cut } from './near-and-far.tsl.ts'

/** The layer `gfx.cameras` keeps for what only the observer sees. */
const OBSERVER_LAYER = 1
/** How far under the island's lowest ground the underlay lies: clear of it at any distance the camera reaches. */
const UNDERLAY_BELOW_M = 0.15

/** The island: the baked hierarchy on the CPU and on the GPU, the pass that chooses, and what draws the choice. */
export interface Island {
    readonly manifest: CutManifest
    /** The CPU's copy of the tables: for the self-check, the nearest ground, and the open edges. */
    readonly tables: CutIsland
    /** Cells along the island's side: its vertices are a square grid, `side + 1` each way. */
    readonly side: number
    /** gfx's cluster draw: the three lists and their indirect arguments. */
    readonly draw: ClusterDraw
    /** The compute pass that fills them, its uniforms and its counters. */
    readonly cut: Cut
    readonly group: Group
    /** Whether the Lens applies to the island: off while frozen (island.tsl.ts says why). */
    setLens: (on: boolean) => void
    /** Show what lies under the island: only while its surface can tear. */
    setUnderlay: (shown: boolean) => void
    dispose: () => void
}

async function fetchOk(url: string, signal: AbortSignal): Promise<Response> {
    const response = await fetch(url, { signal })
    if (!response.ok) {
        throw new Error(`E2.8: ${url} answered ${response.status}`)
    }
    return response
}

/**
 * The manifest, then the one file it names: positions, clusters, bounds, vertex references and triangle bytes in
 * a single gzip stream, which the browser inflates (4.8 MB on the wire, 10.6 MB in memory).
 */
async function fetchIsland(assetsUrl: string, signal: AbortSignal) {
    const manifest: unknown = await (await fetchOk(`${assetsUrl}cut.json`, signal)).json()
    if (!isCutManifest(manifest)) {
        throw new Error('E2.8: cut.json is not a cut manifest this build can read')
    }
    const url = `${assetsUrl}${manifest.dir}${manifest.file}`
    const { body } = await fetchOk(url, signal)
    if (body === null) {
        throw new Error(`E2.8: ${url} has no body`)
    }
    const inflated = await new Response(body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    if (inflated.byteLength !== manifest.bytes) {
        throw new Error(`E2.8: ${url} inflates to ${inflated.byteLength} bytes, not the manifest's ${manifest.bytes}`)
    }
    return { manifest, tables: parseCutIsland(inflated, manifest) }
}

/**
 * Fetch the island and put it in the scene: one indirect draw of the clusters the pass chose and did not cull,
 * shaded from a picture of the island's heights; the clusters it culled, as ghosts for the observer; and under it
 * all, what shows through a tear.
 */
export async function loadIsland(gfx: ExhibitGfx, assetsUrl: string, signal: AbortSignal): Promise<Island> {
    const { manifest, tables } = await fetchIsland(assetsUrl, signal)
    const side = Math.round(Math.sqrt(manifest.vertexCount)) - 1
    const draw = createClusterDraw(tables.positions, tables, manifest.maxTriangles)
    const cut = createCut(draw, tables.bounds, manifest.levels.length)

    // The heights as a picture, a texel a vertex. With smaller copies of itself: the far shore is seen at a
    // grazing angle, a pixel there covers many texels, and without them it would glitter as the camera drifts.
    const packed = packHeights(tables.positions, side)
    const heights = new DataTexture(packed.texels, packed.widthPx, packed.widthPx, RGBAFormat, UnsignedByteType)
    heights.name = 'near-and-far-heights'
    heights.generateMipmaps = true
    heights.minFilter = LinearMipmapLinearFilter
    heights.magFilter = LinearFilter
    heights.anisotropy = 4
    heights.needsUpdate = true

    const group = new Group()
    group.name = 'near-and-far-island'
    const island = createIslandMaterial(gfx.stage, draw, {
        heights,
        side,
        sizeM: manifest.sizeM,
        lowM: packed.lowM,
        rangeM: packed.rangeM,
    })
    island.material.name = 'near-and-far-island'
    // The ghosts are in the shared colors, as E2.7's: red outside the frustum, blue facing away.
    const outside = createClusterGhostMaterial(gfx.stage, draw, CLUSTER_LIST_OUTSIDE, PALETTE.rejectedFrustum.hex)
    outside.name = 'near-and-far-ghosts-outside'
    const facingAway = createClusterGhostMaterial(gfx.stage, draw, CLUSTER_LIST_FACING_AWAY, PALETTE.faceHidden.hex)
    facingAway.name = 'near-and-far-ghosts-facing-away'
    const materials = [island.material, outside, facingAway]
    const meshes = [
        createClusterListMesh(draw, CLUSTER_LIST_DRAWN, island.material, 'near-and-far-clusters'),
        createClusterListMesh(draw, CLUSTER_LIST_OUTSIDE, outside, 'near-and-far-ghosts-outside'),
        createClusterListMesh(draw, CLUSTER_LIST_FACING_AWAY, facingAway, 'near-and-far-ghosts-facing-away'),
    ]
    // Only the observer draws the ghosts. A ghost is hidden by a mask in the fragment stage, so anywhere else its
    // vertex stage would still pull 64 triangles for every culled cluster, to show none of them: in the
    // visitor's own view the clusters outside the frustum are off the screen anyway.
    for (const ghost of meshes.slice(1)) {
        ghost.layers.set(OBSERVER_LAYER)
    }
    group.add(...meshes)

    const underlayMaterial = createUnderlayMaterial(gfx.stage)
    underlayMaterial.name = 'near-and-far-underlay'
    const underlay = new Mesh(new PlaneGeometry(manifest.sizeM, manifest.sizeM), underlayMaterial)
    underlay.name = 'near-and-far-underlay'
    underlay.geometry.name = 'near-and-far-underlay-quad'
    underlay.geometry.rotateX(-Math.PI / 2)
    // No level ever makes a vertex, so no triangle of any level is lower than the island's lowest vertex.
    underlay.position.y = packed.lowM - UNDERLAY_BELOW_M
    underlay.frustumCulled = false
    underlay.matrixAutoUpdate = false
    underlay.updateMatrix()
    group.add(underlay)
    gfx.scene.add(group)

    // The ghosts are first drawn at the first Freeze and the underlay at the first tear. Their pipelines are
    // made now, with everything on show, so neither moment waits for one. three makes them for the target a
    // frame is drawn into only while no render target is set, and a capture's off-screen output counts as one:
    // it is set aside for the compile, so a capture warms what a phone warms.
    const target = gfx.renderer.getRenderTarget()
    gfx.renderer.setRenderTarget(null)
    await gfx.renderer.compileAsync(gfx.scene, gfx.cameras.observer)
    gfx.renderer.setRenderTarget(target)
    underlay.visible = false

    return {
        manifest,
        tables,
        side,
        draw,
        cut,
        group,
        setLens(on) {
            island.lens.value = on ? 1 : 0
        },
        setUnderlay(shown) {
            underlay.visible = shown
        },
        dispose() {
            gfx.scene.remove(group)
            for (const mesh of meshes) {
                mesh.geometry.dispose()
            }
            underlay.geometry.dispose()
            for (const material of materials) {
                material.dispose()
            }
            underlayMaterial.dispose()
            heights.dispose()
            cut.dispose()
            draw.dispose()
        },
    }
}
