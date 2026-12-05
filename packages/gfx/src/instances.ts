import {
    BufferGeometry,
    DataTexture,
    Float32BufferAttribute,
    FloatType,
    Group,
    LineSegments,
    Mesh,
    NearestFilter,
    RedIntegerFormat,
    RGBAFormat,
    UnsignedIntType,
} from 'three'
import type { Material } from 'three'
import { uniform } from 'three/tsl'

import { createGhostMaterial, createInstanceMaterial, createWireOverlayMaterial } from './instances.tsl.ts'
import type { InstanceTextures } from './instances.tsl.ts'
import type { ArtKit, KitModel } from './kit-assets.ts'
import type { StageUniforms } from './stage.tsl.ts'

/** Floats per instance in the data array handed to `InstanceSet`. */
export const INSTANCE_STRIDE = 8

export interface InstanceRun {
    readonly model: KitModel
    /** First instance id of this model's contiguous run. */
    readonly start: number
    readonly count: number
    /** Copied into the run's meshes' `userData`, where a material's per-object uniform can read it. */
    readonly userData?: Readonly<Record<string, number>>
}

export interface InstanceSetOptions {
    readonly kit: ArtKit
    readonly stage: StageUniforms
    /** Instances must be sorted so each model is one contiguous run. */
    readonly runs: readonly InstanceRun[]
    /**
     * Per instance, `INSTANCE_STRIDE` floats: x, y, z, scale, yaw, sway, run index, unused.
     * Its length sets how many instances there can be. A static world never touches it again;
     * a generated one rewrites `InstanceSet.data` and calls `commitData`.
     */
    readonly data: Float32Array
    /** Build the Lens wire overlay. Costs a second draw per model while the Lens is on. */
    readonly wireOverlay?: boolean
    /** Build the reject ghosts (wire boxes, observer view only). */
    readonly ghosts?: boolean
    /** Allow `setSeparate(true)`: one draw call per instance. Only for small sets. */
    readonly allowSeparate?: boolean
    /**
     * The length of the slot list, when it is not one entry per instance. Shorter, when far
     * fewer are ever drawn at once than exist: the list is what gets uploaded every frame, and
     * with half a million objects and a few thousand in view it stays short (E2.3). Longer, when
     * an instance can be listed twice (E2.6 lists an object in two levels while it fades).
     * Whoever fills the list must then call `setDrawn` for every run before the first frame.
     */
    readonly slotCapacity?: number
    /**
     * The material every run is drawn with, when it is not the usual one. It is built on the set's own textures
     * and disposed with the set.
     */
    readonly createMaterial?: (stage: StageUniforms, textures: InstanceTextures) => Material
    /**
     * Allow `setPerDraw`: the same instances drawn in pieces, one draw call each, up to this
     * many pieces per run. Purely for comparison (E2.1): the picture does not change.
     */
    readonly maxPieces?: number
}

function textureWidth(texels: number): number {
    return Math.min(1024, Math.max(2, 2 ** Math.ceil(Math.log2(Math.sqrt(texels)))))
}

/** The twelve edges of a box spanning -1..1, as line-segment vertices. */
function unitBoxEdges(): Float32Array {
    const out: number[] = []
    for (let axis = 0; axis < 3; axis++) {
        for (const a of [-1, 1]) {
            for (const b of [-1, 1]) {
                const from = [0, 0, 0]
                const to = [0, 0, 0]
                from[axis] = -1
                to[axis] = 1
                from[(axis + 1) % 3] = to[(axis + 1) % 3] = a
                from[(axis + 2) % 3] = to[(axis + 2) % 3] = b
                out.push(...from, ...to)
            }
        }
    }
    return new Float32Array(out)
}

/**
 * Many objects, few draws, and visibility driven by an index list.
 *
 * `slots` is that list. A draw for model m shows the instances named in
 * `slots[first .. first + count)`. Whoever does the culling fills `slots` and calls
 * `setDrawn` and `commit`; this class owns no opinion about what is visible.
 * three's own culling is off for everything here.
 */
export class InstanceSet {
    readonly object = new Group()
    readonly count: number
    readonly runs: readonly InstanceRun[]
    /** One entry per draw slot: instance id, optionally OR-ed with flags shifted left 24. */
    readonly slots: Uint32Array
    /**
     * The instance data as the GPU holds it, `INSTANCE_STRIDE` floats per instance. Worlds
     * whose objects come and go write here and call `commitData`.
     */
    readonly data: Float32Array

