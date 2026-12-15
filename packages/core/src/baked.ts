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
 * A third layout arrived with the tile tree (E3.5): a tile mesh, for a stand-in that is geometry of its own and
 * not a list of kit models. It is a recipe too, of a simpler kind: a list of rectangles on a grid.
 *
 *     u32 magic "CWT1"   u16 span (cells along a side)   u16 colorCount   f32 cellM   f32 stepM
 *     u32 quadCount   u32 reserved
 *     per color, 8 bytes: f32 u, f32 v (a point in the palette texture)
 *     per quad, 8 bytes: u8 kind, u8 color, u8 i, u8 j, u8 a, u8 b, u8 high, u8 low
 *
 * Kind 0 is a top: cells i to i + a by j to j + b, at height `high` steps. Kinds 1 to 4 are walls facing +x,
 * -x, +z and -z: along the edge of line i, from cell j to j + a, from `low` steps up to `high`.
 *
 * A baked grid of light probes (E5.4) has a layout of its own, in `probe-file.ts`.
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
    readonly colors: readonly number[]
    /** Eight numbers a quad: kind, color, i, j, a, b, high, low. Each fits a byte. */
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
    const colorCount = tile.colors.length / 2
    if (tile.span > 255 || colorCount > 255 || tile.quads.some((value) => value < 0 || value > 255)) {
        throw new Error('a tile mesh holds bytes: its grid, colors and heights must each fit in one')
    }
    const buffer = new ArrayBuffer(TILE_HEADER_BYTES + colorCount * 8 + quadCount * TILE_QUAD_BYTES)
    const view = new DataView(buffer)
    view.setUint32(0, TILE_MAGIC, true)
    view.setUint16(4, tile.span, true)
    view.setUint16(6, colorCount, true)
    view.setFloat32(8, tile.cellM, true)
    view.setFloat32(12, tile.stepM, true)
    view.setUint32(16, quadCount, true)
    tile.colors.forEach((value, i) => view.setFloat32(TILE_HEADER_BYTES + i * 4, value, true))
    new Uint8Array(buffer, TILE_HEADER_BYTES + colorCount * 8).set(tile.quads)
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
    const colorCount = view.getUint16(6, true)
    const cellM = view.getFloat32(8, true)
    const stepM = view.getFloat32(12, true)
    const quadCount = view.getUint32(16, true)
    const colorsAt = TILE_HEADER_BYTES
    const quads = new Uint8Array(buffer, colorsAt + colorCount * 8, quadCount * TILE_QUAD_BYTES)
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
            const colorAt = colorsAt + (quads[at + 1] ?? 0) * 8
            const u = view.getFloat32(colorAt, true)
            const v = view.getFloat32(colorAt + 4, true)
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
    /** Position inside the chunk, in meters. */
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

// ----- E2.7's clusters (tools/bake/src/meshlets.ts writes them) -----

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
    /** Eight f32 per cluster: sphere center and radius, cone axis and cutoff. */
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

// ----- E2.8's island: a hierarchy of clusters (tools/bake/src/cluster-hierarchy.ts writes it) -----

/** u32 words per cluster in the cluster table. E2.7's four, so its vertex pulling draws these clusters unchanged. */
export const CUT_CLUSTER_STRIDE = 4
/** Word 0: where the cluster's vertices start in the run of vertex references. */
export const CUT_CLUSTER_VERTEX_OFFSET = 0
/** Word 1: where its triangles start in the triangle bytes. In bytes, three to a triangle. */
export const CUT_CLUSTER_TRIANGLE_OFFSET = 1
/** Word 2: its level, 0 for the mesh as it was modeled. (E2.7 keeps a vertex count here that nothing reads.) */
export const CUT_CLUSTER_LEVEL = 2
/** Word 3: how many triangles it has. */
export const CUT_CLUSTER_TRIANGLES = 3

/**
 * f32 per cluster in the bounds table: five lanes of four, so that a shader reads the table as vec4s. The offsets
 * below are in floats from the cluster's first; a lane's number is its offset divided by four.
 */
