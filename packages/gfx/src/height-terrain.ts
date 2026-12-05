import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh } from 'three'
import type { Material } from 'three'

import { writeKitSwatchUv } from '@cutaway/core'
import type { KitSwatch } from '@cutaway/core'

/** Corner offsets of a grid square's two triangles, wound to face up. */
const CORNERS = [0, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1, 1] as const

function bandOf(heightM: number, seaLevelM: number, normalY: number): readonly [KitSwatch, number] {
    if (heightM < seaLevelM - 0.3) {
        return ['sand', 0.95]
    }
    if (heightM < seaLevelM + 0.4) {
        return ['sand', 0.15]
    }
    if (normalY < 0.72) {
        return ['rock', 0.5]
    }
    if (heightM > seaLevelM + 9) {
        return ['white', 0.2]
    }
    return heightM > seaLevelM + 4.5 ? ['forest', 0.3] : ['grass', 0.35]
}

/**
 * A square grid of heights as land, the way E6.2 draws it: two flat-shaded triangles a grid square, a meter
 * across, centered on the origin, colored from the kit's palette by height and slope (D25). E6.11 and E6.12 stand on
 * it. The material is the exhibit's, and reads `uv` for the swatch.
 */
export class HeightTerrain {
    readonly mesh: Mesh
    readonly side: number
    /** Half the grid's width in meters: cell (i, j) stands at (i - halfM, j - halfM). */
    readonly halfM: number
    readonly #position: BufferAttribute
    readonly #normal: BufferAttribute
    readonly #uv: BufferAttribute
    readonly #uvs: Float32Array

