import type { Vector2 } from 'three'
import { ClusteredLighting } from 'three/examples/jsm/lighting/ClusteredLighting.js'
import type ClusteredLightsNode from 'three/examples/jsm/tsl/lighting/ClusteredLightsNode.js'
import type { Lighting, LightsNode, Scene, StorageBufferAttribute, WebGPURenderer } from 'three/webgpu'

/**
 * The instruments on three's clustered lighting addon. Everything the exhibit reads that the addon does not publish is
 * read here, through type guards, and nowhere else: the cell lists (`_lightIndexes`), the grid's size
 * (`_gridDimensions`) and the list length (`_chunksPerCluster`). These are private fields of r187's
 * ClusteredLightsNode; an upgrade that renames them makes `readGrid` return null, which the HUD and the capture show at
 * once (the same bargain as D57's pass timings).
 */

/** The addon, and a way to free every lights node it made. */
export interface AddonLighting {
    readonly lighting: ClusteredLighting
    dispose: () => void
}

/**
 * The addon as the exhibit configures it. A single cell is the break-it switch: every light in view, every pixel. The
 * addon makes a lights node for every scene the renderer draws while it is set, not only the exhibit's (kit's present
 * pass off screen is another); each holds two textures, so each is remembered here and freed on the way out.
 */
export function createLighting(maxLights: number, tileSizePx: number, slices: number, cap: number): AddonLighting {
    const lighting = new ClusteredLighting(maxLights, tileSizePx, slices, cap)
    const made: ClusteredLightsNode[] = []
    const create = lighting.createNode.bind(lighting)
    lighting.createNode = (lights) => {
        const node = create(lights)
        made.push(node)
        return node
    }
    return {
        lighting,
        dispose() {
            for (const node of made) {
                node.dispose()
            }
            made.length = 0
        },
    }
}

/** The grid one render used: tiles across and down, slices, and where its lists are. */
export interface AddonGrid {
    readonly nx: number
    readonly ny: number
    readonly nz: number
    readonly chunksPerCell: number
    readonly lists: StorageBufferAttribute
}

function isVector2(value: unknown): value is Vector2 {
    return typeof value === 'object' && value !== null && 'isVector2' in value && value.isVector2 === true
}

function isStorage(value: unknown): value is StorageBufferAttribute {
    // The addon's lists are an instanced storage attribute (`instancedArray`), which three marks either way.
    return (
        typeof value === 'object' &&
        value !== null &&
        ('isStorageBufferAttribute' in value || 'isStorageInstancedBufferAttribute' in value)
    )
}

function isClusteredNode(node: LightsNode): node is ClusteredLightsNode {
    return 'isClusteredLightsNode' in node && node.isClusteredLightsNode === true
}

/** The scene's clustered lights node, if the renderer's lighting is the addon. */
export function lightsNodeOf(lighting: Lighting, scene: Scene): ClusteredLightsNode | null {
    const node = lighting.getNode(scene)
    return isClusteredNode(node) ? node : null
}

/** The grid of the node's last render, or null before its first or if the addon's fields have moved. */
export function readGrid(node: ClusteredLightsNode): AddonGrid | null {
    const dims: unknown = Reflect.get(Reflect.get(node, '_gridDimensions') ?? {}, 'value')
    const indexes: unknown = Reflect.get(node, '_lightIndexes')
    const chunks: unknown = Reflect.get(node, '_chunksPerCluster')
    const lists: unknown = indexes === null || indexes === undefined ? null : Reflect.get(indexes, 'value')
    if (!isVector2(dims) || !isStorage(lists) || typeof chunks !== 'number') {
        return null
    }
    return { nx: dims.x, ny: dims.y, nz: node.zSlices, chunksPerCell: chunks, lists }
}

/** The cell lists, read back from the GPU. Resolves a frame or so later. */
export async function readLists(renderer: WebGPURenderer, grid: AddonGrid): Promise<Int32Array> {
    return new Int32Array(await renderer.getArrayBufferAsync(grid.lists))
}
