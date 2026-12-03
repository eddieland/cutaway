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
 *
 * A third layout arrived with the tile tree (E14): a tile mesh, for a stand-in that is geometry of its own and
 * not a list of kit models. It is a recipe too, of a simpler kind: a list of rectangles on a grid.
 *
 *     u32 magic "CWT1"   u16 span (cells along a side)   u16 colourCount   f32 cellM   f32 stepM
 *     u32 quadCount   u32 reserved
 *     per colour, 8 bytes: f32 u, f32 v (a point in the palette texture)
 *     per quad, 8 bytes: u8 kind, u8 colour, u8 i, u8 j, u8 a, u8 b, u8 high, u8 low
 *
 * Kind 0 is a top: cells i to i + a by j to j + b, at height `high` steps. Kinds 1 to 4 are walls facing +x,
 * -x, +z and -z: along the edge of line i, from cell j to j + a, from `low` steps up to `high`.
 *
 * A baked grid of light probes (E33) has a layout of its own, in `probe-file.ts`.
 */

export const FLOATS_PER_VERTEX = 8
/** "CWK1" */
const MESH_MAGIC = 0x314b5743
/** "CWC1" */
const CHUNK_MAGIC = 0x31435743
/** "CWT1" */
const TILE_MAGIC = 0x31545743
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

function joinFloats(first: Float32Array, second: Float32Array): Float32Array {
    const out = new Float32Array(first.length + second.length)
    out.set(first)
    out.set(second, first.length)
    return out
}

/**
 * Two mesh tables as one: the models of `a`, then the models of `b`. A recipe can then name a model of either
 * with one number. Indices are relative to each model's own first vertex, so nothing needs rewriting.
 */
export function concatMeshTables(a: MeshTable, b: MeshTable): MeshTable {
    const modelCount = a.modelCount + b.modelCount
    const join = (first: Uint32Array, second: Uint32Array, shift: number): Uint32Array => {
        const out = new Uint32Array(modelCount)
        out.set(first)
        second.forEach((value, m) => {
            out[a.modelCount + m] = value + shift
        })
        return out
    }
    const indices = new Uint16Array(a.indices.length + b.indices.length)
    indices.set(a.indices)
    indices.set(b.indices, a.indices.length)
    return {
        modelCount,
        vertexStart: join(a.vertexStart, b.vertexStart, a.vertices.length / FLOATS_PER_VERTEX),
        vertexCount: join(a.vertexCount, b.vertexCount, 0),
        indexStart: join(a.indexStart, b.indexStart, a.indices.length),
        indexCount: join(a.indexCount, b.indexCount, 0),
        min: joinFloats(a.min, b.min),
        max: joinFloats(a.max, b.max),
        vertices: joinFloats(a.vertices, b.vertices),
        indices,
    }
}

/** A decoded tile mesh: upload-ready parts, in the shape the streamer's sink takes. */
export interface TileMesh {
    readonly parts: { vertices: Float32Array<ArrayBuffer>; indices: Uint16Array<ArrayBuffer> }[]
    readonly vertexCount: number
    readonly triangleCount: number
    /** Bytes of vertex and index data: what the GPU will hold. */
    readonly bytes: number
    readonly heightM: number
}

/** The rectangles of a tile mesh, before they are written or after they are read. */
export interface TileQuads {
    /** Cells along each side of the tile. At most 255. */
    readonly span: number
    readonly cellM: number
    /** Heights are whole numbers of this. */
    readonly stepM: number
    /** Palette UVs, two floats each. A quad names one by its number. */
    readonly colours: readonly number[]
    /** Eight numbers a quad: kind, colour, i, j, a, b, high, low. Each fits a byte. */
    readonly quads: readonly number[]
}

export const TILE_QUAD_TOP = 0
/** Wall kinds, by the way they face: +x, -x, +z, -z. */
export const TILE_QUAD_WALLS = [1, 2, 3, 4] as const
const TILE_HEADER_BYTES = 24
const TILE_QUAD_BYTES = 8
/** Vertices per upload slice of a decoded tile mesh. Four a quad, so slices end on a whole quad. */
const TILE_PART_VERTICES = 16_384
/**
 * Stand-ins carry no baked occlusion. Their normals are this long, as if every vertex were this open, so a
 * stand-in is about as bright as the chunks it replaces (the decode worker's bake averages near this).
 */
