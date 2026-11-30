import { FLOATS_PER_VERTEX } from '@cutaway/core'
import type { ChunkRecipe, MeshTable } from '@cutaway/core'

/**
 * Decoding a chunk: turning a recipe (which models stand where) into vertices ready for
 * the GPU. This is the work the decode workers do. Two steps:
 *
 *   1. Expand. Copy each instance's model out of the mesh table, scaled, turned and moved
 *      into place. Cheap: a fraction of a millisecond.
 *   2. Bake ambient occlusion. For every vertex, look outward and measure how much of the
 *      view is blocked by the ground and by neighbouring objects. Costly (tens of
 *      milliseconds), paid once, and free at draw time: this is what grounds the buildings
 *      on a stage that has no shadow maps.
 *
 * The occlusion is stored as the length of the vertex normal, so the vertex layout stays
 * the mesh table's own: position, normal, uv.
 */

/** One upload slice: a self-contained indexed mesh. */
export interface ChunkPart {
    /** `FLOATS_PER_VERTEX` floats per vertex, local to the chunk's corner. */
    readonly vertices: Float32Array<ArrayBuffer>
    readonly indices: Uint16Array<ArrayBuffer>
}

export interface DecodedChunk {
    readonly cx: number
    readonly cz: number
    readonly district: number
    readonly parts: ChunkPart[]
    readonly vertexCount: number
    readonly triangleCount: number
    /** Bytes of vertex and index data: what the GPU will hold. */
    readonly bytes: number
    /** Height of the tallest thing in the chunk, for its bounding box. */
    readonly heightM: number
}

export interface ExpandOptions {
    readonly chunkSizeM: number
    /** A part never holds more vertices than this. Smaller parts are finer upload slices. */
    readonly maxPartVertices?: number
    /** Bake ambient occlusion. On unless switched off. */
    readonly occlusion?: boolean
}

const DEFAULT_PART_VERTICES = 8192
/** How far a vertex looks for something that blocks its light. */
const AO_REACH_M = 2.2
/** How dark full occlusion gets. The floor keeps crevices readable. */
const AO_STRENGTH = 0.8
const AO_FLOOR = 0.3
/** Things lower than this cast no occlusion: litter does not shade a wall. */
const AO_MIN_OCCLUDER_M = 0.3
const AO_MAX_NEIGHBOURS = 10

/** The twelve corners of an icosahedron: evenly spread directions to look along. */
const DIRECTIONS = ((): Float32Array => {
    const t = (1 + Math.sqrt(5)) / 2
    const raw = [
        [-1, t, 0],
        [1, t, 0],
        [-1, -t, 0],
        [1, -t, 0],
        [0, -1, t],
        [0, 1, t],
        [0, -1, -t],
        [0, 1, -t],
        [t, 0, -1],
        [t, 0, 1],
        [-t, 0, -1],
        [-t, 0, 1],
    ]
    const out = new Float32Array(36)
    raw.forEach(([x = 0, y = 0, z = 0], i) => {
        const length = Math.hypot(x, y, z)
        out[i * 3] = x / length
        out[i * 3 + 1] = y / length
        out[i * 3 + 2] = z / length
    })
    return out
})()

/** Each instance's world-space bounding box, and which other boxes stand near it. */
interface Occluders {
    readonly boxMin: Float32Array
    readonly boxMax: Float32Array
    /** Per instance, up to `AO_MAX_NEIGHBOURS` instance ids, then -1. */
    readonly neighbours: Int16Array
}

