import type { Group } from 'three'

import { LodSelector, createLodChains, packLodSlots, parseMeshTable } from '@cutaway/core'
import type { LodChains, LodObjects, LodSettings, MeshTable } from '@cutaway/core'

import { InstanceSet } from './instances.ts'
import type { InstanceRun } from './instances.ts'
import { modelFromTable } from './kit-assets.ts'
import type { ArtKit, KitModel } from './kit-assets.ts'
import { createLodMaterial } from './lod.tsl.ts'
import type { StageUniforms } from './stage.tsl.ts'

/** One level of a model's chain: its geometry and how far that strays from the original. */
export interface KitLodLevel {
    readonly model: KitModel
    readonly errorM: number
}

/** The kit's LOD chains, loaded: for every model, its levels from the original down to its box. */
export interface KitLods {
    /** The LOD mesh table as downloaded. Decode workers are handed a copy of it. */
    readonly bin: ArrayBuffer
    readonly table: MeshTable
    /** A model's levels, level 0 (the kit's own model) first. */
    chain: (name: string) => readonly KitLodLevel[]
    dispose: () => void
}

/**
 * Load the LOD chains the bake wrote beside the kit (tools/bake/src/lod.ts). Whoever loads them disposes them:
 * unlike the kit itself, they are not shared between exhibits. `baseUrl` ends with a slash.
 */
export async function loadKitLods(baseUrl: string, kit: ArtKit, signal: AbortSignal): Promise<KitLods> {
    const manifest = kit.lods
    if (manifest === null) {
        throw new Error('The kit has no LOD chains. Run `npm run bake`.')
    }
    const response = await fetch(`${baseUrl}${manifest.file}`, { signal })
    if (!response.ok) {
        throw new Error('LOD chains not found. Run `npm run bake`.')
    }
    const bin = await response.arrayBuffer()
    const table = parseMeshTable(bin)
    const chains = new Map<string, KitLodLevel[]>()
    for (const [m, name] of kit.names.entries()) {
        const chain: KitLodLevel[] = [{ model: kit.model(name), errorM: 0 }]
        const entry = manifest.models[m]
        for (const [k, level] of (entry?.levels ?? []).entries()) {
            const model = modelFromTable(table, (entry?.first ?? 0) + k, `${name}-lod${k + 1}`)
            chain.push({ model, errorM: level.errorM })
        }
        chains.set(name, chain)
    }
    return {
        bin,
        table,
        chain(name) {
            const chain = chains.get(name)
            if (chain === undefined) {
                throw new Error(`The kit has no model "${name}"`)
            }
            return chain
        },
        dispose() {
            for (const chain of chains.values()) {
                // Level 0 is the kit's own geometry and stays.
                for (const level of chain.slice(1)) {
                    level.model.geometry.dispose()
                }
            }
        },
    }
}

export interface LodInstancesOptions {
    readonly kit: ArtKit
    readonly lods: KitLods
    readonly stage: StageUniforms
    /** The kit model each kind of object is. */
    readonly kinds: readonly string[]
    /** Per instance, `INSTANCE_STRIDE` floats, as for `InstanceSet`. */
    readonly data: Float32Array
    /** The same objects as the selector wants them: centers, scales and kinds. */
    readonly objects: LodObjects
    /**
     * Give every chain a last level that is nothing at all, with the model's size as its error: an object
     * smaller than the allowed error is not drawn.
     */
    readonly dropWhenTiny: boolean
}

/**
 * Many kit objects, each drawn at the level of detail its distance allows.
 *
 * The decisions are `LodSelector`'s, in core. This class turns them into draws: one instanced draw per level
 * of each kind, fed from one slot list, exactly as `InstanceSet` draws one per kind. Choosing a level is
 * writing an object's number into a different stretch of the list. three's `LOD` object is not used.
 */
export class LodInstances {
    readonly object: Group
    readonly chains: LodChains
    readonly selector: LodSelector
    /** Triangles submitted after the last `update`, counting both levels of an object that is fading. */
    triangles = 0
    /** Triangles there would be with every object at level 0. */
    readonly fullTriangles: number
    /** Objects not drawn at all after the last `update`, because they are too small to matter. */
    dropped = 0
    /** Objects per level after the last `update`. Entry k counts level k; anything dropped is not counted. */
    readonly levelCounts = new Uint32Array(8)