const TILE_OPENNESS = 0.86

export function writeTileMesh(tile: TileQuads): Uint8Array<ArrayBuffer> {
    const quadCount = tile.quads.length / TILE_QUAD_BYTES
    const colourCount = tile.colours.length / 2
    if (tile.span > 255 || colourCount > 255 || tile.quads.some((value) => value < 0 || value > 255)) {
        throw new Error('a tile mesh holds bytes: its grid, colours and heights must each fit in one')
    }
    const buffer = new ArrayBuffer(TILE_HEADER_BYTES + colourCount * 8 + quadCount * TILE_QUAD_BYTES)
    const view = new DataView(buffer)
    view.setUint32(0, TILE_MAGIC, true)
    view.setUint16(4, tile.span, true)
    view.setUint16(6, colourCount, true)
    view.setFloat32(8, tile.cellM, true)
    view.setFloat32(12, tile.stepM, true)
    view.setUint32(16, quadCount, true)
    tile.colours.forEach((value, i) => view.setFloat32(TILE_HEADER_BYTES + i * 4, value, true))
    new Uint8Array(buffer, TILE_HEADER_BYTES + colourCount * 8).set(tile.quads)
    return new Uint8Array(buffer)
}

/** What a tile mesh of `quadCount` rectangles weighs once expanded: four vertices and two triangles each. */
export function tileMeshLiveBytes(quadCount: number): number {
    return quadCount * (4 * FLOATS_PER_VERTEX * 4 + 6 * 2)
}

/**
 * Read a tile mesh and expand its rectangles into vertices, local to the tile's corner. Each part gets buffers
 * of its own, so they can be handed to another thread.
 */
export function parseTileMesh(buffer: ArrayBuffer): TileMesh {
    const view = new DataView(buffer)
    if (buffer.byteLength < TILE_HEADER_BYTES || view.getUint32(0, true) !== TILE_MAGIC) {
        throw new Error('Not a tile mesh.')
    }
    const colourCount = view.getUint16(6, true)
    const cellM = view.getFloat32(8, true)
    const stepM = view.getFloat32(12, true)
    const quadCount = view.getUint32(16, true)
    const coloursAt = TILE_HEADER_BYTES
    const quads = new Uint8Array(buffer, coloursAt + colourCount * 8, quadCount * TILE_QUAD_BYTES)
    const quadsPerPart = TILE_PART_VERTICES / 4
    const parts: TileMesh['parts'] = []
    let heightM = 0
    for (let first = 0; first < quadCount; first += quadsPerPart) {
        const count = Math.min(quadsPerPart, quadCount - first)
        const vertices = new Float32Array(count * 4 * FLOATS_PER_VERTEX)
        const indices = new Uint16Array(count * 6)
        for (let q = 0; q < count; q++) {
            const at = (first + q) * TILE_QUAD_BYTES
            const kind = quads[at] ?? 0
            const colourAt = coloursAt + (quads[at + 1] ?? 0) * 8
            const u = view.getFloat32(colourAt, true)
            const v = view.getFloat32(colourAt + 4, true)
            const i = quads[at + 2] ?? 0
            const j = quads[at + 3] ?? 0
            const a = quads[at + 4] ?? 0
            const b = quads[at + 5] ?? 0
            const high = (quads[at + 6] ?? 0) * stepM
            const low = (quads[at + 7] ?? 0) * stepM
            heightM = Math.max(heightM, high)
            // Four corners, counter-clockwise seen from the side the quad faces.
            let nx = 0
            let ny = 0
            let nz = 0
            let corners: readonly number[]
            if (kind === TILE_QUAD_TOP) {
                const x0 = i * cellM
                const x1 = (i + a) * cellM
                const z0 = j * cellM
                const z1 = (j + b) * cellM
                ny = 1
                corners = [x0, high, z0, x0, high, z1, x1, high, z1, x1, high, z0]
            } else {
                const from = j * cellM
                const to = (j + a) * cellM
                // Walls facing + stand on the far edge of their line of cells; walls facing - on the near edge.
                const edge = (i + (kind === 1 || kind === 3 ? 1 : 0)) * cellM
                if (kind === 1) {
                    nx = 1
                    corners = [edge, low, from, edge, high, from, edge, high, to, edge, low, to]
                } else if (kind === 2) {
                    nx = -1
                    corners = [edge, low, to, edge, high, to, edge, high, from, edge, low, from]
                } else if (kind === 3) {
                    nz = 1
                    corners = [to, low, edge, to, high, edge, from, high, edge, from, low, edge]
                } else {
                    nz = -1
                    corners = [from, low, edge, from, high, edge, to, high, edge, to, low, edge]
                }
            }
            for (let c = 0; c < 4; c++) {
                const out = (q * 4 + c) * FLOATS_PER_VERTEX
                vertices[out] = corners[c * 3] ?? 0
                vertices[out + 1] = corners[c * 3 + 1] ?? 0
                vertices[out + 2] = corners[c * 3 + 2] ?? 0
                vertices[out + 3] = nx * TILE_OPENNESS
                vertices[out + 4] = ny * TILE_OPENNESS
                vertices[out + 5] = nz * TILE_OPENNESS
                vertices[out + 6] = u
                vertices[out + 7] = v
            }
            indices.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3], q * 6)
        }
        parts.push({ vertices, indices })
    }
    return {
        parts,
        vertexCount: quadCount * 4,
        triangleCount: quadCount * 2,
        bytes: tileMeshLiveBytes(quadCount),
        heightM,
    }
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

