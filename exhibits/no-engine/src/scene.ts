import { Color, Mesh, PlaneGeometry, RenderTarget, SRGBColorSpace, Scene } from 'three'
import type { Texture } from 'three'
import type { WebGPURenderer } from 'three/webgpu'

import { PALETTE, TOWN_KINDS, computeTownBounds, scatterTown } from '@cutaway/core'
import type { Town, TownBounds } from '@cutaway/core'
import { InstanceSet, buildTownInstances } from '@cutaway/gfx'
import type { ExhibitGfx } from '@cutaway/kit'

import { createGroundMaterial, createSideBySideMaterial } from './compose.tsl.ts'

/** The ground's color: asphalt. Both sides draw it from this. */
export const GROUND_ALBEDO = [0.05, 0.055, 0.07] as const

export interface TwoTowns {
    readonly town: Town
    readonly bounds: TownBounds
    /** The instance data both sides draw from, eight floats an object. */
    readonly data: Float32Array
    /** three's side: the instances, and the scene they are drawn from into `byThree`. */
    readonly instances: InstanceSet
    readonly threeScene: Scene
    readonly byThree: RenderTarget
    /** A texture three made and the raw side draws into. */
    readonly byRaw: RenderTarget
    /** The line between the pictures, in physical pixels. */
    readonly splitPx: { value: number }
    /** Half the ground quad's side. */
    readonly groundHalfM: number
    readonly radiusM: number
    /** Match both targets to the drawing buffer. True when they changed size. */
    fit: (widthPx: number, heightPx: number) => boolean
    dispose: () => void
}

function isGpuTexture(value: unknown): value is GPUTexture {
    return typeof value === 'object' && value !== null && 'createView' in value && 'format' in value
}

export function isGpuDevice(value: unknown): value is GPUDevice {
    return typeof value === 'object' && value !== null && 'createRenderPipeline' in value && 'queue' in value
}

/**
 * The GPU texture behind one of three's. three keeps what it makes on the device in a map on its backend; this
 * is the escape hatch D1 names, and the one place the exhibit reaches into three for something not in its API.
 */
export function gpuTextureOf(renderer: WebGPURenderer, texture: Texture): GPUTexture | null {
    const backend: object = renderer.backend
    const get: unknown = Reflect.get(backend, 'get')
    if (typeof get !== 'function') {
        return null
    }
    const data: unknown = Reflect.apply(get, backend, [texture])
    const gpu: unknown = typeof data === 'object' && data !== null && 'texture' in data ? data.texture : null
    return isGpuTexture(gpu) ? gpu : null
}

export function buildTwoTowns(gfx: ExhibitGfx, seed: number, count: number): TwoTowns {
    const { stage, artKit } = gfx
    const town = scatterTown(seed, count)
    const bounds = computeTownBounds(
        town,
        TOWN_KINDS.map((name) => artKit.model(name)),
    )
    const { data, runs } = buildTownInstances(town, bounds, artKit)
    const instances = new InstanceSet({ kit: artKit, stage, runs, data })

    const halfW = (town.layout.blocksX * town.layout.pitchX) / 2
    const halfD = (town.layout.blocksZ * town.layout.pitchZ) / 2
    const radiusM = Math.hypot(halfW, halfD)
    const groundHalfM = radiusM * 1.5
    const groundGeometry = new PlaneGeometry(groundHalfM * 2, groundHalfM * 2)
    groundGeometry.rotateX(-Math.PI / 2)
    const groundMaterial = createGroundMaterial(stage, GROUND_ALBEDO)
    const ground = new Mesh(groundGeometry, groundMaterial)
    ground.name = 'no-engine-three-ground'
    ground.frustumCulled = false

    const threeScene = new Scene()
    threeScene.name = 'no-engine-three-town'
    threeScene.background = new Color(PALETTE.stage.hex)
    threeScene.add(ground, instances.object)

    // Both pictures are kept as the screen will show them (sRGB), four samples a pixel while being drawn.
    const byThree = new RenderTarget(1, 1, { samples: 4 })
    byThree.texture.name = 'no-engine-by-three'
    byThree.texture.colorSpace = SRGBColorSpace
    const byRaw = new RenderTarget(1, 1, { depthBuffer: false })
    byRaw.texture.name = 'no-engine-by-raw'
    byRaw.texture.colorSpace = SRGBColorSpace

    const plane = new PlaneGeometry(1, 1)
    const { material, splitPx } = createSideBySideMaterial(byThree.texture, byRaw.texture)
    const quad = new Mesh(plane, material)
    quad.name = 'no-engine-side-by-side'
    quad.frustumCulled = false
    gfx.scene.add(quad)

    let widthPx = 0
    let heightPx = 0
    return {
        town,
        bounds,
        data,
        instances,
        threeScene,
        byThree,
        byRaw,
        splitPx,
        groundHalfM,
        radiusM,
        fit(w, h) {
            if (w === widthPx && h === heightPx) {
                return false
            }
            widthPx = w
            heightPx = h
            byThree.setSize(w, h)
            byRaw.setSize(w, h)
            return true
        },
        dispose() {
            gfx.scene.remove(quad)
            instances.dispose()
            groundGeometry.dispose()
            groundMaterial.dispose()
            plane.dispose()
            material.dispose()
            byThree.dispose()
            byRaw.dispose()
        },
    }
}
