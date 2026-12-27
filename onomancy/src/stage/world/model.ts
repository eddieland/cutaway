import type { Mold, Stuff } from './mold.ts'
import { STUFF, ink } from './mold.ts'

/** One object of a model file, ready for `Mold.part`. */
export interface ModelPart {
    name: string
    /** The first word of the object's name in Blender: `cloth_seat` is cloth. */
    stuff: Stuff
    points: number[]
    index: number[]
    /** The material of each corner, by name. */
    materials: string[]
}

interface Accessor {
    bufferView?: number
    byteOffset?: number
    componentType: number
    count: number
    type: string
    sparse?: unknown
}
interface Gltf {
    nodes?: { name?: string; mesh?: number }[]
    meshes?: {
        primitives: {
            attributes: Record<string, number>
            indices?: number
            material?: number
            mode?: number
            targets?: unknown
        }[]
    }[]
    materials?: { name?: string }[]
    accessors?: Accessor[]
    bufferViews?: { byteOffset?: number; byteStride?: number }[]
}

const GLTF = 0x46546c67
const JSON_CHUNK = 0x4e4f534a
/** What our export never writes. The ranch would draw a file that has one of these wrong, and report nothing. */
const REFUSED = ['extensionsUsed', 'extensionsRequired', 'images', 'textures', 'skins', 'animations'] as const
const MOVED = ['matrix', 'translation', 'rotation', 'scale', 'children'] as const

const isStuff = (word: string): word is Stuff => Object.hasOwn(STUFF, word)

/**
 * Reads a model that a script in `tools/models` made. `url` is what `./x.glb?url&inline` gives: the file itself, as
 * text in the code. three has a loader, but it answers later, and `createHollow` does not wait. This one
 * reads only what those scripts write: positions, triangles, and names. It throws on a file that holds more.
 */
export function readModel(url: string): ModelPart[] {
    const [head, text] = url.split(',')
    if (!head.endsWith(';base64') || !text) {
        throw new Error('model: import the file with ?url&inline')
    }
    const { buffer } = Uint8Array.from(atob(text), (c) => c.codePointAt(0) ?? 0)
    const view = new DataView(buffer)
    if (buffer.byteLength < 20 || view.getUint32(0, true) !== GLTF || view.getUint32(8, true) !== buffer.byteLength) {
        throw new Error('model: not a whole .glb file')
    }
    const jsonBytes = view.getUint32(12, true)
    if (view.getUint32(16, true) !== JSON_CHUNK) {
        throw new Error('model: the first chunk is not JSON')
    }
    const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonBytes))) as Gltf
    const refused = REFUSED.find((key) => key in gltf)
    if (refused) {
        throw new Error(`model: has ${refused}`)
    }
    // The numbers come after the JSON and the eight bytes that start their own chunk.
    const start = 20 + jsonBytes + 8
    const numbers = (at: number | undefined, type: string): Float32Array | Uint16Array | Uint32Array => {
        const accessor = gltf.accessors?.[at ?? -1]
        const from = gltf.bufferViews?.[accessor?.bufferView ?? -1]
        const Kind = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[accessor?.componentType ?? 0]
        if (
            !accessor ||
            !from ||
            !Kind ||
            accessor.type !== type ||
            accessor.sparse !== undefined ||
            from.byteStride !== undefined
        ) {
            throw new Error(`model: accessor ${at} is not a plain list of ${type}`)
        }
        const length = accessor.count * (type === 'VEC3' ? 3 : 1)
        return new Kind(buffer, start + (from.byteOffset ?? 0) + (accessor.byteOffset ?? 0), length)
    }
    const { nodes = [] } = gltf
    if (nodes.length === 0) {
        throw new Error('model: has no object')
    }
    return nodes.map((node) => {
        const name = node.name ?? ''
        const [stuff] = name.split('_')
        const mesh = gltf.meshes?.[node.mesh ?? -1]
        if (!mesh || MOVED.some((key) => key in node)) {
            throw new Error(`model: ${name} is not a mesh with its place applied`)
        }
        if (!isStuff(stuff)) {
            throw new Error(`model: the name ${name} does not start with a stuff`)
        }
        const part: ModelPart = { name, stuff, points: [], index: [], materials: [] }
        for (const { attributes, indices, material, mode, targets } of mesh.primitives) {
            const ofMaterial = gltf.materials?.[material ?? -1]?.name
            if (!ofMaterial || (mode ?? 4) !== 4 || targets !== undefined) {
                throw new Error(`model: ${name} is not plain triangles in a named material`)
            }
            const extra = Object.keys(attributes).find((key) => key !== 'POSITION')
            if (extra) {
                throw new Error(`model: ${name} has ${extra}`)
            }
            const base = part.points.length / 3
            for (const value of numbers(attributes['POSITION'], 'VEC3')) {
                part.points.push(value)
            }
            for (const corner of numbers(indices, 'SCALAR')) {
                part.index.push(base + corner)
            }
            while (part.materials.length < part.points.length / 3) {
                part.materials.push(ofMaterial)
            }
        }
        return part
    })
}

/** Adds a model where the mold is now. `colors` has one for each material of the model, and no other. */
export function place(mold: Mold, model: readonly ModelPart[], colors: Readonly<Record<string, string>>): void {
    const used = new Set(model.flatMap((part) => part.materials))
    const odd = [...used, ...Object.keys(colors)].find((name) => !used.has(name) || !Object.hasOwn(colors, name))
    if (odd !== undefined) {
        throw new Error(`model: ${odd} is not both a material and a color`)
    }
    for (const { stuff, points, index, materials } of model) {
        const uv: number[] = []
        for (let i = 0; i < points.length; i += 3) {
            // The grain runs up. That suits a leg and a cloth alike.
            uv.push(points[i + 1], points[i] + points[i + 2])
        }
        const inks = materials.map((name) => ink(colors[name]))
        mold.part(points, index, uv, (i) => inks[i], { stuff })
    }
}
