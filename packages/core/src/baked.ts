/**
 * The baked binary formats, shared by the bake tool that writes them, the worker that
 * decodes them and the renderer that draws them (decision D20).
 *
 * Two layouts, both little-endian, both read in place with typed-array views:
 *
 * A mesh table (`kit.bin`): the art kit's geometry.
 *
 *     u32 magic "CWK1"   u32 modelCount   u32 vertexCount   u32 indexCount
 *     per model, 40 bytes: u32 vertexStart, vertexCount, indexStart, indexCount,
 *                          f32 min xyz, f32 max xyz
 *     f32 vertices: 8 per vertex (position xyz, normal xyz, uv)
 *     u16 indices:  relative to the model's first vertex
 *
 * A chunk recipe (one small file per chunk): which models stand where.
 *
 *     u32 magic "CWC1"   u16 cx   u16 cz   u16 count   u8 district   u8 reserved
 *     per instance, 8 bytes: u16 x, u16 z (fractions of the chunk), u16 yaw (fraction of a
 *                            turn), u8 scale (1/64ths), u8 model (index into the mesh table)
 *
 * A recipe is not geometry. The decoder expands it against the mesh table into vertices in
 * exactly the mesh table's vertex layout, so one format describes both ends.
 */

export const FLOATS_PER_VERTEX = 8
/** "CWK1" */
const MESH_MAGIC = 0x314b5743
/** "CWC1" */
const CHUNK_MAGIC = 0x31435743
const MESH_HEADER_BYTES = 16
const MODEL_ENTRY_BYTES = 40
const CHUNK_HEADER_BYTES = 12
const INSTANCE_BYTES = 8
const SCALE_STEPS = 64

export interface MeshTable {
    readonly modelCount: number
    /** Per model: first vertex, vertex count, first index, index count. */
    readonly vertexStart: Uint32Array
    readonly vertexCount: Uint32Array
    readonly indexStart: Uint32Array
    readonly indexCount: Uint32Array
    /** Per model, xyz: the local bounding box. */
    readonly min: Float32Array
    readonly max: Float32Array
    /** Every model's vertices, `FLOATS_PER_VERTEX` floats each. */
    readonly vertices: Float32Array
    readonly indices: Uint16Array
}

/**
 * The kit's LOD chains, as `kit.json` lists them under `lods`. The geometry of every level below the original is
 * in a second mesh table (`file`), model after model and level after level; this says which entries are whose,
 * and what each level costs and how wrong it is. Level 0 of a model is the model itself, in `kit.bin`.
 */
export interface KitLodManifest {
    /** The mesh table with the levels, beside the manifest. */
    readonly file: string
    readonly bytes: number
    /** Per model, in the kit's own order. */
    readonly models: readonly KitLodModel[]
}

export interface KitLodModel {
    /** Entry of this model's level 1 in the LOD mesh table. Level k is entry `first + k - 1`. */
    readonly first: number
    /** Levels from 1 up: each simpler than the one before, and further from the original. */
    readonly levels: readonly KitLodLevel[]
}

export interface KitLodLevel {
    readonly triangles: number
    /** The furthest this level's surface is from the original's, in the model's own units. */
    readonly errorM: number
    readonly bytes: number
}

export function isKitLodManifest(value: unknown): value is KitLodManifest {
    if (typeof value !== 'object' || value === null) {
        return false
    }
    if (!('file' in value) || typeof value.file !== 'string' || !('models' in value) || !Array.isArray(value.models)) {
        return false
    }
    return value.models.every(
        (model: unknown) =>
            typeof model === 'object' &&
            model !== null &&
            'first' in model &&
            typeof model.first === 'number' &&
            'levels' in model &&
            Array.isArray(model.levels) &&
            model.levels.every(
                (level: unknown) =>
                    typeof level === 'object' &&
                    level !== null &&
                    'errorM' in level &&
                    typeof level.errorM === 'number' &&
                    'triangles' in level &&
                    typeof level.triangles === 'number',
            ),
    )
}

export interface MeshSource {
    readonly vertices: Float32Array
    readonly indices: Uint16Array | Uint32Array
    readonly min: readonly number[]
    readonly max: readonly number[]
}