    readonly #set: InstanceSet
    readonly #objects: LodObjects
    readonly #runFirst: Uint32Array
    readonly #runCount: Uint32Array
    /** Per run of the chains: the `InstanceSet` run that draws it, or -1 for a level that is nothing. */
    readonly #setRun: Int32Array
    #primed = false

    constructor(options: LodInstancesOptions) {
        const { kit, lods, stage, kinds, objects } = options
        const levels = kinds.map((name) => lods.chain(name))
        const sizes = levels.map((chain) => {
            const { min, max } = chain[0]?.model ?? { min: [0, 0, 0], max: [0, 0, 0] }
            return Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2])
        })
        this.chains = createLodChains(
            levels.map((chain) => chain.map((level) => ({ errorM: level.errorM, triangles: level.model.triangles }))),
            options.dropWhenTiny ? sizes : undefined,
        )
        this.selector = new LodSelector(objects.count)
        this.#objects = objects

        const runCount = this.chains.errorsM.length
        this.#runFirst = new Uint32Array(runCount)
        this.#runCount = new Uint32Array(runCount)
        this.#setRun = new Int32Array(runCount).fill(-1)
        const runs: InstanceRun[] = []
        levels.forEach((chain, kind) => {
            chain.forEach((level, k) => {
                this.#setRun[(this.chains.start[kind] ?? 0) + k] = runs.length
                runs.push({ model: level.model, start: 0, count: 0, userData: { level: k } })
            })
        })
        let full = 0
        for (let i = 0; i < objects.count; i++) {
            full += levels[objects.kind[i] ?? 0]?.[0]?.model.triangles ?? 0
        }
        this.fullTriangles = full

        this.#set = new InstanceSet({
            kit,
            stage,
            runs,
            data: options.data,
            // Room for every object twice: once per level while it fades between two.
            slotCapacity: objects.count * 2,
            createMaterial: createLodMaterial,
        })
        this.object = this.#set.object
        this.object.name = 'lod-instances'
    }

    /**
     * Once per frame: choose every object's level as seen from `(camX, camY, camZ)`, and rewrite the slot list
     * if anything changed. `pxPerRadian` is `pixelsPerRadian` for the view the levels are chosen for.
     */
    update(camX: number, camY: number, camZ: number, pxPerRadian: number, settings: LodSettings, dtS: number): void {
        const { selector, chains } = this
        const objects = this.#objects
        const changed = selector.update(objects, chains, camX, camY, camZ, pxPerRadian, settings, dtS)
        if (!this.#primed) {
            // The first frame has nothing to fade from: every object simply starts at its level.
            selector.settle()
            this.#primed = true
        } else if (!changed) {
            return
        }
        packLodSlots(selector, objects, chains, this.#set.slots, this.#runFirst, this.#runCount)
        let triangles = 0
        for (let run = 0; run < this.#setRun.length; run++) {
            const setRun = this.#setRun[run] ?? -1
            if (setRun >= 0) {
                const count = this.#runCount[run] ?? 0
                this.#set.setDrawn(setRun, this.#runFirst[run] ?? 0, count)
                triangles += count * (chains.triangles[run] ?? 0)
            }
        }
        this.#set.commit()
        this.triangles = triangles

        this.levelCounts.fill(0)
        let dropped = 0
        for (let i = 0; i < objects.count; i++) {
            const level = selector.level[i] ?? 0
            if ((chains.triangles[(chains.start[objects.kind[i] ?? 0] ?? 0) + level] ?? 0) === 0) {
                dropped += 1
            } else {
                this.levelCounts[level] = (this.levelCounts[level] ?? 0) + 1
            }
        }
        this.dropped = dropped
    }

    /**
     * Treat the next `update` as the first: whatever fades are running end, and the switch counts start
     * again. For when the view has jumped and there is no old picture to fade from.
     */
    restart(): void {
        this.#primed = false
    }

    dispose(): void {
        this.#set.dispose()
    }
}
