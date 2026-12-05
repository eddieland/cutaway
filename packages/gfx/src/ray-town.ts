import { DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three'
import type { MeshBasicNodeMaterial } from 'three/webgpu'

import { buildRayTree, packRayTree } from '@cutaway/core'
import type { RayTree, SunSettings } from '@cutaway/core'

import { createRayTownMaterial } from './ray-town.tsl.ts'
import type { RayTownMaterial } from './ray-town.tsl.ts'

/** Both textures are this wide: 512 nodes a row, 1024 boxes a row. */
export const RAY_TOWN_WIDTH_PX = 1024
const WIDTH_PX = RAY_TOWN_WIDTH_PX

/** Boxes to trace: xyz per box for each corner, and linear RGB per box. */
export interface TownBoxes {
    readonly count: number
    readonly min: Float32Array
    readonly max: Float32Array
    readonly albedo: Float32Array
}

/** The ground's slab reaches this far past the outermost box, and is this thick. */
const GROUND_MARGIN_M = 20
const GROUND_THICK_M = 1

/**
 * The first `count` boxes of a world, and the ground under them as one more box, the last: a ray that misses every
 * building still lands.
 */
export function groundedBoxes(
    min: Float32Array,
    max: Float32Array,
    albedo: Float32Array,
    count: number,
    groundAlbedo: readonly [number, number, number],
    marginM = GROUND_MARGIN_M,
): TownBoxes {
    const boxes = {
        count: count + 1,
        min: new Float32Array((count + 1) * 3),
        max: new Float32Array((count + 1) * 3),
        albedo: new Float32Array((count + 1) * 3),
    }
    boxes.min.set(min.subarray(0, count * 3))
    boxes.max.set(max.subarray(0, count * 3))
    boxes.albedo.set(albedo.subarray(0, count * 3))
    let reach = 0
    for (let box = 0; box < count; box++) {
        reach = Math.max(
            reach,
            Math.abs(min[box * 3] ?? 0),
            Math.abs(max[box * 3] ?? 0),
            Math.abs(min[box * 3 + 2] ?? 0),
            Math.abs(max[box * 3 + 2] ?? 0),
        )
    }
    reach += marginM
    boxes.min.set([-reach, -GROUND_THICK_M, -reach], count * 3)
    boxes.max.set([reach, 0, reach], count * 3)
    boxes.albedo.set(groundAlbedo, count * 3)
    return boxes
}

function floatTexture(name: string, data: Float32Array, heightPx: number): DataTexture {
    const texture = new DataTexture(data, WIDTH_PX, heightPx, RGBAFormat, FloatType)
    texture.name = name
    texture.minFilter = NearestFilter
    texture.magFilter = NearestFilter
    texture.needsUpdate = true
    return texture
}

/**
 * A town of boxes ready for rays: the tree script walks (`tree`), the same tree and the boxes' colors as float
 * textures, and the material that walks them in the fragment stage (docs/ROADMAP.md, Track R). Draw the material
 * with a `TraceFrame`.
 */
export class RayTown {
    readonly tree: RayTree
    readonly rays: RayTownMaterial
    /** The tree and the boxes' colors as float textures, `RAY_TOWN_WIDTH_PX` wide, for another material to walk. */
    readonly treeTexture: DataTexture
    readonly colorTexture: DataTexture

    constructor(name: string, boxes: TownBoxes, settings: SunSettings, withStrip: boolean) {
        this.tree = buildRayTree(boxes.min, boxes.max, boxes.count)
        const packed = packRayTree(this.tree, WIDTH_PX)
        const colorRows = Math.max(1, Math.ceil(boxes.count / WIDTH_PX))
        const colors = new Float32Array(WIDTH_PX * colorRows * 4)
        for (let box = 0; box < boxes.count; box++) {
            colors.set(boxes.albedo.subarray(box * 3, box * 3 + 3), box * 4)
        }
        const tree = floatTexture(`${name}-tree`, packed.data, packed.heightPx)
        const color = floatTexture(`${name}-colors`, colors, colorRows)
        this.treeTexture = tree
        this.colorTexture = color
        this.rays = createRayTownMaterial(tree, color, WIDTH_PX, this.tree.nodeCount, settings, withStrip)
        this.rays.material.name = `${name}-rays`
        this.rays.setSun(settings)
    }

    get material(): MeshBasicNodeMaterial {
        return this.rays.material
    }

    dispose(): void {
        this.rays.material.dispose()
        this.treeTexture.dispose()
        this.colorTexture.dispose()
    }
}