    constructor(name: string, side: number, material: Material) {
        this.side = side
        this.halfM = (side - 1) / 2
        const squares = (side - 1) * (side - 1)
        this.#uvs = new Float32Array(squares * 12)
        this.#position = new BufferAttribute(new Float32Array(squares * 18), 3)
        this.#normal = new BufferAttribute(new Float32Array(squares * 18), 3)
        this.#uv = new BufferAttribute(this.#uvs, 2)
        const geometry = new BufferGeometry()
        for (const [key, attribute] of [
            ['position', this.#position],
            ['normal', this.#normal],
            ['uv', this.#uv],
        ] as const) {
            attribute.setUsage(DynamicDrawUsage)
            geometry.setAttribute(key, attribute)
        }
        this.mesh = new Mesh(geometry, material)
        this.mesh.name = name
        this.mesh.frustumCulled = false
        this.mesh.matrixAutoUpdate = false
    }

    /** Lay the mesh on a grid of heights, `side` by `side`, row by row. */
    write(heights: Float32Array, seaLevelM: number): void {
        const squaresAcross = this.side - 1
        for (let j = 0; j < squaresAcross; j++) {
            for (let i = 0; i < squaresAcross; i++) {
                this.#writeTriangle(heights, seaLevelM, i, j, 0)
                this.#writeTriangle(heights, seaLevelM, i, j, 1)
            }
        }
        this.#position.needsUpdate = true
        this.#normal.needsUpdate = true
        this.#uv.needsUpdate = true
    }

    #writeTriangle(heights: Float32Array, seaLevelM: number, i: number, j: number, tri: number): void {
        const p = this.#position.array
        const n = this.#normal.array
        const first = ((j * (this.side - 1) + i) * 2 + tri) * 3
        let sumY = 0
        for (let c = 0; c < 3; c++) {
            const ci = i + (CORNERS[tri * 6 + c * 2] ?? 0)
            const cj = j + (CORNERS[tri * 6 + c * 2 + 1] ?? 0)
            const y = heights[cj * this.side + ci] ?? 0
            p[(first + c) * 3] = ci - this.halfM
            p[(first + c) * 3 + 1] = y
            p[(first + c) * 3 + 2] = cj - this.halfM
            sumY += y
        }
        // The face normal: the cross product of two edges.
        const a = first * 3
        const ux = (p[a + 3] ?? 0) - (p[a] ?? 0)
        const uy = (p[a + 4] ?? 0) - (p[a + 1] ?? 0)
        const uz = (p[a + 5] ?? 0) - (p[a + 2] ?? 0)
        const wx = (p[a + 6] ?? 0) - (p[a] ?? 0)
        const wy = (p[a + 7] ?? 0) - (p[a + 1] ?? 0)
        const wz = (p[a + 8] ?? 0) - (p[a + 2] ?? 0)
        const nx = uy * wz - uz * wy
        const ny = uz * wx - ux * wz
        const nz = ux * wy - uy * wx
        const length = Math.hypot(nx, ny, nz) || 1
        const [swatch, shade] = bandOf(sumY / 3, seaLevelM, ny / length)
        for (let c = 0; c < 3; c++) {
            n[(first + c) * 3] = nx / length
            n[(first + c) * 3 + 1] = ny / length
            n[(first + c) * 3 + 2] = nz / length
            writeKitSwatchUv(this.#uvs, (first + c) * 2, swatch, shade)
        }
    }

    /**
     * The land cell under a line of sight (origin then direction, six numbers, as `screenRay` writes), or -1 for
     * the sea and for a miss. Walks along the line half a meter at a time until it is under the ground.
     */
    pick(heights: Float32Array, seaLevelM: number, sight: Float32Array): number {
        const [ox = 0, oy = 0, oz = 0, dx = 0, dy = 0, dz = 0] = sight
        const { side, halfM } = this
        for (let t = 0; t < 900; t += 0.5) {
            const x = Math.round(ox + dx * t + halfM)
            const z = Math.round(oz + dz * t + halfM)
            const y = oy + dy * t
            if (y < seaLevelM) {
                return -1
            }
            if (x >= 0 && z >= 0 && x < side && z < side && y <= (heights[z * side + x] ?? 0)) {
                return z * side + x
            }
        }
        return -1
    }

    dispose(): void {
        this.mesh.geometry.dispose()
    }
}

/**
 * Lakes on a `HeightTerrain`: `filled` is the ground with its hollows raised to the brim (E6.11's flood). Every
 * grid square with a raised corner gets a level quad at the brim, and the ground that stands higher cuts its
 * shore.
 */
export class LakeSurface {
    readonly mesh: Mesh
    readonly #position: BufferAttribute
    readonly #capacity: number

    constructor(name: string, capacity: number, material: Material) {
        this.#capacity = capacity
        this.#position = new BufferAttribute(new Float32Array(capacity * 18), 3)
        this.#position.setUsage(DynamicDrawUsage)
        const geometry = new BufferGeometry()
        geometry.setAttribute('position', this.#position)
        this.mesh = new Mesh(geometry, material)
        this.mesh.name = name
        this.mesh.frustumCulled = false
        this.mesh.matrixAutoUpdate = false
    }

    write(heights: Float32Array, filled: Float32Array, side: number): void {
        const p = this.#position.array
        const halfM = (side - 1) / 2
        const room = this.#capacity * 6
        let v = 0
        for (let j = 0; j < side - 1 && v < room; j++) {
            for (let i = 0; i < side - 1 && v < room; i++) {
                const level = brimOf(heights, filled, side, i, j)
                if (level === -Infinity) {
                    continue
                }
                for (let c = 0; c < 6; c++) {
                    p[v * 3] = i + (CORNERS[c * 2] ?? 0) - halfM
                    p[v * 3 + 1] = level + 0.03
                    p[v * 3 + 2] = j + (CORNERS[c * 2 + 1] ?? 0) - halfM
                    v += 1
                }
            }
        }
        this.#position.needsUpdate = true
        this.mesh.geometry.setDrawRange(0, v)
    }

    dispose(): void {
        this.mesh.geometry.dispose()
    }
}

/** The water level over a grid square: the highest brim among its raised corners, or -Infinity for dry ground. */
function brimOf(heights: Float32Array, filled: Float32Array, side: number, i: number, j: number): number {
    let level = -Infinity
    for (let corner = 0; corner < 4; corner++) {
        const cell = (j + (corner >> 1)) * side + i + (corner & 1)
        const brim = filled[cell] ?? 0
        level = brim > (heights[cell] ?? 0) ? Math.max(level, brim) : level
    }
    return level
}
