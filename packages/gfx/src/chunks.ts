import { BufferAttribute, Group, Mesh, PlaneGeometry } from 'three'
import type { BufferGeometry, Material, Texture } from 'three'
import type { WebGPURenderer } from 'three/webgpu'

import type { ChunkSink, DecodedChunk } from '@cutaway/stream'

import { createChunkMaterial, createWorldGroundMaterial } from './chunks.tsl.ts'
import type { StageUniforms } from './stage.tsl.ts'
import { GeometryUploader, createChunkGeometry } from './uploader.ts'

export interface ChunkMeshesOptions {
    readonly renderer: WebGPURenderer
    readonly stage: StageUniforms
    readonly palette: Texture
    readonly chunkSizeM: number
    /**
     * The material for a chunk of a given district. Leave it out for one shared material.
     * Whoever supplies materials also disposes them.
     */
    readonly materialFor?: (district: number) => Material
    /**
     * Chunks that are the same file may share their geometry: give the same key for each. A world that wraps
     * shows one tile again and again towards the horizon (E14), and the GPU need hold it only once. Leave it
     * out and every chunk has geometry of its own.
     */
    readonly shareKey?: (cx: number, cz: number) => number
}

/** Geometry held for several chunks at once, and how many are using it. */
interface Shared {
    readonly geometry: BufferGeometry
    readonly bytes: number
    users: number
}

interface Entry {
    readonly meshes: Mesh[]
    district: number
    shown: boolean
    visible: boolean
}

/**
 * The last step of streaming, and the only one that touches the GPU: decoded chunks in,
 * meshes out. It implements the streamer's `ChunkSink`, one upload per slice.
 *
 * three's own culling is off for every mesh here. Whether a chunk is drawn is decided by
 * the exhibit, through `setVisible`.
 */
export class ChunkMeshes implements ChunkSink<DecodedChunk> {
    readonly object = new Group()
    /** Bytes handed to the GPU since the start. Only ever grows. */
    uploadedBytes = 0
    /** Bytes of vertex and index data on the GPU now. Shared geometry counts once. */
    heldBytes = 0
    /** World position of the centre of the chunk a slice was last uploaded for. */
    lastUploadX = 0
    lastUploadZ = 0

    readonly #options: ChunkMeshesOptions
    readonly #uploader: GeometryUploader
    readonly #entries = new Map<number, Entry>()
    readonly #spare: Mesh[] = []
    readonly #ownMaterial: Material | null
    readonly #used = new WeakSet<Material>()
    readonly #shared = new Map<string, Shared>()
    #firstUses = 0

    constructor(options: ChunkMeshesOptions) {
        this.#options = options
        this.object.name = 'chunks'
        this.#uploader = new GeometryUploader(options.renderer)
        this.#ownMaterial =
            options.materialFor === undefined ? createChunkMaterial(options.stage, options.palette) : null
    }

    /** The shared material, when no `materialFor` was given. Warm this one. */
    get material(): Material | null {
        return this.#ownMaterial
    }

    get uploader(): GeometryUploader {
        return this.#uploader
    }

    sliceCount(decoded: DecodedChunk): number {
        return decoded.parts.length
    }