export function writeMeshTable(models: readonly MeshSource[]): Uint8Array<ArrayBuffer> {
    let vertexTotal = 0
    let indexTotal = 0
    for (const model of models) {
        vertexTotal += model.vertices.length / FLOATS_PER_VERTEX
        indexTotal += model.indices.length
    }
    const verticesAt = MESH_HEADER_BYTES + models.length * MODEL_ENTRY_BYTES
    const indicesAt = verticesAt + vertexTotal * FLOATS_PER_VERTEX * 4
    const buffer = new ArrayBuffer(indicesAt + indexTotal * 2)
    const view = new DataView(buffer)
    view.setUint32(0, MESH_MAGIC, true)
    view.setUint32(4, models.length, true)
    view.setUint32(8, vertexTotal, true)
    view.setUint32(12, indexTotal, true)
    const vertices = new Float32Array(buffer, verticesAt, vertexTotal * FLOATS_PER_VERTEX)
    const indices = new Uint16Array(buffer, indicesAt, indexTotal)
    let vertexStart = 0
    let indexStart = 0
    models.forEach((model, m) => {
        const vertexCount = model.vertices.length / FLOATS_PER_VERTEX
        if (vertexCount > 65535) {
            throw new Error(`model ${m}: too many vertices for uint16 indices`)
        }
        const at = MESH_HEADER_BYTES + m * MODEL_ENTRY_BYTES
        view.setUint32(at, vertexStart, true)
        view.setUint32(at + 4, vertexCount, true)
        view.setUint32(at + 8, indexStart, true)
        view.setUint32(at + 12, model.indices.length, true)
        for (let axis = 0; axis < 3; axis++) {
            view.setFloat32(at + 16 + axis * 4, model.min[axis] ?? 0, true)
            view.setFloat32(at + 28 + axis * 4, model.max[axis] ?? 0, true)
        }
        vertices.set(model.vertices, vertexStart * FLOATS_PER_VERTEX)
        indices.set(model.indices, indexStart)
        vertexStart += vertexCount
        indexStart += model.indices.length
    })
    return new Uint8Array(buffer)
}

/** Read a mesh table in place: the arrays returned are views into `buffer`. */
export function parseMeshTable(buffer: ArrayBuffer): MeshTable {
    const view = new DataView(buffer)
    if (buffer.byteLength < MESH_HEADER_BYTES || view.getUint32(0, true) !== MESH_MAGIC) {
        throw new Error('Not a mesh table. Run `npm run bake`.')
    }
    const modelCount = view.getUint32(4, true)
    const vertexTotal = view.getUint32(8, true)
    const indexTotal = view.getUint32(12, true)
    const table = {
        modelCount,
        vertexStart: new Uint32Array(modelCount),
        vertexCount: new Uint32Array(modelCount),
        indexStart: new Uint32Array(modelCount),
        indexCount: new Uint32Array(modelCount),
        min: new Float32Array(modelCount * 3),
        max: new Float32Array(modelCount * 3),
        vertices: new Float32Array(0),
        indices: new Uint16Array(0),
    }
    for (let m = 0; m < modelCount; m++) {
        const at = MESH_HEADER_BYTES + m * MODEL_ENTRY_BYTES
        table.vertexStart[m] = view.getUint32(at, true)
        table.vertexCount[m] = view.getUint32(at + 4, true)
        table.indexStart[m] = view.getUint32(at + 8, true)
        table.indexCount[m] = view.getUint32(at + 12, true)
        for (let axis = 0; axis < 3; axis++) {
            table.min[m * 3 + axis] = view.getFloat32(at + 16 + axis * 4, true)
            table.max[m * 3 + axis] = view.getFloat32(at + 28 + axis * 4, true)
        }
    }
    const verticesAt = MESH_HEADER_BYTES + modelCount * MODEL_ENTRY_BYTES
    const indicesAt = verticesAt + vertexTotal * FLOATS_PER_VERTEX * 4
    table.vertices = new Float32Array(buffer, verticesAt, vertexTotal * FLOATS_PER_VERTEX)
    table.indices = new Uint16Array(buffer, indicesAt, indexTotal)
    return table
}

