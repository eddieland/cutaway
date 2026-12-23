import { Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry } from 'three'
import type { MeshBasicNodeMaterial } from 'three/webgpu'

import { createInkMaterial } from './ink.tsl.ts'

/**
 * Thick ink: rounded lines, dots and boxes, flat on the ground (meters) or flat on the screen (CSS pixels). Debug
 * lines are one pixel wide, which a phone in daylight does not show. Used as they are: `begin`, any shapes, `end`,
 * every frame; one buffer, one draw, nothing allocated. Later shapes cover earlier ones.
 */
export class InkLayer {
    readonly object: Mesh
    /** The screen in CSS pixels, for a layer that lies on it. */
    readonly screen: { value: { set: (x: number, y: number) => unknown } }
    readonly #geometry = new InstancedBufferGeometry()
    readonly #material: MeshBasicNodeMaterial
    /** Center x, y and half length, half width. */
    readonly #place: InstancedBufferAttribute
    /** Direction x, y, corner radius, unused. */
    readonly #turn: InstancedBufferAttribute
    readonly #color: InstancedBufferAttribute
    readonly #capacity: number
    #count = 0
    /** The last color asked for, worked out once: most shapes repeat it. */
    readonly #rgb = new Color()
    #hex = -1

    constructor(name: string, capacity: number, space: 'ground' | 'screen', heightM = 0.2) {
        this.#capacity = capacity
        const quad = new PlaneGeometry(2, 2)
        this.#geometry.setIndex(quad.getIndex())
        this.#geometry.setAttribute('position', quad.getAttribute('position'))
        const lane = (attributeName: string): InstancedBufferAttribute => {
            const lanes = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
            lanes.setUsage(DynamicDrawUsage)
            this.#geometry.setAttribute(attributeName, lanes)
            return lanes
        }
        this.#place = lane('inkPlace')
        this.#turn = lane('inkTurn')
        this.#color = lane('inkColor')
        const made = createInkMaterial(space, heightM)
        this.#material = made.material
        this.screen = made.screen
        this.object = new Mesh(this.#geometry, this.#material)
        this.object.name = name
        this.object.frustumCulled = false
        this.object.matrixAutoUpdate = false
        this.object.renderOrder = space === 'screen' ? 20 : 5
        this.#geometry.instanceCount = 0
        this.object.visible = false
    }

    begin(): void {
        this.#count = 0
    }

    #add(
        x: number,
        y: number,
        halfLong: number,
        halfWide: number,
        dx: number,
        dy: number,
        radius: number,
        hex: number,
        alpha: number,
    ): void {
        if (this.#count === this.#capacity) {
            return
        }
        if (hex !== this.#hex) {
            this.#hex = hex
            this.#rgb.set(hex)
        }
        const i = this.#count
        this.#place.setXYZW(i, x, y, halfLong, halfWide)
        this.#turn.setXYZW(i, dx, dy, radius, 0)
        this.#color.setXYZW(i, this.#rgb.r, this.#rgb.g, this.#rgb.b, alpha)
        this.#count += 1
    }

    line(ax: number, ay: number, bx: number, by: number, width: number, hex: number, alpha = 1): void {
        const length = Math.hypot(bx - ax, by - ay)
        const dx = length > 0 ? (bx - ax) / length : 1
        const dy = length > 0 ? (by - ay) / length : 0
        const r = width / 2
        this.#add((ax + bx) / 2, (ay + by) / 2, length / 2 + r, r, dx, dy, r, hex, alpha)
    }

    dot(x: number, y: number, radius: number, hex: number, alpha = 1): void {
        this.#add(x, y, radius, radius, 1, 0, radius, hex, alpha)
    }

    box(x: number, y: number, width: number, height: number, radius: number, hex: number, alpha = 1): void {
        this.#add(x + width / 2, y + height / 2, width / 2, height / 2, 1, 0, radius, hex, alpha)
    }

    end(): void {
        this.#place.needsUpdate = true
        this.#turn.needsUpdate = true
        this.#color.needsUpdate = true
        this.#geometry.instanceCount = this.#count
        this.object.visible = this.#count > 0
    }

    dispose(): void {
        this.#geometry.dispose()
        this.#material.dispose()
    }
}
