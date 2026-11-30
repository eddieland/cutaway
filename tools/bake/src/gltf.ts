import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

/**
 * A deliberately small glTF reader: static triangle meshes with positions, normals and one
 * UV set, flattened through the node hierarchy into a single mesh. That is all the art kit
 * uses. Anything else is an error, so a new asset cannot be silently mis-baked.
 */
export interface FlatMesh {
    /** Interleaved per vertex: position xyz, normal xyz, uv. */
    readonly vertices: Float32Array
    readonly indices: Uint32Array
    readonly min: [number, number, number]
    readonly max: [number, number, number]
}

interface GltfAccessor {
    bufferView: number
    byteOffset?: number
    componentType: number
    count: number
    type: string
}
interface GltfBufferView {
    buffer: number
    byteOffset?: number
    byteStride?: number
}
interface GltfPrimitive {
    attributes: Record<string, number>
    indices?: number
    mode?: number
}
interface GltfNode {
    mesh?: number
    children?: number[]
    matrix?: number[]
    translation?: number[]
    rotation?: number[]
    scale?: number[]
}
interface Gltf {
    accessors: GltfAccessor[]
    bufferViews: GltfBufferView[]
    buffers: { uri: string }[]
    meshes: { primitives: GltfPrimitive[] }[]
    nodes: GltfNode[]
    scenes: { nodes: number[] }[]
    scene?: number
}

const GLTF_ARRAYS = ['accessors', 'bufferViews', 'buffers', 'meshes', 'nodes', 'scenes']

/** Whether a parsed file has the arrays the bake reads. Their contents are checked as they are read. */
function isGltf(value: unknown): value is Gltf {
    return (
        typeof value === 'object' &&
        value !== null &&
        GLTF_ARRAYS.every((key) => Array.isArray(Reflect.get(value, key)))
    )
}

const COMPONENTS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }
const FLOAT = 5126
const UNSIGNED_SHORT = 5123
const UNSIGNED_INT = 5125

type Mat = number[]

const IDENTITY: Mat = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

function multiply(a: Mat, b: Mat): Mat {
    const out = Array.from({ length: 16 }, () => 0)
    for (let c = 0; c < 4; c++) {
        for (let r = 0; r < 4; r++) {
            let sum = 0
            for (let k = 0; k < 4; k++) {
                sum += (a[k * 4 + r] ?? 0) * (b[c * 4 + k] ?? 0)
            }
            out[c * 4 + r] = sum
        }
    }
    return out
}

function localMatrix(node: GltfNode): Mat {
    if (node.matrix !== undefined) {
        return node.matrix
    }
    const [tx = 0, ty = 0, tz = 0] = node.translation ?? []
    const [qx = 0, qy = 0, qz = 0, qw = 1] = node.rotation ?? []
    const [sx = 1, sy = 1, sz = 1] = node.scale ?? []
    return [
        (1 - 2 * (qy * qy + qz * qz)) * sx,
        2 * (qx * qy + qz * qw) * sx,
        2 * (qx * qz - qy * qw) * sx,
        0,
        2 * (qx * qy - qz * qw) * sy,
        (1 - 2 * (qx * qx + qz * qz)) * sy,
        2 * (qy * qz + qx * qw) * sy,
        0,
        2 * (qx * qz + qy * qw) * sz,
        2 * (qy * qz - qx * qw) * sz,
        (1 - 2 * (qx * qx + qy * qy)) * sz,
        0,
        tx,
        ty,
        tz,
        1,
    ]
}