    readonly #textures: InstanceTextures
    readonly #meshes: Mesh[] = []
    readonly #wires: Mesh[] = []
    readonly #separate: Mesh[] = []
    readonly #ghosts: LineSegments | null = null
    readonly #ownedGeometry: BufferGeometry[] = []
    readonly #materials: Material[] = []
    #separateOn = false
    #wireOn = false
    /** Extra meshes per run, for drawing a run in pieces. Made the first time they are needed. */
    readonly #pieces: Mesh[][] = []
    readonly #drawnFirst: number[] = []
    readonly #drawnCount: number[] = []
    readonly #material: Material
    readonly #maxPieces: number
    #perDraw = Infinity

    constructor(options: InstanceSetOptions) {
        const { kit, stage, runs, data } = options
        this.object.name = 'instances'
        this.runs = runs
        this.count = data.length / INSTANCE_STRIDE

        const dataWidth = textureWidth(this.count * 2)
        const dataHeight = Math.ceil((this.count * 2) / dataWidth)
        const texels = new Float32Array(dataWidth * dataHeight * 4)
        texels.set(data)
        this.data = texels
        const dataTexture = new DataTexture(texels, dataWidth, dataHeight, RGBAFormat, FloatType)

        const slotCount = options.slotCapacity ?? this.count
        const slotsWidth = textureWidth(slotCount)
        const slotsHeight = Math.ceil(slotCount / slotsWidth)
        this.slots = new Uint32Array(slotsWidth * slotsHeight)
        for (let i = 0; i < slotCount; i++) {
            this.slots[i] = i
        }
        const slotsTexture = new DataTexture(this.slots, slotsWidth, slotsHeight, RedIntegerFormat, UnsignedIntType)

        const boundsTexels = new Float32Array(Math.max(1, runs.length) * 2 * 4)
        runs.forEach((run, k) => {
            const { min, max } = run.model
            for (let axis = 0; axis < 3; axis++) {
                const lo = min[axis] ?? 0
                const hi = max[axis] ?? 0
                boundsTexels[k * 8 + axis] = (lo + hi) / 2
                boundsTexels[k * 8 + 4 + axis] = (hi - lo) / 2
            }
        })
        const boundsTexture = new DataTexture(boundsTexels, runs.length * 2, 1, RGBAFormat, FloatType)

        for (const tex of [dataTexture, slotsTexture, boundsTexture]) {
            tex.minFilter = NearestFilter
            tex.magFilter = NearestFilter
            tex.generateMipmaps = false
            tex.needsUpdate = true
        }
        this.#textures = {
            data: dataTexture,
            dataWidth,
            slots: slotsTexture,
            slotsWidth,
            bounds: boundsTexture,
            palette: kit.texture,
        }