function findOccluders(recipe: ChunkRecipe, kit: MeshTable): Occluders {
    const n = recipe.count
    const boxMin = new Float32Array(n * 3)
    const boxMax = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
        const m = recipe.model[i] ?? 0
        const s = recipe.scale[i] ?? 1
        const cos = Math.abs(Math.cos(recipe.yawRad[i] ?? 0))
        const sin = Math.abs(Math.sin(recipe.yawRad[i] ?? 0))
        // The kit's models are centred on their own axis, so half extents are enough.
        const hx = Math.max(Math.abs(kit.min[m * 3] ?? 0), Math.abs(kit.max[m * 3] ?? 0)) * s
        const hz = Math.max(Math.abs(kit.min[m * 3 + 2] ?? 0), Math.abs(kit.max[m * 3 + 2] ?? 0)) * s
        const halfX = hx * cos + hz * sin
        const halfZ = hz * cos + hx * sin
        const height = ((kit.max[m * 3 + 1] ?? 0) - (kit.min[m * 3 + 1] ?? 0)) * s
        boxMin[i * 3] = (recipe.x[i] ?? 0) - halfX
        boxMin[i * 3 + 1] = 0
        boxMin[i * 3 + 2] = (recipe.z[i] ?? 0) - halfZ
        boxMax[i * 3] = (recipe.x[i] ?? 0) + halfX
        boxMax[i * 3 + 1] = height
        boxMax[i * 3 + 2] = (recipe.z[i] ?? 0) + halfZ
    }
    const neighbours = new Int16Array(n * AO_MAX_NEIGHBOURS).fill(-1)
    for (let i = 0; i < n; i++) {
        let found = 0
        for (let j = 0; j < n && found < AO_MAX_NEIGHBOURS; j++) {
            if (j === i || (boxMax[j * 3 + 1] ?? 0) < AO_MIN_OCCLUDER_M) {
                continue
            }
            const apartX =
                Math.max(boxMin[i * 3] ?? 0, boxMin[j * 3] ?? 0) - Math.min(boxMax[i * 3] ?? 0, boxMax[j * 3] ?? 0)
            const apartZ =
                Math.max(boxMin[i * 3 + 2] ?? 0, boxMin[j * 3 + 2] ?? 0) -
                Math.min(boxMax[i * 3 + 2] ?? 0, boxMax[j * 3 + 2] ?? 0)
            if (apartX < AO_REACH_M && apartZ < AO_REACH_M) {
                neighbours[i * AO_MAX_NEIGHBOURS + found++] = j
            }
        }
    }
    return { boxMin, boxMax, neighbours }
}

/**
 * How open the sky is above one vertex: 1 is unobstructed, `AO_FLOOR` is buried. Looks
 * along every direction on the vertex's side of its surface. A direction is blocked by the
 * ground if it points down, or by the first neighbouring box it enters; nearer blockers
 * count for more.
 */
function openness(
    px: number,
    py: number,
    pz: number,
    nx: number,
    ny: number,
    nz: number,
    instance: number,
    occluders: Occluders,
): number {
    const { boxMin, boxMax, neighbours } = occluders
    const ox = px + nx * 0.02
    const oy = py + ny * 0.02
    const oz = pz + nz * 0.02
    let blocked = 0
    let total = 0
    for (let d = 0; d < 36; d += 3) {
        const dx = DIRECTIONS[d] ?? 0
        const dy = DIRECTIONS[d + 1] ?? 0
        const dz = DIRECTIONS[d + 2] ?? 0
        const facing = dx * nx + dy * ny + dz * nz
        if (facing <= 0.15) {
            continue
        }
        total += facing
        let hitM = AO_REACH_M
        if (dy < 0) {
            hitM = Math.min(hitM, oy / -dy)
        }
        for (let k = 0; k < AO_MAX_NEIGHBOURS; k++) {
            const j = neighbours[instance * AO_MAX_NEIGHBOURS + k] ?? -1
            if (j < 0) {
                break
            }
            // Ray against box, one axis at a time (the "slab" test).
            const b = j * 3
            let near = 0
            let far = hitM
            const ix = 1 / dx
            let t0 = ((boxMin[b] ?? 0) - ox) * ix
            let t1 = ((boxMax[b] ?? 0) - ox) * ix
            near = Math.max(near, Math.min(t0, t1))
            far = Math.min(far, Math.max(t0, t1))
            const iy = 1 / dy
            t0 = ((boxMin[b + 1] ?? 0) - oy) * iy
            t1 = ((boxMax[b + 1] ?? 0) - oy) * iy
            near = Math.max(near, Math.min(t0, t1))
            far = Math.min(far, Math.max(t0, t1))
            const iz = 1 / dz
            t0 = ((boxMin[b + 2] ?? 0) - oz) * iz
            t1 = ((boxMax[b + 2] ?? 0) - oz) * iz
            near = Math.max(near, Math.min(t0, t1))
            far = Math.min(far, Math.max(t0, t1))
            if (near <= far) {
                hitM = near
            }
        }
        blocked += facing * (1 - hitM / AO_REACH_M)
    }
    if (total === 0) {
        return 1
    }
    return Math.max(AO_FLOOR, 1 - AO_STRENGTH * (blocked / total))
}

