import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

/**
 * Spike S3: the three candidate chunk payloads, and one benchmark that decodes each.
 * Runs in Node (`node tools/spike-s3/src/node.ts`) and in a browser worker
 * (apps/lab/spike-s3.html), so the phone column can be filled in by opening a page.
 *
 *   recipe    which models stand where; expanded against the kit's mesh table  (what shipped)
 *   geometry  the chunk's own merged vertices in a small in-house binary layout
 *   glb       the same merged vertices as a binary glTF, read by three's GLTFLoader
 *
 * The answer is written up as decision D20.
 */
import { FLOATS_PER_VERTEX, parseChunkRecipe, parseMeshTable } from '@cutaway/core'
import type { MeshTable } from '@cutaway/core'
import { expandChunk } from '@cutaway/stream'
import type { ChunkPart, DecodedChunk } from '@cutaway/stream'

/** "CCG1" */
const GEOMETRY_MAGIC = 0x31474343

/** In-house geometry binary: u32 magic, u32 parts, then per part u32 counts and the arrays. */
export function encodeGeometry(chunk: DecodedChunk): Uint8Array<ArrayBuffer> {
    let bytes = 8
    for (const part of chunk.parts) {
        bytes += 8 + part.vertices.byteLength + Math.ceil(part.indices.byteLength / 4) * 4
    }
    const buffer = new ArrayBuffer(bytes)
    const view = new DataView(buffer)
    view.setUint32(0, GEOMETRY_MAGIC, true)
    view.setUint32(4, chunk.parts.length, true)
    let at = 8
    for (const part of chunk.parts) {
        view.setUint32(at, part.vertices.length / FLOATS_PER_VERTEX, true)
        view.setUint32(at + 4, part.indices.length, true)
        at += 8
        new Float32Array(buffer, at, part.vertices.length).set(part.vertices)
        at += part.vertices.byteLength
        new Uint16Array(buffer, at, part.indices.length).set(part.indices)
        at += Math.ceil(part.indices.byteLength / 4) * 4
    }
    return new Uint8Array(buffer)
}

/** Decoding the geometry binary is a walk over headers: the arrays are views, not copies. */
export function decodeGeometry(buffer: ArrayBuffer): ChunkPart[] {
    const view = new DataView(buffer)
    if (view.getUint32(0, true) !== GEOMETRY_MAGIC) {
        throw new Error('not a geometry chunk')
    }
    const parts: ChunkPart[] = []
    let at = 8
    for (let p = 0; p < view.getUint32(4, true); p++) {
        const vertexCount = view.getUint32(at, true)
        const indexCount = view.getUint32(at + 4, true)
        at += 8
        const vertices = new Float32Array(buffer, at, vertexCount * FLOATS_PER_VERTEX)
        at += vertices.byteLength
        const indices = new Uint16Array(buffer, at, indexCount)
        at += Math.ceil(indices.byteLength / 4) * 4
        parts.push({ vertices, indices })
    }
    return parts
}

/** A minimal, valid binary glTF: one mesh, one primitive per part, interleaved vertices. */
export function encodeGlb(chunk: DecodedChunk): Uint8Array<ArrayBuffer> {
    const bufferViews: object[] = []
    const accessors: object[] = []
    const primitives: object[] = []
    let binBytes = 0
    for (const part of chunk.parts) {
        const vertexCount = part.vertices.length / FLOATS_PER_VERTEX
        const min = [Infinity, Infinity, Infinity]
        const max = [-Infinity, -Infinity, -Infinity]
        for (let v = 0; v < vertexCount; v++) {
            for (let axis = 0; axis < 3; axis++) {
                const value = part.vertices[v * FLOATS_PER_VERTEX + axis] ?? 0
                min[axis] = Math.min(min[axis] ?? 0, value)
                max[axis] = Math.max(max[axis] ?? 0, value)
            }
        }
        const view = bufferViews.length
        const accessor = accessors.length
        bufferViews.push(
            {
                buffer: 0,
                byteOffset: binBytes,
                byteLength: part.vertices.byteLength,
                byteStride: 32,
                target: 34962,
            },
            {
                buffer: 0,
                byteOffset: binBytes + part.vertices.byteLength,
                byteLength: part.indices.byteLength,
                target: 34963,
            },
        )
        binBytes += part.vertices.byteLength + Math.ceil(part.indices.byteLength / 4) * 4
        accessors.push(
            {
                bufferView: view,
                byteOffset: 0,
                componentType: 5126,
                count: vertexCount,
                type: 'VEC3',
                min,
                max,
            },
            { bufferView: view, byteOffset: 12, componentType: 5126, count: vertexCount, type: 'VEC3' },
            { bufferView: view, byteOffset: 24, componentType: 5126, count: vertexCount, type: 'VEC2' },
            { bufferView: view + 1, componentType: 5123, count: part.indices.length, type: 'SCALAR' },
        )
        primitives.push({
            attributes: { POSITION: accessor, NORMAL: accessor + 1, TEXCOORD_0: accessor + 2 },
            indices: accessor + 3,
        })
    }
    const json = JSON.stringify({
        asset: { version: '2.0' },
        scene: 0,
        scenes: [{ nodes: [0] }],
        nodes: [{ mesh: 0 }],
        meshes: [{ primitives }],
        buffers: [{ byteLength: binBytes }],
        bufferViews,
        accessors,
    })
    const jsonBytes = new TextEncoder().encode(json)
    const jsonPadded = Math.ceil(jsonBytes.byteLength / 4) * 4
    const out = new Uint8Array(12 + 8 + jsonPadded + 8 + binBytes)
    const view = new DataView(out.buffer)
    // "glTF"
    view.setUint32(0, 0x46546c67, true)
    view.setUint32(4, 2, true)
    view.setUint32(8, out.byteLength, true)
    view.setUint32(12, jsonPadded, true)
    // "JSON"
    view.setUint32(16, 0x4e4f534a, true)
    out.fill(0x20, 20, 20 + jsonPadded)
    out.set(jsonBytes, 20)
    let at = 20 + jsonPadded
    view.setUint32(at, binBytes, true)
    // "BIN"
    view.setUint32(at + 4, 0x004e4942, true)
    at += 8
    for (const part of chunk.parts) {
        out.set(new Uint8Array(part.vertices.buffer, part.vertices.byteOffset, part.vertices.byteLength), at)
        at += part.vertices.byteLength
        out.set(new Uint8Array(part.indices.buffer, part.indices.byteOffset, part.indices.byteLength), at)
        at += Math.ceil(part.indices.byteLength / 4) * 4
    }
    return out
}