export const CUT_BOUNDS_STRIDE = 20
/** Center x, y, z and radius of the tight sphere round the cluster's own triangles: for the frustum test. */
export const CUT_CULL_SPHERE = 0
/** Axis x, y, z and cutoff of the cone that holds every triangle's normal, as E2.7 stores it: for the cone test. */
export const CUT_CONE = 4
/** Center and radius of the group the cluster was made from. Every cluster made from that group has the same. */
export const CUT_OWN_SPHERE = 8
/** Center and radius of the group that consumed the cluster. It contains the own sphere. */
export const CUT_PARENT_SPHERE = 12
/**
 * How far the cluster's surface is from the island as it was modeled, in meters, measured by the bake: no point of
 * the island's ground that the cluster passes over, at a vertex or between vertices, is further than this from the
 * cluster's triangles. 0 at level 0. One number for all the clusters made from one group: the largest among them,
 * or a hair over the largest among the clusters the group consumed if that is more. It is a bound from above, and
 * the header of `tools/bake/src/cluster-hierarchy.ts` says what it rests on.
 */
export const CUT_OWN_ERROR = 16
/**
 * The same for the group that consumed it, whose clusters replace it one step coarser. Never less than its own, and
 * over it by a few 32-bit floats at the least unless its own is 0: the rule asks about the two apart, in 32 bits,
 * and without that margin could find that the parent fits and the cluster does not.
 */
export const CUT_PARENT_ERROR = 17
/** The level again, as a float, beside the errors a shader reads with it. */
export const CUT_LEVEL = 18
/** The level of the clusters that replace it. Not always the next: a group that would not simplify waits a level. */
export const CUT_PARENT_LEVEL = 19

/**
 * The parent error of a cluster nothing consumed, the root: an error no camera is far enough away to accept. It is
 * large and finite on purpose. A shader multiplies it by a few thousand and squares it, which a 32-bit float still
 * holds, and WGSL lets a compiler assume no value is infinite.
 */
export const CUT_NO_PARENT_ERROR_M = 1e9
/** The parent level of the root: above any level a hierarchy has. */
export const CUT_NO_PARENT_LEVEL = 255
/**
 * The nearest an error is ever judged from, in meters: the camera's near plane. An eye inside a group's sphere is
 * at no distance from it, and without a floor nothing there would ever be fine enough. The rule that uses it is in
 * E2.8's `technique.ts`: with `m = errorM * pixelsPerRadian / allowedPx`, the distance at which the error is exactly
 * the allowed pixels, a group fits when `m <= CUT_NEAR_M || (m + radius) ** 2 <= |center - eye| ** 2`.
 */
export const CUT_NEAR_M = 0.5

export interface CutLevelEntry {
    /** Clusters made at this level. A level's clusters are stored together, level 0's first. */
    readonly clusters: number
    /** Triangles in those clusters. */
    readonly triangles: number
    /**
     * How far off the island is at most, in meters, when all of it is drawn at this level: the largest own error
     * among the clusters with `level <= L < parentLevel`. It never falls from one level to the next, so the list is
     * a chain of errors as `pickLevel` wants it. Measured on all of the island's ground, as `CUT_OWN_ERROR` is and
     * as the errors in `chain` below are; each cluster against its own triangles, so the level measured as one
     * surface can be a little under it.
     */
    readonly errorM: number
}

/**
 * One level of the island as a plain LOD chain: the whole mesh simplified in one piece, each level from the one
 * before (`tools/bake/src/plain-chain.ts`). Nothing draws these levels and the file does not hold them. The table is
 * what E2.8 measures its hierarchy against: what E2.6's rule would draw of this island.
 */
export interface CutChainEntry {
    readonly triangles: number
    /**
     * How far the level's surface is from the island's, in meters, measured: no point of the island's ground is
     * further than this from the level. 0 for the first entry, which is the island, and never falling after it.
     */
    readonly errorM: number
}

