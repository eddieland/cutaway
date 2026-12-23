import {
    DataTexture,
    DataUtils,
    DynamicDrawUsage,
    HalfFloatType,
    InstancedBufferAttribute,
    InstancedBufferGeometry,
    LinearFilter,
    Mesh,
    RGFormat,
} from 'three'
import type { MeshBasicNodeMaterial } from 'three/webgpu'

import { createLandSlab } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'
import { GRID_H, GRID_W } from '@cutaway/sim'
import type { Track } from '@cutaway/sim'

import type { Tile } from './board.ts'
import { createWallMaterial } from './wall.tsl.ts'

const COLUMNS = 5

/** Every road on the board, each on a small copy of the land. One texture and one draw for all of them. */
export class RoadWall {
    readonly object: Mesh
    readonly #geometry = new InstancedBufferGeometry()
    readonly #material: MeshBasicNodeMaterial
    readonly #texture: DataTexture
    readonly #texels: Uint16Array
    readonly #place: InstancedBufferAttribute
    readonly #about: InstancedBufferAttribute
    readonly #lengthsM: Float32Array
    #count = 0

    /** `roads`: how many fields there is space for. Each may be shown once. */
    constructor(stage: StageUniforms, roads: number) {
        const rows = Math.ceil(roads / COLUMNS)
        const width = GRID_W * COLUMNS
        const height = GRID_H * rows
        this.#texels = new Uint16Array(width * height * 2)
        this.#texture = new DataTexture(this.#texels, width, height, RGFormat, HalfFloatType)
        this.#texture.minFilter = LinearFilter
        this.#texture.magFilter = LinearFilter
        this.#texture.generateMipmaps = false
        this.#lengthsM = new Float32Array(roads).fill(1)

        const slab = createLandSlab()
        for (const name of ['position', 'normal']) {
            this.#geometry.setAttribute(name, slab.getAttribute(name))
        }
        this.#place = new InstancedBufferAttribute(new Float32Array(roads * 4), 4)
        this.#about = new InstancedBufferAttribute(new Float32Array(roads * 2), 2)
        for (const [name, lanes] of [
            ['tilePlace', this.#place],
            ['tileAbout', this.#about],
        ] as const) {
            lanes.setUsage(DynamicDrawUsage)
            this.#geometry.setAttribute(name, lanes)
        }
        this.#geometry.instanceCount = 0
        this.#material = createWallMaterial(stage, this.#texture, COLUMNS, rows)
        this.object = new Mesh(this.#geometry, this.#material)
        this.object.name = 'oval-champion-wall'
        this.object.frustumCulled = false
        this.object.matrixAutoUpdate = false
    }

    /** Put a road in field `i`, or plain grass for one that is still to be drawn. */
    setRoad(i: number, track: Track | null): void {
        const left = (i % COLUMNS) * GRID_W
        const top = Math.floor(i / COLUMNS) * GRID_H
        for (let row = 0; row < GRID_H; row++) {
            for (let column = 0; column < GRID_W; column++) {
                const from = (row * GRID_W + column) * 2
                const to = ((top + row) * GRID_W * COLUMNS + left + column) * 2
                this.#texels[to] = DataUtils.toHalfFloat(track?.grid[from] ?? -GRID_W)
                this.#texels[to + 1] = DataUtils.toHalfFloat(track?.grid[from + 1] ?? 0)
            }
        }
        this.#lengthsM[i] = track?.lengthM ?? 1
        this.#texture.needsUpdate = true
    }

    begin(): void {
        this.#count = 0
    }

    /** `dimmed`, from 0 to 1: how much of a failed road's gray it wears. */
    show(tile: Tile, road: number, dimmed: number): void {
        const i = this.#count
        this.#place.setXYZW(i, tile.x, tile.z, tile.scale, road)
        this.#about.setXY(i, this.#lengthsM[road] ?? 1, dimmed)
        this.#count += 1
    }

    end(): void {
        this.#place.needsUpdate = true
        this.#about.needsUpdate = true
        this.#geometry.instanceCount = this.#count
    }

    dispose(): void {
        this.#geometry.dispose()
        this.#material.dispose()
        this.#texture.dispose()
    }
}
