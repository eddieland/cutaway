import { DataTexture, Mesh, NearestFilter, PlaneGeometry, RGBAFormat, UnsignedByteType } from 'three'
import type { Vector2 } from 'three'

import { UNREACHED } from '@cutaway/sim'
import type { FlowSolver } from '@cutaway/sim'

import { CELL_FRONT, CELL_OPEN, CELL_SEALED, CELL_WALL, createFlowGroundMaterial } from './flow-ground.tsl.ts'
import type { StageUniforms } from './stage.tsl.ts'

/**
 * A flow field's map, drawn as the ground it describes: one quad, and a texture with a texel per cell that
 * `sync` repaints from a solver. What each view shows is in the material (flow-ground.tsl.ts).
 */
export class FlowGround {
    readonly object: Mesh

    readonly #texels: Uint8Array
    readonly #texture: DataTexture
    readonly #geometry: PlaneGeometry
    readonly #material: { dispose: () => void }
    readonly #corner: { value: Vector2 }
    readonly #widthM: number
    readonly #heightM: number

    constructor(stage: StageUniforms, widthCells: number, heightCells: number, cellM: number) {
        this.#texels = new Uint8Array(widthCells * heightCells * 4)
        this.#texture = new DataTexture(this.#texels, widthCells, heightCells, RGBAFormat, UnsignedByteType)
        this.#texture.minFilter = NearestFilter
        this.#texture.magFilter = NearestFilter
        this.#texture.generateMipmaps = false
        this.#texture.needsUpdate = true
        this.#widthM = widthCells * cellM
        this.#heightM = heightCells * cellM
        this.#geometry = new PlaneGeometry(this.#widthM, this.#heightM)
        this.#geometry.rotateX(-Math.PI / 2)
        const { material, corner } = createFlowGroundMaterial(stage, this.#texture, widthCells, heightCells, cellM)
        this.#material = material
        this.#corner = corner
        this.object = new Mesh(this.#geometry, material)
        this.object.name = 'flow-ground'
        this.object.frustumCulled = false
        this.object.matrixAutoUpdate = false
        this.object.renderOrder = -1
    }

    /** Put the grid's first corner at this place in the world, and the quad `liftM` above the ground. */
    place(cornerX: number, cornerZ: number, liftM = 0): void {
        this.#corner.value.set(cornerX, cornerZ)
        this.object.position.set(cornerX + this.#widthM / 2, liftM, cornerZ + this.#heightM / 2)
        this.object.updateMatrix()
    }

    /** Repaint from the solver: distances, arrows, walls, sealed pockets, and the wavefront of a solve in progress. */
    sync(solver: FlowSolver): void {
        const { field, pending, solving, frontDist, grid } = solver
        const texels = this.#texels
        for (let cell = 0; cell < grid.walls.length; cell++) {
            const at = cell * 4
            // Behind the wavefront the new answer shows; ahead of it, the one agents are still using.
            const fresh = pending.dist[cell] ?? UNREACHED
            const behind = solving && fresh <= frontDist
            const dist = behind ? fresh : (field.dist[cell] ?? UNREACHED)
            let kind = CELL_OPEN
            if (grid.walls[cell] === 1) {
                kind = CELL_WALL
            } else if (behind && fresh >= frontDist - 2) {
                kind = CELL_FRONT
            } else if (dist === UNREACHED) {
                kind = CELL_SEALED
            }
            texels[at] = dist === UNREACHED ? 255 : Math.min(254, dist >> 1)
            // Arrows come from the finished field; a cell the wave has just passed has none yet.
            texels[at + 1] = behind ? 127 : ((field.dirX[cell] ?? 0) + 1) * 127
            texels[at + 2] = behind ? 127 : ((field.dirY[cell] ?? 0) + 1) * 127
            texels[at + 3] = kind
        }
        this.#texture.needsUpdate = true
    }

    dispose(): void {
        this.#geometry.dispose()
        this.#material.dispose()
        this.#texture.dispose()
    }
}
