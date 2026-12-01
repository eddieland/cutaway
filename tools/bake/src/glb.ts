import { readFile } from 'node:fs/promises'

/**
 * A reader for the one rigged character the crowd is baked from: a binary glTF (.glb) with skinned meshes, a
 * skeleton, and animation clips. It reads what that needs and no more. `gltf.ts` beside it reads the static
 * kit.
 */
export interface GlbNode {
    readonly name?: string
    readonly mesh?: number
    readonly skin?: number
    readonly children?: number[]
    readonly translation?: number[]
    readonly rotation?: number[]
    readonly scale?: number[]
}
interface GlbAccessor {
    readonly bufferView: number
    readonly byteOffset?: number
    readonly componentType: number
    readonly count: number
    readonly type: string
    readonly normalized?: boolean
}
interface GlbBufferView {
    readonly byteOffset?: number
    readonly byteLength: number
    readonly byteStride?: number
}
export interface GlbChannel {
    readonly sampler: number
    readonly target: { readonly node: number; readonly path: string }
}
export interface GlbAnimation {
    readonly name: string
    readonly channels: GlbChannel[]
    readonly samplers: { readonly input: number; readonly output: number; readonly interpolation?: string }[]
}
interface GlbJson {
    readonly accessors: GlbAccessor[]
    readonly bufferViews: GlbBufferView[]
    readonly meshes: {
        readonly primitives: { readonly attributes: Record<string, number>; readonly indices?: number }[]
    }[]
    readonly nodes: GlbNode[]
    readonly scenes: { readonly nodes: number[] }[]
    readonly skins: { readonly joints: number[]; readonly inverseBindMatrices: number }[]
    readonly animations: GlbAnimation[]
    readonly images: { readonly bufferView: number; readonly mimeType: string }[]
}

const KEYS = ['accessors', 'bufferViews', 'meshes', 'nodes', 'scenes', 'skins', 'animations', 'images']

function isGlbJson(value: unknown): value is GlbJson {
    return typeof value === 'object' && value !== null && KEYS.every((key) => Array.isArray(Reflect.get(value, key)))
}

const COMPONENTS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }
const BYTES: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }

export interface Glb {
    readonly json: GlbJson
    /** An accessor's values, flat: `count * components` numbers. Normalized integers come back as fractions. */
    read: (accessor: number) => Float64Array
    /** The bytes of an image stored in the file. */
    image: (index: number) => Uint8Array
}

export async function loadGlb(path: string): Promise<Glb> {
    const file = await readFile(path)
    if (file.readUInt32LE(0) !== 0x46_54_6c_67) {
        throw new Error(`${path}: not a binary glTF file`)
    }
    const jsonBytes = file.readUInt32LE(12)
    const json: unknown = JSON.parse(file.subarray(20, 20 + jsonBytes).toString('utf8'))
    if (!isGlbJson(json)) {
        throw new Error(`${path}: not a rigged, animated glTF`)
    }
    // The binary chunk follows the JSON chunk: eight bytes of header, then the data.
    const binary = file.subarray(20 + jsonBytes + 8)

    const read = (index: number): Float64Array => {
        const accessor = json.accessors[index]
        const view = json.bufferViews[accessor?.bufferView ?? -1]
        if (accessor === undefined || view === undefined) {
            throw new Error(`${path}: accessor ${index} is incomplete`)
        }
        const size = COMPONENTS[accessor.type] ?? 0
        const bytes = BYTES[accessor.componentType] ?? 0
        const stride = view.byteStride ?? size * bytes
        const base = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0)
        const out = new Float64Array(accessor.count * size)
        for (let i = 0; i < accessor.count; i++) {
            for (let c = 0; c < size; c++) {
                const at = base + i * stride + c * bytes
                let value: number
                switch (accessor.componentType) {
                    case 5126: {
                        value = binary.readFloatLE(at)
                        break
                    }
                    case 5125: {
                        value = binary.readUInt32LE(at)
                        break
                    }
                    case 5123: {
                        value = binary.readUInt16LE(at) / (accessor.normalized === true ? 65_535 : 1)
                        break
                    }
                    case 5121: {
                        value = binary.readUInt8(at) / (accessor.normalized === true ? 255 : 1)
                        break
                    }
                    default: {
                        throw new Error(`${path}: component type ${accessor.componentType}`)
                    }
                }
                out[i * size + c] = value
            }
        }
        return out
    }

    const image = (index: number): Uint8Array => {
        const view = json.bufferViews[json.images[index]?.bufferView ?? -1]
        if (view === undefined) {
            throw new Error(`${path}: no image ${index}`)
        }
        return binary.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength)
    }

    return { json, read, image }
}
