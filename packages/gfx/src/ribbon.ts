import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh } from 'three'
import type { Material } from 'three'

/**
 * A flat strip of quads laid over ground: a river (E6.11), a road (E6.12). Six vertices a segment, each with a `flow`
 * number that the ribbon's material may animate along. Made once with room for `capacity` segments.
 */
export class Ribbon {
    readonly mesh: Mesh
    readonly #position: BufferAttribute
    readonly #flow: BufferAttribute
    #segments = 0

    constructor(name: string, capacity: number, material: Material) {
        this.#position = new BufferAttribute(new Float32Array(capacity * 18), 3)
        this.#flow = new BufferAttribute(new Float32Array(capacity * 6), 1)
        this.#position.setUsage(DynamicDrawUsage)
        this.#flow.setUsage(DynamicDrawUsage)
        const geometry = new BufferGeometry()
        geometry.setAttribute('position', this.#position)
        geometry.setAttribute('flow', this.#flow)
        geometry.setDrawRange(0, 0)
        this.mesh = new Mesh(geometry, material)
        this.mesh.name = name
        this.mesh.frustumCulled = false
        this.mesh.matrixAutoUpdate = false
    }

    clear(): void {
        this.#segments = 0
    }

    /** One segment from a to b, `widthM` wide, lying flat. `flowA` and `flowB` are the `flow` at each end. */
    add(
        ax: number,
        ay: number,
        az: number,
        bx: number,
        by: number,
        bz: number,
        widthM: number,
        flowA: number,
        flowB: number,
    ): void {
        if ((this.#segments + 1) * 6 > this.#flow.count) {
            return
        }
        const length = Math.hypot(bx - ax, bz - az) || 1
        const px = (-(bz - az) / length) * widthM * 0.5
        const pz = ((bx - ax) / length) * widthM * 0.5
        // Each end reaches half a width past its point, so that a bend has no notch in it.
        const ex = ((bx - ax) / length) * widthM * 0.5
        const ez = ((bz - az) / length) * widthM * 0.5
        const v = this.#segments * 6
        this.#put(v, ax - px - ex, ay, az - pz - ez, flowA)
        this.#put(v + 1, ax + px - ex, ay, az + pz - ez, flowA)
        this.#put(v + 2, bx - px + ex, by, bz - pz + ez, flowB)
        this.#put(v + 3, bx - px + ex, by, bz - pz + ez, flowB)
        this.#put(v + 4, ax + px - ex, ay, az + pz - ez, flowA)
        this.#put(v + 5, bx + px + ex, by, bz + pz + ez, flowB)
        this.#segments += 1
    }

    #put(v: number, x: number, y: number, z: number, flow: number): void {
        const p = this.#position.array
        p[v * 3] = x
        p[v * 3 + 1] = y
        p[v * 3 + 2] = z
        this.#flow.array[v] = flow
    }

    commit(): void {
        this.#position.needsUpdate = true
        this.#flow.needsUpdate = true
        this.mesh.geometry.setDrawRange(0, this.#segments * 6)
    }

    dispose(): void {
        this.mesh.geometry.dispose()
    }
}
