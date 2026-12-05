import {
    BoxGeometry,
    Color,
    DepthTexture,
    FloatType,
    HalfFloatType,
    Mesh,
    PlaneGeometry,
    RenderTarget,
    Scene,
} from 'three'
import type { BufferGeometry, Material } from 'three'
import type { ComputeNode } from 'three/webgpu'

import { PALETTE } from '@cutaway/core'
import { CrowdInstances, GpuCuller, createDepthPyramid, gpuCullLookup } from '@cutaway/gfx'
import type { CrowdKit, StageUniforms } from '@cutaway/gfx'

import {
    createCrowdSwitches,
    createGhostMaterial,
    createPresentMaterial,
    createWalkerBoxMaterial,
    createWalkerMaterial,
} from './crowd.tsl.ts'
import type { CrowdSwitches } from './crowd.tsl.ts'

/**
 * A walker's height, in the world's units. The streamed city is built in the kit's units, where a lot is two wide
 * and a parked car one and a half long, so a person is about two thirds of a unit (E7.2's are a little taller).
 */
export const WALKER_HEIGHT_M = 0.65
/** Level errors, finest first: the skeleton is exact; the box misses about a limb's width. */
export const LEVEL_ERRORS_M = [0, 0.12] as const
/** The draws, in the culler's order: two levels, then occlusion's rejects. */
export const DRAW_SKELETON = 0
export const DRAW_BOX = 1
export const DRAW_GHOST = 2

/**
 * The frame the capstone draws itself, as E2.5 does: the city into a target of its own, a depth pyramid from that
 * target's depth, the cull, then the crowd over the city. Kit's own render only shows the target, with the X-ray
 * drawn over it.
 */
export interface TourScene {
    /** The streamed city: the tile tree's tiles and its ground. */
    readonly city: Scene
    /** The crowd's three indirect draws. Drawn into the same target after the city, without clearing it. */
    readonly crowdScene: Scene
    readonly target: RenderTarget
    readonly crowd: CrowdInstances
    readonly culler: GpuCuller
    readonly switches: CrowdSwitches
    /** One mesh per draw, `DRAW_SKELETON` to `DRAW_GHOST`. */
    readonly draws: readonly Mesh[]
    /** The quad in kit's scene that shows the target. */
    readonly present: Mesh
    /** The pyramid's passes for the target's current size; empty until the first `fit`. */
    pyramid: ComputeNode[]
    /** Size the target and rebuild the pyramid and the cull for it. */
    fit: (widthPx: number, heightPx: number) => void
    dispose: () => void
}

export function buildTourScene(stage: StageUniforms, kit: CrowdKit, capacity: number, kitScene: Scene): TourScene {
    const materials: Material[] = []
    const geometries: BufferGeometry[] = []
    const city = new Scene()
    city.name = 'the-tour-city'
    city.background = new Color(PALETTE.stage.hex)
    const crowdScene = new Scene()
    crowdScene.name = 'the-tour-crowd'
    crowdScene.background = null

    // ----- The crowd: E4.3's characters, drawn through E2.4's culler -----
    const crowd = new CrowdInstances(kit, stage, capacity)
    const box = new BoxGeometry(0.2, WALKER_HEIGHT_M, 0.12)
    box.translate(0, WALKER_HEIGHT_M / 2, 0)
    box.name = 'the-tour-walker-box'
    const culler = new GpuCuller(capacity, [kit.geometry, box, kit.geometry], {
        levelErrorsM: LEVEL_ERRORS_M,
        ghosts: true,
    })
    // The culler keeps copies to draw indirectly; the original box is not needed.
    box.dispose()
    const switches = createCrowdSwitches()
    const id = (kind: number) => gpuCullLookup(culler.buffers, kind).id
    const drawMaterials = [
        createWalkerMaterial(stage, crowd.textures, id(DRAW_SKELETON), switches),
        createWalkerBoxMaterial(stage, crowd.textures, id(DRAW_BOX)),
        createGhostMaterial(stage, crowd.textures, id(DRAW_GHOST), switches),
    ]
    materials.push(...drawMaterials)
    const names = ['the-tour-walkers', 'the-tour-walker-boxes', 'the-tour-hidden-walkers']
    const draws = culler.geometries.map((geometry, kind) => {
        const mesh = new Mesh(geometry, drawMaterials[kind])
        mesh.name = names[kind] ?? `the-tour-draw-${kind}`
        // Rule 4: three's culling is off. The draw's instance count comes from the GPU (indirect arguments).
        mesh.frustumCulled = false
        mesh.matrixAutoUpdate = false
        mesh.count = capacity
        // The ghosts go last and over everything.
        mesh.renderOrder = kind === DRAW_GHOST ? 10 : 0
        return mesh
    })
    crowdScene.add(...draws)

    // ----- The target the city and the crowd are drawn into -----
    const depth = new DepthTexture(1, 1)
    depth.type = FloatType
    const target = new RenderTarget(1, 1, { type: HalfFloatType, depthTexture: depth })
    target.texture.name = 'the-tour-picture'
    const plane = new PlaneGeometry(1, 1)
    geometries.push(plane)
    const presentMaterial = createPresentMaterial(target.texture)
    materials.push(presentMaterial)
    const present = new Mesh(plane, presentMaterial)
    present.name = 'the-tour-picture'
    present.frustumCulled = false
    present.renderOrder = -10
    kitScene.add(present)

    let widthNow = 0
    let heightNow = 0
    const scene: TourScene = {
        city,
        crowdScene,
        target,
        crowd,
        culler,
        switches,
        draws,
        present,
        pyramid: [],
        fit(widthPx, heightPx) {
            if (widthPx === widthNow && heightPx === heightNow) {
                return
            }
            widthNow = widthPx
            heightNow = heightPx
            target.setSize(widthPx, heightPx)
            for (const pass of scene.pyramid) {
                pass.dispose()
            }
            // A new size of depth target needs a new pyramid and a new cull, as in E2.5 (D54).
            const pyramid = createDepthPyramid(depth, widthPx, heightPx)
            scene.pyramid = pyramid.passes
            culler.setPyramid({ buffer: pyramid.buffer, levels: pyramid.levels, widthPx, heightPx })
        },
        dispose() {
            kitScene.remove(present)
            crowdScene.remove(...draws)
            for (const pass of scene.pyramid) {
                pass.dispose()
            }
            culler.dispose()
            crowd.dispose()
            target.dispose()
            depth.dispose()
            for (const material of materials) {
                material.dispose()
            }
            for (const geometry of geometries) {
                geometry.dispose()
            }
        },
    }
    return scene
}
