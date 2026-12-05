import {
    BoxGeometry,
    BufferGeometry,
    Color,
    DepthTexture,
    Float32BufferAttribute,
    FloatType,
    HalfFloatType,
    LineSegments,
    Mesh,
    PlaneGeometry,
    RenderTarget,
    Scene,
} from 'three'
import type { Material } from 'three'
import { positionWorld, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { PALETTE, pyramidLevels } from '@cutaway/core'
import { createDepthPyramid, fogged, lit, swatch } from '@cutaway/gfx'
import type { DepthPyramidBuffers } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import {
    createCityMaterial,
    createGhostMaterial,
    createPresentMaterial,
    createPyramidPanelMaterial,
} from './city.tsl.ts'
import { GHOST_CAP, KINDS, createHideBuffers, createHideKernels } from './hide.tsl.ts'
import type { HideBuffers, HideKernels } from './hide.tsl.ts'
import { cityLayout, kindShape } from './technique.ts'
import type { PropShape } from './technique.ts'

/** Kit models for the two kinds of prop, and how much bigger than the kit they are drawn. */
const PROP_MODELS = ['box_A', 'bush'] as const
const PROP_SCALE = 4

/** The twelve edges of a box from -1 to 1, as line-segment vertices. */
function boxEdges(): BufferGeometry {
    const corners = [
        [-1, -1, -1],
        [1, -1, -1],
        [1, 1, -1],
        [-1, 1, -1],
        [-1, -1, 1],
        [1, -1, 1],
        [1, 1, 1],
        [-1, 1, 1],
    ]
    const pairs = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7]
    const geometry = new BufferGeometry()
    geometry.setAttribute(
        'position',
        new Float32BufferAttribute(
            pairs.flatMap((i) => corners[i] ?? [0, 0, 0]),
            3,
        ),
    )
    return geometry
}

export interface HideScene {
    readonly buffers: HideBuffers
    readonly props: readonly PropShape[]
    /** Triangles in one copy of each kind. */
    readonly triangles: readonly number[]
    /** The scene the exhibit draws itself, twice a frame, into `target`. */
    readonly city: Scene
    /** Phase 0's draws, then phase 1's. */
    readonly draws: readonly Mesh[]
    readonly target: RenderTarget
    /** Built for the current size of the target; `fit` rebuilds them. */
    pyramid: DepthPyramidBuffers | null
    kernels: HideKernels | null
    /** Match the target, the pyramid and the kernels to the drawing buffer. True when they were rebuilt. */
    fit: (widthPx: number, heightPx: number, nearM: number, farM: number) => boolean
    readonly panelRect: () => ReturnType<typeof createPyramidPanelMaterial>['rect'] | null
    setPanelVisible: (visible: boolean) => void
    dispose: () => void
}