// ----- E07's clusters (tools/bake/src/meshlets.ts writes them) -----

export interface MeshletSizeEntry {
    /** The most triangles a cluster of this set holds. */
    readonly maxTriangles: number
    readonly file: string
    readonly clusterCount: number
    /** Length of the run of cluster vertices (u32 indices into the model's). */
    readonly vertexRefs: number
    /** Length of the run of triangle bytes, padded to a multiple of four. */
    readonly triangleBytes: number
    readonly bytes: number
}

export interface MeshletManifest {
    readonly version: 1
    /** Where the files are, under the baked directory. Named after a hash of them, so it can be cached for ever. */
    readonly dir: string
    readonly radiusM: number
    readonly vertexCount: number
    readonly triangleCount: number
    readonly sizes: readonly MeshletSizeEntry[]
}

export function isMeshletManifest(value: unknown): value is MeshletManifest {
    if (typeof value !== 'object' || value === null || !('sizes' in value) || !Array.isArray(value.sizes)) {
        return false
    }
    const numbers = ['radiusM', 'vertexCount', 'triangleCount'] as const
    if (
        !('dir' in value) ||
        typeof value.dir !== 'string' ||
        !numbers.every((k) => typeof Reflect.get(value, k) === 'number')
    ) {
        return false
    }
    const fields = ['maxTriangles', 'clusterCount', 'vertexRefs', 'triangleBytes', 'bytes'] as const
    return value.sizes.every(
        (size: unknown) =>
            typeof size === 'object' &&
            size !== null &&
            'file' in size &&
            typeof size.file === 'string' &&
            fields.every((k) => typeof Reflect.get(size, k) === 'number'),
    )
}

/** One cluster file, as views on its buffer: the four runs the bake wrote, in order. */
export interface MeshletSet {
    /** Four u32 per cluster: vertex offset, offset into the triangle bytes, vertex count, triangle count. */
    readonly clusters: Uint32Array
    /** Eight f32 per cluster: sphere centre and radius, cone axis and cutoff. */
    readonly bounds: Float32Array
    readonly vertices: Uint32Array
    /** The triangle bytes as u32 words, little-endian: byte i is in word i / 4, shifted by 8 * (i % 4). */
    readonly triangleWords: Uint32Array
}

export function parseMeshletSet(buffer: ArrayBuffer, entry: MeshletSizeEntry): MeshletSet {
    const n = entry.clusterCount
    const clustersEnd = n * 16
    const boundsEnd = clustersEnd + n * 32
    const verticesEnd = boundsEnd + entry.vertexRefs * 4
    if (buffer.byteLength !== verticesEnd + entry.triangleBytes) {
        throw new Error(
            `meshlet file is ${buffer.byteLength} bytes, the manifest says ${verticesEnd + entry.triangleBytes}`,
        )
    }
    return {
        clusters: new Uint32Array(buffer, 0, n * 4),
        bounds: new Float32Array(buffer, clustersEnd, n * 8),
        vertices: new Uint32Array(buffer, boundsEnd, entry.vertexRefs),
        triangleWords: new Uint32Array(buffer, verticesEnd, entry.triangleBytes / 4),
    }
}
