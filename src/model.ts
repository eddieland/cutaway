import { BufferAttribute, BufferGeometry } from 'three'

// Compact Blender output. Each vertex is a position, three signed normal
// components and the occlusion-baked pigment. Triangles follow the last vertex.
export async function model(url: URL) {
    const response = await fetch(url)
    if (!response.ok) {
        throw new Error(response.statusText)
    }
    const bytes = await response.arrayBuffer()
    const data = new DataView(bytes)
    const count = data.getUint32(0, true)
    const faces = data.getUint32(4, true)
    const positions = new Float32Array(count * 3)
    const normals = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    let offset = 8
    for (let i = 0; i < count; i++) {
        for (let k = 0; k < 3; k++) {
            positions[i * 3 + k] = data.getFloat32(offset + 4 * k, true)
            normals[i * 3 + k] = data.getInt16(offset + 12 + 2 * k, true) / 32767
            colors[i * 3 + k] = data.getUint8(offset + 18 + k) / 255
        }
        offset += 22
    }
    const mesh = new BufferGeometry()
    mesh.setAttribute('position', new BufferAttribute(positions, 3))
    mesh.setAttribute('normal', new BufferAttribute(normals, 3))
    mesh.setAttribute('pigment', new BufferAttribute(colors, 3))
    mesh.setIndex(new BufferAttribute(new Uint32Array(bytes.slice(offset), 0, faces * 3), 1))
    return mesh
}