        const material = (options.createMaterial ?? createInstanceMaterial)(stage, this.#textures)
        this.#materials.push(material)
        this.#material = material
        this.#maxPieces = Math.max(1, options.maxPieces ?? 1)
        const wireMaterial = options.wireOverlay === true ? createWireOverlayMaterial(stage, this.#textures) : null
        if (wireMaterial !== null) {
            this.#materials.push(wireMaterial)
        }

        for (const run of runs) {
            const mesh = new Mesh(run.model.geometry, material)
            mesh.name = `instances-${run.model.name}`
            // Rule 4: three is the canvas, not the lesson. Its culling stays off.
            mesh.frustumCulled = false
            // With a short slot list nothing is drawn until the caller has said what.
            mesh.count = options.slotCapacity === undefined ? run.count : 0
            mesh.visible = mesh.count > 0
            Object.assign(mesh.userData, run.userData)
            mesh.userData['firstSlot'] = run.start
            this.#meshes.push(mesh)
            this.#pieces.push([])
            this.#drawnFirst.push(run.start)
            this.#drawnCount.push(mesh.count)
            this.object.add(mesh)
            if (wireMaterial !== null) {
                const wire = new Mesh(run.model.geometry, wireMaterial)
                wire.name = `instances-${run.model.name}-wire`
                wire.frustumCulled = false
                wire.count = run.count
                wire.userData['firstSlot'] = run.start
                wire.renderOrder = 5
                wire.visible = false
                this.#wires.push(wire)
                this.object.add(wire)
            }
            if (options.allowSeparate === true) {
                for (let i = 0; i < run.count; i++) {
                    const single = new Mesh(run.model.geometry, material)
                    single.name = `instances-${run.model.name}-single-${i}`
                    single.frustumCulled = false
                    single.count = 1
                    single.userData['firstSlot'] = run.start + i
                    single.visible = false
                    this.#separate.push(single)
                    this.object.add(single)
                }
            }
        }

        if (options.ghosts === true) {
            const geometry = new BufferGeometry()
            geometry.setAttribute('position', new Float32BufferAttribute(unitBoxEdges(), 3))
            this.#ownedGeometry.push(geometry)
            const lastSlot = uniform(Math.max(0, this.count - 1), 'uint')
            const ghostMaterial = createGhostMaterial(stage, this.#textures, lastSlot)
            this.#materials.push(ghostMaterial)
            const ghosts = new LineSegments(geometry, ghostMaterial)
            ghosts.name = 'instances-reject-ghosts'
            ghosts.frustumCulled = false
            ghosts.count = 0
            ghosts.visible = false
            // Layer 1: only the observer camera sees ghosts.
            ghosts.layers.set(1)
            this.#ghosts = ghosts
            this.object.add(ghosts)
        }
    }

    /** Model `run` draws `count` instances, taken from `slots` starting at `firstSlot`. */
    setDrawn(run: number, firstSlot: number, count: number): void {
        if (this.#meshes[run] === undefined) {
            return
        }
        this.#drawnFirst[run] = firstSlot
        this.#drawnCount[run] = count
        this.#layOut(run)
        const wire = this.#wires[run]
        if (wire !== undefined) {
            wire.count = count
            wire.visible = count > 0 && this.#wireOn
            wire.userData['firstSlot'] = firstSlot
        }
    }

    /**
     * Draw every run in pieces of at most `perDraw` instances, each piece its own draw call.
     * `Infinity` is one call per run, which is what instancing is for. Needs `maxPieces`; when
     * a run would need more pieces than that, its pieces are made larger instead.
     * Returns how many draw calls the runs now take between them.
     */
    setPerDraw(perDraw: number): number {
        this.#perDraw = Math.max(1, perDraw)
        let draws = 0
        for (let run = 0; run < this.#meshes.length; run++) {
            draws += this.#layOut(run)
        }
        return draws
    }

    /** Share a run's drawn instances out between its meshes. Returns how many of them draw. */
    #layOut(run: number): number {
        const mesh = this.#meshes[run]
        const pieces = this.#pieces[run]
        if (mesh === undefined || pieces === undefined) {
            return 0
        }
        const first = this.#drawnFirst[run] ?? 0
        const count = this.#drawnCount[run] ?? 0
        const wanted = Math.min(this.#maxPieces, Math.max(1, Math.ceil(count / this.#perDraw)))
        const each = Math.ceil(count / wanted)
        mesh.count = Math.min(each, count)
        mesh.visible = count > 0 && !this.#separateOn
        mesh.userData['firstSlot'] = first
        // The first piece is the run's own mesh; the rest are made as they are first needed.
        while (pieces.length < wanted - 1) {
            const piece = new Mesh(mesh.geometry, this.#material)
            piece.name = `${mesh.name}-piece-${pieces.length + 1}`
            piece.frustumCulled = false
            pieces.push(piece)
            this.object.add(piece)
        }
        for (let p = 0; p < pieces.length; p++) {
            const piece = pieces[p]
            if (piece === undefined) {
                continue
            }
            const from = (p + 1) * each
            piece.count = Math.max(0, Math.min(each, count - from))
            piece.visible = p + 1 < wanted && piece.count > 0 && !this.#separateOn
            piece.userData['firstSlot'] = first + from
        }
        return count > 0 ? wanted : 0
    }

    /** The last `count` slots of the list are rejects; draw them as ghosts. */
    setGhosts(count: number): void {
        if (this.#ghosts === null) {
            return
        }
        this.#ghosts.count = count
        this.#ghosts.visible = count > 0
    }

    /** Upload the slot list. Call once per frame after writing `slots`. */
    commit(): void {
        this.#textures.slots.needsUpdate = true
    }

    /** Upload the instance data again. Call after writing `data`; it is the whole texture, so not every frame. */
    commitData(): void {
        this.#textures.data.needsUpdate = true
    }

    /** Show or hide the Lens wire overlay. */
    setWireOverlay(on: boolean): void {
        this.#wireOn = on
        this.#wires.forEach((wire) => {
            wire.visible = on && wire.count > 0
        })
    }

    /** The break-it switch for batching: draw every instance with its own draw call. */
    setSeparate(on: boolean): void {
        if (this.#separate.length === 0) {
            return
        }
        this.#separateOn = on
        for (const mesh of this.#meshes) {
            mesh.visible = !on && mesh.count > 0
        }
        for (const mesh of this.#separate) {
            mesh.visible = on
        }
    }

    dispose(): void {
        this.#textures.data.dispose()
        this.#textures.slots.dispose()
        this.#textures.bounds.dispose()
        for (const geometry of this.#ownedGeometry) {
            geometry.dispose()
        }
        for (const material of this.#materials) {
            material.dispose()
        }
    }
}