export interface ChunkRecipe {
    readonly cx: number
    readonly cz: number
    readonly district: number
    readonly count: number
    /** Position inside the chunk, in metres. */
    readonly x: Float32Array
    readonly z: Float32Array
    readonly yawRad: Float32Array
    readonly scale: Float32Array
    /** Index into the mesh table. */
    readonly model: Uint8Array
}

export interface ChunkRecipeSource {
    readonly cx: number
    readonly cz: number
    readonly district: number
    readonly count: number
    readonly x: ArrayLike<number>
    readonly z: ArrayLike<number>
    readonly yaw: ArrayLike<number>
    readonly scale: ArrayLike<number>
    /** Mesh-table index per instance. */
    readonly model: ArrayLike<number>
}

const TAU = Math.PI * 2

/** A fraction in [0, 1] as a u16. */
function unit(value: number): number {
    return Math.min(65535, Math.max(0, Math.round(value * 65535)))
}

export function writeChunkRecipe(source: ChunkRecipeSource, chunkSizeM: number): Uint8Array<ArrayBuffer> {
    if (source.count > 65535) {
        throw new Error('too many instances for one chunk')
    }
    const buffer = new ArrayBuffer(CHUNK_HEADER_BYTES + source.count * INSTANCE_BYTES)
    const view = new DataView(buffer)
    view.setUint32(0, CHUNK_MAGIC, true)
    view.setUint16(4, source.cx, true)
    view.setUint16(6, source.cz, true)
    view.setUint16(8, source.count, true)
    view.setUint8(10, source.district)
    for (let i = 0; i < source.count; i++) {
        const at = CHUNK_HEADER_BYTES + i * INSTANCE_BYTES
        const turn = (source.yaw[i] ?? 0) / TAU
        view.setUint16(at, unit((source.x[i] ?? 0) / chunkSizeM), true)
        view.setUint16(at + 2, unit((source.z[i] ?? 0) / chunkSizeM), true)
        view.setUint16(at + 4, unit(turn - Math.floor(turn)), true)
        view.setUint8(at + 6, Math.min(255, Math.max(1, Math.round((source.scale[i] ?? 1) * SCALE_STEPS))))
        view.setUint8(at + 7, source.model[i] ?? 0)
    }
    return new Uint8Array(buffer)
}

export function parseChunkRecipe(buffer: ArrayBuffer, chunkSizeM: number): ChunkRecipe {
    const view = new DataView(buffer)
    if (buffer.byteLength < CHUNK_HEADER_BYTES || view.getUint32(0, true) !== CHUNK_MAGIC) {
        throw new Error('Not a chunk recipe.')
    }
    const count = view.getUint16(8, true)
    if (buffer.byteLength < CHUNK_HEADER_BYTES + count * INSTANCE_BYTES) {
        throw new Error('Chunk recipe is truncated.')
    }
    const recipe = {
        cx: view.getUint16(4, true),
        cz: view.getUint16(6, true),
        district: view.getUint8(10),
        count,
        x: new Float32Array(count),
        z: new Float32Array(count),
        yawRad: new Float32Array(count),
        scale: new Float32Array(count),
        model: new Uint8Array(count),
    }
    for (let i = 0; i < count; i++) {
        const at = CHUNK_HEADER_BYTES + i * INSTANCE_BYTES
        recipe.x[i] = (view.getUint16(at, true) / 65535) * chunkSizeM
        recipe.z[i] = (view.getUint16(at + 2, true) / 65535) * chunkSizeM
        recipe.yawRad[i] = (view.getUint16(at + 4, true) / 65535) * TAU
        recipe.scale[i] = view.getUint8(at + 6) / SCALE_STEPS
        recipe.model[i] = view.getUint8(at + 7)
    }
    return recipe
}

/** What a recipe weighs once expanded: the number the memory budget counts. */
export function expandedSize(
    recipe: { readonly count: number; readonly model: ArrayLike<number> },
    kit: MeshTable,
): { vertices: number; indices: number; bytes: number } {
    let vertices = 0
    let indices = 0
    for (let i = 0; i < recipe.count; i++) {
        const m = recipe.model[i] ?? 0
        vertices += kit.vertexCount[m] ?? 0
        indices += kit.indexCount[m] ?? 0
    }
    return { vertices, indices, bytes: vertices * FLOATS_PER_VERTEX * 4 + indices * 2 }
}