    uploadSlice(slot: number, cx: number, cz: number, decoded: DecodedChunk, slice: number): void {
        const part = decoded.parts[slice]
        if (part === undefined) {
            return
        }
        let entry = this.#entries.get(slot)
        if (entry === undefined) {
            entry = {
                meshes: [],
                district: decoded.district,
                shown: false,
                visible: true,
            }
            this.#entries.set(slot, entry)
        }
        const material = this.#options.materialFor?.(decoded.district) ?? this.#ownMaterial
        if (material === null) {
            return
        }
        const bytes = part.vertices.byteLength + part.indices.byteLength
        const shareKey = this.#options.shareKey?.(cx, cz)
        const shareId = shareKey === undefined ? '' : `${shareKey}/${slice}`
        const shared = this.#shared.get(shareId)
        let geometry = shared?.geometry
        if (geometry === undefined) {
            geometry = createChunkGeometry(part.vertices, null)
            geometry.setIndex(new BufferAttribute(part.indices, 1))
            this.#uploader.upload(geometry)
            this.uploadedBytes += bytes
            this.heldBytes += bytes
            if (shareId !== '') {
                this.#shared.set(shareId, { geometry, bytes, users: 1 })
            }
        } else if (shared !== undefined) {
            // The same tile is already on the GPU for another copy of the world: use that.
            shared.users += 1
        }
        const mesh = this.#spare.pop() ?? new Mesh(geometry, material)
        mesh.geometry = geometry
        mesh.material = material
        // A pooled mesh is renamed for the chunk it now holds.
        mesh.name = `chunk-${cx}-${cz}-part-${slice}`
        // Rule 4: three is the canvas, not the lesson. Its culling stays off.
        mesh.frustumCulled = false
        mesh.position.set(cx * this.#options.chunkSizeM, 0, cz * this.#options.chunkSizeM)
        mesh.updateMatrixWorld()
        // A hue per chunk from its coordinates: neighbours differ, and a chunk keeps its colour.
        mesh.userData['hue'] = (((cx * 7 + cz * 13) % 17) + 17) / 17
        mesh.userData['share'] = shareId
        mesh.userData['bytes'] = bytes
        this.lastUploadX = (cx + 0.5) * this.#options.chunkSizeM
        this.lastUploadZ = (cz + 0.5) * this.#options.chunkSizeM
        entry.meshes.push(mesh)
    }

    show(slot: number): void {
        const entry = this.#entries.get(slot)
        if (entry === undefined || entry.shown) {
            return
        }
        entry.shown = true
        for (const mesh of entry.meshes) {
            mesh.visible = entry.visible
            this.object.add(mesh)
            this.#noteFirstUse(mesh.material)
        }
    }

    /**
     * Ask `materialFor` again for every chunk already here. Call it after replacing the
     * materials, before disposing the old ones.
     */
    rematerial(): void {
        const materialFor = this.#options.materialFor
        if (materialFor === undefined) {
            return
        }
        for (const entry of this.#entries.values()) {
            for (const mesh of entry.meshes) {
                mesh.material = materialFor(entry.district)
                if (entry.shown) {
                    this.#noteFirstUse(mesh.material)
                }
            }
        }
    }

    /**
     * How many materials were put on screen for the first time since the last call. Each one
     * is a pipeline the renderer has to have compiled by the next draw.
     */
    takeFirstUses(): number {
        const count = this.#firstUses
        this.#firstUses = 0
        return count
    }

    #noteFirstUse(material: Material | Material[]): void {
        if (Array.isArray(material) || this.#used.has(material)) {
            return
        }
        this.#used.add(material)
        this.#firstUses += 1
    }

    evict(slot: number): void {
        const entry = this.#entries.get(slot)
        if (entry === undefined) {
            return
        }
        this.#entries.delete(slot)
        for (const mesh of entry.meshes) {
            this.object.remove(mesh)
            this.#release(mesh)
            mesh.geometry = this.#uploader.placeholder
            // Meshes are reused: three keeps per-mesh draw state that a fresh mesh would leak.
            this.#spare.push(mesh)
        }
    }

    /** Give up a mesh's geometry: disposed at once if it is the mesh's own, or when its last sharer lets go. */
    #release(mesh: Mesh): void {
        const shareId: unknown = mesh.userData['share']
        const bytes: unknown = mesh.userData['bytes']
        const shared = typeof shareId === 'string' ? this.#shared.get(shareId) : undefined
        if (shared !== undefined && typeof shareId === 'string') {
            shared.users -= 1
            if (shared.users > 0) {
                return
            }
            this.#shared.delete(shareId)
        }
        this.heldBytes -= typeof bytes === 'number' ? bytes : 0
        mesh.geometry.dispose()
    }

    /** Draw this chunk or not. The exhibit's own culling calls this; three's is off. */
    setVisible(slot: number, visible: boolean): void {
        const entry = this.#entries.get(slot)
        if (entry === undefined || entry.visible === visible) {
            return
        }
        entry.visible = visible
        if (!entry.shown) {
            return
        }
        for (const mesh of entry.meshes) {
            mesh.visible = visible
        }
    }

    /** Compile the pipelines for `materials` ahead of first use. */
    async warm(
        materials: readonly Material[],
        scene: Parameters<GeometryUploader['warm']>[1],
        camera: Parameters<GeometryUploader['warm']>[2],
    ): Promise<void> {
        // One at a time: each compile yields to the frame loop while it waits.
        for (const material of materials) {
            // oxlint-disable-next-line no-await-in-loop -- sequential on purpose, see above
            await this.#uploader.warm(material, scene, camera)
            this.#used.add(material)
        }
    }

    dispose(): void {
        // Deleting from a Map while iterating it is well defined: removed keys are skipped.
        for (const slot of this.#entries.keys()) {
            this.evict(slot)
        }
        this.#spare.length = 0
        this.#ownMaterial?.dispose()
        this.#uploader.dispose()
    }
}

/**
 * A ground quad that follows the camera. Dispose its geometry and material when done. With `patternFadeM`, the
 * street pattern fades to a flat colour between those two distances from the camera: for a ground seen to the
 * horizon (E14).
 */
export function createWorldGround(
    stage: StageUniforms,
    chunkSizeM: number,
    sizeM: number,
    patternFadeM?: readonly [number, number],
): Mesh {
    const geometry = new PlaneGeometry(sizeM, sizeM)
    geometry.rotateX(-Math.PI / 2)
    const mesh = new Mesh(geometry, createWorldGroundMaterial(stage, chunkSizeM, patternFadeM))
    mesh.name = 'world-ground'
    mesh.frustumCulled = false
    mesh.renderOrder = -1
    return mesh
}