export async function loadFlatMesh(path: string): Promise<FlatMesh> {
    const gltf: unknown = JSON.parse(await readFile(path, 'utf8'))
    if (!isGltf(gltf)) {
        throw new Error(`${path}: not a glTF file with meshes`)
    }
    const buffers = await Promise.all(gltf.buffers.map((buffer) => readFile(join(dirname(path), buffer.uri))))

    const read = (accessorIndex: number, expectType: string): number[][] => {
        const accessor = gltf.accessors[accessorIndex]
        const view = gltf.bufferViews[accessor?.bufferView ?? -1]
        const data = buffers[view?.buffer ?? -1]
        if (accessor === undefined || view === undefined || data === undefined) {
            throw new Error(`${path}: accessor ${accessorIndex} is incomplete`)
        }
        if (accessor.type !== expectType) {
            throw new Error(`${path}: expected ${expectType}`)
        }
        const size = COMPONENTS[accessor.type] ?? 0
        const bytes = accessor.componentType === FLOAT || accessor.componentType === UNSIGNED_INT ? 4 : 2
        const stride = view.byteStride ?? size * bytes
        const base = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0)
        const rows: number[][] = []
        for (let i = 0; i < accessor.count; i++) {
            const row: number[] = []
            for (let c = 0; c < size; c++) {
                const at = base + i * stride + c * bytes
                if (accessor.componentType === FLOAT) {
                    row.push(data.readFloatLE(at))
                } else if (accessor.componentType === UNSIGNED_INT) {
                    row.push(data.readUInt32LE(at))
                } else if (accessor.componentType === UNSIGNED_SHORT) {
                    row.push(data.readUInt16LE(at))
                } else {
                    throw new Error(`${path}: component type ${accessor.componentType}`)
                }
            }
            rows.push(row)
        }
        return rows
    }

    const vertices: number[] = []
    const indices: number[] = []
    const min: [number, number, number] = [Infinity, Infinity, Infinity]
    const max: [number, number, number] = [-Infinity, -Infinity, -Infinity]

    const visit = (nodeIndex: number, parent: Mat): void => {
        const node = gltf.nodes[nodeIndex]
        if (node === undefined) {
            return
        }
        const world = multiply(parent, localMatrix(node))
        const mesh = node.mesh === undefined ? undefined : gltf.meshes[node.mesh]
        for (const primitive of mesh?.primitives ?? []) {
            if ((primitive.mode ?? 4) !== 4) {
                throw new Error(`${path}: only triangle lists`)
            }
            const { POSITION, NORMAL, TEXCOORD_0 } = primitive.attributes
            if (POSITION === undefined || NORMAL === undefined || TEXCOORD_0 === undefined) {
                throw new Error(`${path}: needs POSITION, NORMAL and TEXCOORD_0`)
            }
            const positions = read(POSITION, 'VEC3')
            const normals = read(NORMAL, 'VEC3')
            const uvs = read(TEXCOORD_0, 'VEC2')
            const firstVertex = vertices.length / 8
            for (let i = 0; i < positions.length; i++) {
                const [px = 0, py = 0, pz = 0] = positions[i] ?? []
                const [nx = 0, ny = 0, nz = 0] = normals[i] ?? []
                const [u = 0, v = 0] = uvs[i] ?? []
                const m = world
                const x = (m[0] ?? 0) * px + (m[4] ?? 0) * py + (m[8] ?? 0) * pz + (m[12] ?? 0)
                const y = (m[1] ?? 0) * px + (m[5] ?? 0) * py + (m[9] ?? 0) * pz + (m[13] ?? 0)
                const z = (m[2] ?? 0) * px + (m[6] ?? 0) * py + (m[10] ?? 0) * pz + (m[14] ?? 0)
                // The kit only uses rotation and uniform scale, so the upper 3x3 is fine for normals.
                let wx = (m[0] ?? 0) * nx + (m[4] ?? 0) * ny + (m[8] ?? 0) * nz
                let wy = (m[1] ?? 0) * nx + (m[5] ?? 0) * ny + (m[9] ?? 0) * nz
                let wz = (m[2] ?? 0) * nx + (m[6] ?? 0) * ny + (m[10] ?? 0) * nz
                const length = Math.hypot(wx, wy, wz) || 1
                wx /= length
                wy /= length
                wz /= length
                vertices.push(x, y, z, wx, wy, wz, u, v)
                min[0] = Math.min(min[0], x)
                min[1] = Math.min(min[1], y)
                min[2] = Math.min(min[2], z)
                max[0] = Math.max(max[0], x)
                max[1] = Math.max(max[1], y)
                max[2] = Math.max(max[2], z)
            }
            if (primitive.indices === undefined) {
                for (let i = 0; i < positions.length; i++) {
                    indices.push(firstVertex + i)
                }
            } else {
                for (const [index = 0] of read(primitive.indices, 'SCALAR')) {
                    indices.push(firstVertex + index)
                }
            }
        }
        for (const child of node.children ?? []) {
            visit(child, world)
        }
    }

    for (const root of gltf.scenes[gltf.scene ?? 0]?.nodes ?? []) {
        visit(root, IDENTITY)
    }
    if (indices.length === 0) {
        throw new Error(`${path}: no triangles`)
    }
    return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices), min, max }
}
