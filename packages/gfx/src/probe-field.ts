import {
    DataTexture,
    DataUtils,
    FloatType,
    HalfFloatType,
    LinearFilter,
    NearestFilter,
    RGBAFormat,
    RGFormat,
    Vector3,
} from 'three'
import type { Texture } from 'three'
import { texture, uniform } from 'three/tsl'

import { DEPTH_FLOATS, DEPTH_SIDE, SH_FLOATS, octWrap } from '@cutaway/core'
import type { ProbeGrid } from '@cutaway/core'

/** Probes along a row of the light texture; each takes three texels. */
export const PROBE_SH_PER_ROW = 64
/** Probes along a row of the view-distance texture; each takes a tile. */
export const PROBE_DEPTH_PER_ROW = 32
/** A probe's tile: its 8 x 8 picture and a border of one texel, so the sampler can blend across the fold. */
export const PROBE_TILE = DEPTH_SIDE + 2

/**
 * A probe grid on the GPU: two textures and the handful of numbers a shader needs to find a probe in them.
 *
 *   light           RGBA32F, three texels a probe: its twelve spherical-harmonic floats, read exactly
 *   view distances  RG16F, a 10 x 10 tile a probe: mean distance and mean square, sampled with filtering
 *
 * Both are sized once for the largest grid they will hold, so changing the grid's density rewrites texels and never
 * rebuilds a material. `probe-light.tsl.ts` is the shader that reads them.
 */
export class ProbeField {
    readonly light: DataTexture
    readonly depth: DataTexture
    readonly capacity: number
    readonly uniforms = {
        /** Where probe (0, 0, 0) stands. */
        origin: uniform(new Vector3()),
        /** Probes along x, y and z. */
        size: uniform(new Vector3(2, 2, 2)),
        spacingM: uniform(1),
        /** 1 to give a probe a say only over what it can see; 0 for the plain trilinear blend. */
        visibility: uniform(1),
        /** How much of the probes' light reaches a surface: 1, or 0 with the bounce switched off. */
        strength: uniform(1),
    }

    /**
     * What a shader reads the two textures through. `show` points them at other textures of the same layout, which
     * is how a grid gathered on the GPU (`live-probes.ts`) is shown without rebuilding any material.
     */
    readonly lightNode
    readonly depthNode

    readonly #light: Float32Array
    readonly #depth: Uint16Array
    #lightDirty = false
    #depthDirty = false

    constructor(capacity: number) {
        this.capacity = capacity
        const lightRows = Math.ceil(capacity / PROBE_SH_PER_ROW)
        this.#light = new Float32Array(PROBE_SH_PER_ROW * 3 * lightRows * 4)
        this.light = new DataTexture(this.#light, PROBE_SH_PER_ROW * 3, lightRows, RGBAFormat, FloatType)
        this.light.name = 'probe-light'
        this.light.minFilter = NearestFilter
        this.light.magFilter = NearestFilter
        const depthRows = Math.ceil(capacity / PROBE_DEPTH_PER_ROW)
        this.#depth = new Uint16Array(PROBE_DEPTH_PER_ROW * PROBE_TILE * depthRows * PROBE_TILE * 2)
        this.depth = new DataTexture(
            this.#depth,
            PROBE_DEPTH_PER_ROW * PROBE_TILE,
            depthRows * PROBE_TILE,
            RGFormat,
            HalfFloatType,
        )
        this.depth.name = 'probe-view-distances'
        this.depth.minFilter = LinearFilter
        this.depth.magFilter = LinearFilter
        this.depth.generateMipmaps = false
        this.lightNode = texture(this.light)
        this.depthNode = texture(this.depth)
    }

    /** Read the probes from these textures, laid out as this field's own are; with none, from its own again. */
    show(light: Texture | null, depth: Texture | null): void {
        this.lightNode.value = light ?? this.light
        this.depthNode.value = depth ?? this.depth
    }

    /** Take a whole grid: its shape, and every probe. */
    setGrid(grid: ProbeGrid): void {
        if (grid.count > this.capacity) {
            throw new Error(`A grid of ${grid.count} probes does not fit a field made for ${this.capacity}`)
        }
        this.uniforms.origin.value.set(grid.originX, grid.originY, grid.originZ)
        this.uniforms.size.value.set(grid.nx, grid.ny, grid.nz)
        this.uniforms.spacingM.value = grid.spacingM
        for (let index = 0; index < grid.count; index++) {
            this.writeProbe(grid, index)
        }
    }

    /** Copy one probe from the grid. Nothing reaches the GPU until `commit`. */
    writeProbe(grid: ProbeGrid, index: number): void {
        // Twelve floats are three RGBA texels, side by side.
        this.#light.set(grid.sh.subarray(index * SH_FLOATS, (index + 1) * SH_FLOATS), index * SH_FLOATS)
        this.#lightDirty = true

        const tileX = (index % PROBE_DEPTH_PER_ROW) * PROBE_TILE
        const tileY = Math.floor(index / PROBE_DEPTH_PER_ROW) * PROBE_TILE
        const width = PROBE_DEPTH_PER_ROW * PROBE_TILE
        const from = index * DEPTH_FLOATS
        for (let y = 0; y < PROBE_TILE; y++) {
            for (let x = 0; x < PROBE_TILE; x++) {
                // The border texels repeat the texel across the octahedron's fold.
                const texel = from + octWrap(x - 1, y - 1) * 2
                const at = ((tileY + y) * width + tileX + x) * 2
                this.#depth[at] = DataUtils.toHalfFloat(grid.depth[texel] ?? 0)
                this.#depth[at + 1] = DataUtils.toHalfFloat(grid.depth[texel + 1] ?? 0)
            }
        }
        this.#depthDirty = true
    }

    /** Upload what `writeProbe` changed. Each texture is uploaded whole, so call it once a frame at most. */
    commit(): void {
        if (this.#lightDirty) {
            this.light.needsUpdate = true
            this.#lightDirty = false
        }
        if (this.#depthDirty) {
            this.depth.needsUpdate = true
            this.#depthDirty = false
        }
    }

    dispose(): void {
        this.light.dispose()
        this.depth.dispose()
    }
}