/** Expand a recipe against the mesh table. Pure: the same inputs give the same bytes. */
export function expandChunk(recipe: ChunkRecipe, kit: MeshTable, options: ExpandOptions): DecodedChunk {
    const maxPartVertices = options.maxPartVertices ?? DEFAULT_PART_VERTICES
    const occluders = options.occlusion === false ? null : findOccluders(recipe, kit)
    const parts: ChunkPart[] = []
    let vertexCount = 0
    let indexCount = 0
    let heightM = 0

    let first = 0
    while (first < recipe.count) {
        // Take as many instances as fit in one part.
        let last = first
        let partVertices = 0
        let partIndices = 0
        while (last < recipe.count) {
            const m = recipe.model[last] ?? 0
            const add = kit.vertexCount[m] ?? 0
            if (last > first && partVertices + add > maxPartVertices) {
                break
            }
            partVertices += add
            partIndices += kit.indexCount[m] ?? 0
            last += 1
        }
        const vertices = new Float32Array(partVertices * FLOATS_PER_VERTEX)
        const indices = new Uint16Array(partIndices)
        let v = 0
        let at = 0
        let indexAt = 0
        for (let i = first; i < last; i++) {
            const m = recipe.model[i] ?? 0
            const scale = recipe.scale[i] ?? 1
            const cos = Math.cos(recipe.yawRad[i] ?? 0)
            const sin = Math.sin(recipe.yawRad[i] ?? 0)
            const x = recipe.x[i] ?? 0
            const z = recipe.z[i] ?? 0
            // Stand the model on the ground whatever its own origin is.
            const lift = -(kit.min[m * 3 + 1] ?? 0) * scale
            const count = kit.vertexCount[m] ?? 0
            let from = (kit.vertexStart[m] ?? 0) * FLOATS_PER_VERTEX
            for (let k = 0; k < count; k++) {
                const lx = (kit.vertices[from] ?? 0) * scale
                const ly = (kit.vertices[from + 1] ?? 0) * scale
                const lz = (kit.vertices[from + 2] ?? 0) * scale
                const nx0 = kit.vertices[from + 3] ?? 0
                const ny = kit.vertices[from + 4] ?? 0
                const nz0 = kit.vertices[from + 5] ?? 0
                // Turn about the vertical axis, the same way round as the instancing shader.
                const px = x + lx * cos + lz * sin
                const py = ly + lift
                const pz = z + lz * cos - lx * sin
                const nx = nx0 * cos + nz0 * sin
                const nz = nz0 * cos - nx0 * sin
                const open = occluders === null ? 1 : openness(px, py, pz, nx, ny, nz, i, occluders)
                vertices[at] = px
                vertices[at + 1] = py
                vertices[at + 2] = pz
                vertices[at + 3] = nx * open
                vertices[at + 4] = ny * open
                vertices[at + 5] = nz * open
                vertices[at + 6] = kit.vertices[from + 6] ?? 0
                vertices[at + 7] = kit.vertices[from + 7] ?? 0
                if (py > heightM) {
                    heightM = py
                }
                at += FLOATS_PER_VERTEX
                from += FLOATS_PER_VERTEX
            }
            const indexStart = kit.indexStart[m] ?? 0
            const indexEnd = indexStart + (kit.indexCount[m] ?? 0)
            for (let k = indexStart; k < indexEnd; k++) {
                indices[indexAt++] = (kit.indices[k] ?? 0) + v
            }
            v += count
        }
        parts.push({ vertices, indices })
        vertexCount += partVertices
        indexCount += partIndices
        first = last
    }

    return {
        cx: recipe.cx,
        cz: recipe.cz,
        district: recipe.district,
        parts,
        vertexCount,
        triangleCount: indexCount / 3,
        bytes: vertexCount * FLOATS_PER_VERTEX * 4 + indexCount * 2,
        heightM,
    }
}