/** Decode a GLB the way an app would: three's loader, then count what came out. */
export async function decodeGlb(buffer: ArrayBuffer): Promise<number> {
    const gltf = await new GLTFLoader().parseAsync(buffer, '')
    let vertices = 0
    gltf.scene.traverse((object) => {
        if ('geometry' in object && typeof object.geometry === 'object' && object.geometry !== null) {
            const geometry = object.geometry
            if ('attributes' in geometry) {
                const attributes: unknown = geometry.attributes
                if (typeof attributes === 'object' && attributes !== null && 'position' in attributes) {
                    const position: unknown = attributes.position
                    if (typeof position === 'object' && position !== null && 'count' in position) {
                        vertices += Number(position.count)
                    }
                }
            }
        }
    })
    return vertices
}

export interface SpikeSample {
    readonly name: string
    readonly recipe: ArrayBuffer
}

export interface SpikeRow {
    readonly sample: string
    readonly vertices: number
    readonly recipeBytes: number
    readonly geometryBytes: number
    readonly glbBytes: number
    /** Median milliseconds to decode each format into vertex arrays. */
    readonly recipeMs: number
    readonly geometryMs: number
    readonly glbMs: number
    /** Recipe decode with the ambient-occlusion bake on: what the shipped worker does. */
    readonly recipeBakedMs: number
}

function median(values: number[]): number {
    const sorted = values.toSorted((a, b) => a - b)
    return sorted[Math.floor(sorted.length / 2)] ?? 0
}

/** Decode every sample `rounds` times in each format. The clock here only measures. */
export async function runSpike(
    kitBytes: ArrayBuffer,
    samples: readonly SpikeSample[],
    chunkSizeM: number,
    rounds: number,
): Promise<SpikeRow[]> {
    const kit: MeshTable = parseMeshTable(kitBytes)
    const rows: SpikeRow[] = []
    for (const sample of samples) {
        const plain = expandChunk(parseChunkRecipe(sample.recipe, chunkSizeM), kit, {
            chunkSizeM,
            occlusion: false,
        })
        const geometry = encodeGeometry(plain).buffer
        const glb = encodeGlb(plain).buffer
        const times = { recipe: [0], geometry: [0], glb: [0], baked: [0] }
        for (const list of Object.values(times)) {
            list.length = 0
        }
        for (let round = 0; round < rounds; round++) {
            let t = performance.now()
            expandChunk(parseChunkRecipe(sample.recipe, chunkSizeM), kit, {
                chunkSizeM,
                occlusion: false,
            })
            times.recipe.push(performance.now() - t)
            t = performance.now()
            decodeGeometry(geometry)
            times.geometry.push(performance.now() - t)
            t = performance.now()
            // oxlint-disable-next-line no-await-in-loop -- a benchmark measures one thing at a time
            const count = await decodeGlb(glb)
            times.glb.push(performance.now() - t)
            if (count !== plain.vertexCount) {
                throw new Error('the GLB did not round-trip')
            }
            t = performance.now()
            expandChunk(parseChunkRecipe(sample.recipe, chunkSizeM), kit, { chunkSizeM })
            times.baked.push(performance.now() - t)
        }
        rows.push({
            sample: sample.name,
            vertices: plain.vertexCount,
            recipeBytes: sample.recipe.byteLength,
            geometryBytes: geometry.byteLength,
            glbBytes: glb.byteLength,
            recipeMs: median(times.recipe),
            geometryMs: median(times.geometry),
            glbMs: median(times.glb),
            recipeBakedMs: median(times.baked),
        })
    }
    return rows
}

/** The chunks the spike measures: the lightest, a typical one and the heaviest. */
export function pickSamples(liveBytes: readonly number[]): number[] {
    const order = liveBytes.map((_, i) => i).toSorted((a, b) => (liveBytes[a] ?? 0) - (liveBytes[b] ?? 0))
    return [order[0] ?? 0, order[Math.floor(order.length / 2)] ?? 0, order.at(-1) ?? 0]
}
