import { BoxGeometry, InstancedBufferAttribute, InstancedMesh } from 'three'
import type { MeshBasicNodeMaterial } from 'three/webgpu'

import { BOX_STRIDE } from './game.ts'
import type { Game } from './game.ts'

/**
 * Boxes drawn as one instanced mesh: each box placed, sized and painted by its own numbers (diorama.tsl.ts). A
 * plinth's world is one of these, in its game's own units; the conveyors' crates are another, in the hall's meters.
 */
export class BoxField {
    readonly mesh: InstancedMesh
    readonly #center: InstancedBufferAttribute
    readonly #half: InstancedBufferAttribute
    readonly #color: InstancedBufferAttribute
    readonly #state: InstancedBufferAttribute

    constructor(name: string, capacity: number, material: MeshBasicNodeMaterial) {
        const geometry = new BoxGeometry(1, 1, 1)
        this.#center = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
        this.#half = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
        this.#color = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
        this.#state = new InstancedBufferAttribute(new Float32Array(capacity), 1)
        geometry.setAttribute('boxCenter', this.#center)
        geometry.setAttribute('boxHalf', this.#half)
        geometry.setAttribute('boxColor', this.#color)
        geometry.setAttribute('boxState', this.#state)
        this.mesh = new InstancedMesh(geometry, material, capacity)
        this.mesh.name = name
        this.mesh.frustumCulled = false
        this.mesh.count = 0
    }

    /** Write box `index`. Call `commit` once all of a frame's boxes are written. */
    set(
        index: number,
        x: number,
        y: number,
        z: number,
        halfX: number,
        halfY: number,
        halfZ: number,
        r: number,
        g: number,
        b: number,
        state: number,
    ): void {
        const center = this.#center.array
        const half = this.#half.array
        const color = this.#color.array
        center[index * 3] = x
        center[index * 3 + 1] = y
        center[index * 3 + 2] = z
        half[index * 3] = halfX
        half[index * 3 + 1] = halfY
        half[index * 3 + 2] = halfZ
        color[index * 3] = r
        color[index * 3 + 1] = g
        color[index * 3 + 2] = b
        this.#state.array[index] = state
    }

    /** Copy a game's world in, each box shown as its thing's `shownByThing` says. */
    copyGame(game: Game, shownByThing: Float32Array): void {
        const { data, owner, count } = game.boxes
        for (let box = 0; box < count; box++) {
            const at = box * BOX_STRIDE
            this.set(
                box,
                data[at] ?? 0,
                data[at + 1] ?? 0,
                data[at + 2] ?? 0,
                data[at + 3] ?? 0,
                data[at + 4] ?? 0,
                data[at + 5] ?? 0,
                data[at + 6] ?? 0,
                data[at + 7] ?? 0,
                data[at + 8] ?? 0,
                shownByThing[owner[box] ?? 0] ?? 0,
            )
        }
        this.commit(count)
    }

    commit(count: number): void {
        this.mesh.count = count
        this.#center.needsUpdate = true
        this.#half.needsUpdate = true
        this.#color.needsUpdate = true
        this.#state.needsUpdate = true
    }

    dispose(): void {
        this.mesh.removeFromParent()
        this.mesh.geometry.dispose()
        this.mesh.dispose()
    }
}