export function buildHideScene(gfx: ExhibitGfx): HideScene {
    const kit = PROP_MODELS.map((name) => gfx.artKit.model(name))
    const props = kit.map((model) => kindShape(model.min, model.max, PROP_SCALE))
    const building = new BoxGeometry(1, 1, 1)
    building.translate(0, 0.5, 0)
    const models = [building, ...kit.map((model) => model.geometry)]
    const indexCounts = models.map((model) => model.index?.count ?? 0)
    const layout = cityLayout()
    const buffers = createHideBuffers(layout.total, layout.buildings, indexCounts)

    const city = new Scene()
    city.name = 'hide-and-seek-city'
    city.background = new Color(PALETTE.stage.hex)
    const materials: Material[] = []
    const geometries: BufferGeometry[] = [building]
    const draws: Mesh[] = []
    for (let phase = 0; phase < 2; phase++) {
        for (let kind = 0; kind < KINDS; kind++) {
            // A copy per draw: the indirect offset belongs to the geometry.
            const geometry = (models[kind] ?? building).clone()
            geometry.setIndirect(buffers.args, (phase * KINDS + kind) * 5 * 4)
            geometries.push(geometry)
            const material = createCityMaterial(gfx.stage, buffers, kind, phase, gfx.artKit.texture)
            materials.push(material)
            const mesh = new Mesh(geometry, material)
            const what = kind === 0 ? 'buildings' : (PROP_MODELS[kind - 1] ?? 'props')
            mesh.name = `hide-and-seek-phase${phase + 1}-${what}`
            mesh.frustumCulled = false
            mesh.count = layout.total
            draws.push(mesh)
        }
    }
    const groundGeometry = new PlaneGeometry(layout.halfM * 2.4, layout.halfM * 2.4)
    groundGeometry.rotateX(-Math.PI / 2)
    geometries.push(groundGeometry)
    const groundMaterial = new MeshBasicNodeMaterial()
    groundMaterial.colorNode = vec4(
        fogged(gfx.stage, lit(gfx.stage, swatch(0x3b4049), vec3(0, 1, 0)), positionWorld),
        1,
    )
    groundMaterial.fog = false
    materials.push(groundMaterial)
    const ground = new Mesh(groundGeometry, groundMaterial)
    ground.name = 'hide-and-seek-ground'
    ground.frustumCulled = false
    city.add(ground, ...draws)

    const depth = new DepthTexture(1, 1)
    depth.type = FloatType
    const target = new RenderTarget(1, 1, { type: HalfFloatType, depthTexture: depth })
    target.texture.name = 'hide-and-seek-picture'

    // ----- On the screen: the picture, the ghosts, the panel -----
    const presentGeometry = new PlaneGeometry(1, 1)
    geometries.push(presentGeometry)
    const presentMaterial = createPresentMaterial(target.texture)
    materials.push(presentMaterial)
    const present = new Mesh(presentGeometry, presentMaterial)
    present.name = 'hide-and-seek-picture'
    present.frustumCulled = false
    present.renderOrder = -10

    const ghostGeometry = boxEdges()
    ghostGeometry.setIndirect(buffers.ghostArgs)
    geometries.push(ghostGeometry)
    const ghostMaterial = createGhostMaterial(gfx.stage, buffers, GHOST_CAP)
    materials.push(ghostMaterial)
    const ghostLines = new LineSegments(ghostGeometry, ghostMaterial)
    ghostLines.name = 'hide-and-seek-occluded-ghosts'
    ghostLines.frustumCulled = false
    ghostLines.count = GHOST_CAP

    const panelGeometry = new PlaneGeometry(1, 1)
    geometries.push(panelGeometry)
    const panelMesh = new Mesh(panelGeometry)
    panelMesh.name = 'hide-and-seek-pyramid-panel'
    panelMesh.frustumCulled = false
    panelMesh.renderOrder = 10
    gfx.scene.add(present, ghostLines, panelMesh)

    const scene: HideScene = {
        buffers,
        props,
        triangles: indexCounts.map((n) => n / 3),
        city,
        draws,
        target,
        pyramid: null,
        kernels: null,
        fit(widthPx, heightPx, nearM, farM) {
            if (target.width === widthPx && target.height === heightPx && scene.pyramid !== null) {
                return false
            }
            target.setSize(widthPx, heightPx)
            for (const pass of scene.pyramid?.passes ?? []) {
                pass.dispose()
            }
            disposeKernels()
            scene.pyramid = createDepthPyramid(depth, widthPx, heightPx)
            // Nothing drawn yet is as far as can be: the first one-phase test then hides nothing.
            scene.pyramid.buffer.array.fill(1)
            const shape = { buffer: scene.pyramid.buffer, levels: pyramidLevels(widthPx, heightPx), widthPx, heightPx }
            scene.kernels = createHideKernels(buffers, shape)
            const panel = createPyramidPanelMaterial(shape, nearM, farM)
            if (panelMesh.material instanceof MeshBasicNodeMaterial) {
                panelMesh.material.dispose()
            }
            panelMesh.material = panel.material
            panelState = panel
            return true
        },
        panelRect: () => panelState?.rect ?? null,
        setPanelVisible(visible) {
            panelMesh.visible = visible
        },
        dispose() {
            gfx.scene.remove(present, ghostLines, panelMesh)
            for (const pass of scene.pyramid?.passes ?? []) {
                pass.dispose()
            }
            disposeKernels()
            panelState?.material.dispose()
            target.dispose()
            for (const geometry of geometries) {
                geometry.dispose()
            }
            for (const material of materials) {
                material.dispose()
            }
        },
    }
    let panelState: ReturnType<typeof createPyramidPanelMaterial> | null = null
    const disposeKernels = (): void => {
        const kernels = scene.kernels
        if (kernels === null) {
            return
        }
        for (const kernel of Object.values(kernels)) {
            kernel.dispose()
        }
        scene.kernels = null
    }
    return scene
}