export interface CutManifest {
    readonly version: 1
    /** Where the file is, under the baked directory. Named after a hash of its content, so it is cached for ever. */
    readonly dir: string
    readonly file: string
    /**
     * The file is one gzip stream, to be inflated before it is parsed (`DecompressionStream` in a browser). Its name
     * does not say so, and no server is to add a `Content-Encoding` for it: the host compresses no binary file (D46).
     */
    readonly encoding: 'gzip'
    /** The island's side, in meters: a square centered on the origin. */
    readonly sizeM: number
    readonly vertexCount: number
    /** Triangles in the mesh as modeled, which is level 0. */
    readonly triangleCount: number
    /** Clusters of every level together. */
    readonly clusterCount: number
    /** The most triangles a cluster holds: what an instance of the draw is padded to. */
    readonly maxTriangles: number
    /** Length of the run of cluster vertices (u32 indices into the positions). */
    readonly vertexRefs: number
    /** Length of the run of triangle bytes, padded to a multiple of four. */
    readonly triangleBytes: number
    /** The file's size once inflated. */
    readonly bytes: number
    /** The file's size as stored and sent. */
    readonly wireBytes: number
    readonly levels: readonly CutLevelEntry[]
    /** The same island as a plain LOD chain, for comparison: numbers only, finest first. */
    readonly chain: readonly CutChainEntry[]
}

/** A list of objects that each have a number under every one of `fields`. */
function isListOfNumbers(list: unknown, fields: readonly string[]): boolean {
    return (
        Array.isArray(list) &&
        list.every(
            (entry: unknown) =>
                typeof entry === 'object' &&
                entry !== null &&
                fields.every((k) => typeof Reflect.get(entry, k) === 'number'),
        )
    )
}

/** Is this a manifest this version of the code can read? A manifest of another version is not. */
export function isCutManifest(value: unknown): value is CutManifest {
    if (typeof value !== 'object' || value === null) {
        return false
    }
    const strings = ['dir', 'file'] as const
    const numbers = [
        'sizeM',
        'vertexCount',
        'triangleCount',
        'clusterCount',
        'maxTriangles',
        'vertexRefs',
        'triangleBytes',
        'bytes',
        'wireBytes',
    ] as const
    return (
        Reflect.get(value, 'version') === 1 &&
        Reflect.get(value, 'encoding') === 'gzip' &&
        strings.every((k) => typeof Reflect.get(value, k) === 'string') &&
        numbers.every((k) => typeof Reflect.get(value, k) === 'number') &&
        isListOfNumbers(Reflect.get(value, 'levels'), ['clusters', 'triangles', 'errorM']) &&
        isListOfNumbers(Reflect.get(value, 'chain'), ['triangles', 'errorM'])
    )
}

/** The island's file, inflated, as views on its buffer: the five runs the bake wrote, in order. */
export interface CutIsland {
    /** Three f32 per vertex, in meters. Every level indexes these: simplifying never makes a vertex. */
    readonly positions: Float32Array
    /** `CUT_CLUSTER_STRIDE` u32 per cluster: vertex offset, triangle byte offset, level, triangle count. */
    readonly clusters: Uint32Array
    /** `CUT_BOUNDS_STRIDE` f32 per cluster, laid out as the `CUT_` offsets above say. */
    readonly bounds: Float32Array
    /** The clusters' vertices, as indices into `positions`. */
    readonly vertices: Uint32Array
    /** The triangle bytes as u32 words, little-endian: byte i is in word i / 4, shifted by 8 * (i % 4). */
    readonly triangleWords: Uint32Array
}

/** `buffer` is the file after inflating, not as fetched. */
export function parseCutIsland(buffer: ArrayBuffer, manifest: CutManifest): CutIsland {
    const n = manifest.clusterCount
    const positionsEnd = manifest.vertexCount * 12
    const clustersEnd = positionsEnd + n * CUT_CLUSTER_STRIDE * 4
    const boundsEnd = clustersEnd + n * CUT_BOUNDS_STRIDE * 4
    const verticesEnd = boundsEnd + manifest.vertexRefs * 4
    const bytes = verticesEnd + manifest.triangleBytes
    if (buffer.byteLength !== bytes) {
        throw new Error(`cut file is ${buffer.byteLength} bytes inflated, the manifest says ${bytes}`)
    }
    return {
        positions: new Float32Array(buffer, 0, manifest.vertexCount * 3),
        clusters: new Uint32Array(buffer, positionsEnd, n * CUT_CLUSTER_STRIDE),
        bounds: new Float32Array(buffer, clustersEnd, n * CUT_BOUNDS_STRIDE),
        vertices: new Uint32Array(buffer, boundsEnd, manifest.vertexRefs),
        triangleWords: new Uint32Array(buffer, verticesEnd, manifest.triangleBytes / 4),
    }
}
