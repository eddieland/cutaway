/**
 * Asset bake, first version. Packs the CC0 kit's glTF models into one binary file plus a
 * manifest, so the browser makes two requests instead of forty and needs no glTF loader.
 *
 *   node tools/bake/src/bake.ts
 *
 * Output goes to apps/lab/public/baked/, which is a build product and is not committed.
 * Layout of kit.bin: all vertices (float32 x 8: position, normal, uv), then all indices
 * (uint16, relative to the model's first vertex).
 */
import { copyFile, mkdir, readdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { loadFlatMesh } from './gltf.ts'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const sourceDir = `${root}assets/kaykit-city-builder-bits/`
const outDir = `${root}apps/lab/public/baked/`

const names = (await readdir(sourceDir))
    .filter((file) => file.endsWith('.gltf'))
    .map((file) => file.slice(0, -'.gltf'.length))
    .toSorted()

const round = (n: number): number => Number(n.toFixed(4))
const vertexBlocks: Float32Array[] = []
const indexBlocks: Uint16Array[] = []
const models = []
let vertexStart = 0
let indexStart = 0

const meshes = await Promise.all(names.map((name) => loadFlatMesh(`${sourceDir}${name}.gltf`)))
for (const [i, mesh] of meshes.entries()) {
    const name = names[i] ?? ''
    const vertexCount = mesh.vertices.length / 8
    if (vertexCount > 65535) {
        throw new Error(`${name}: too many vertices for uint16 indices`)
    }
    vertexBlocks.push(mesh.vertices)
    indexBlocks.push(Uint16Array.from(mesh.indices))
    models.push({
        name,
        vertexStart,
        vertexCount,
        indexStart,
        indexCount: mesh.indices.length,
        min: mesh.min.map(round),
        max: mesh.max.map(round),
    })
    vertexStart += vertexCount
    indexStart += mesh.indices.length
}

const vertexBytes = vertexStart * 8 * 4
const bin = new Uint8Array(vertexBytes + indexStart * 2)
let at = 0
for (const block of vertexBlocks) {
    bin.set(new Uint8Array(block.buffer, block.byteOffset, block.byteLength), at)
    at += block.byteLength
}
for (const block of indexBlocks) {
    bin.set(new Uint8Array(block.buffer, block.byteOffset, block.byteLength), at)
    at += block.byteLength
}

const manifest = {
    source: 'KayKit City Builder Bits 1.0 (CC0)',
    vertexCount: vertexStart,
    indexCount: indexStart,
    texture: 'kit.png',
    models,
}

await mkdir(outDir, { recursive: true })
await writeFile(`${outDir}kit.bin`, bin)
await writeFile(`${outDir}kit.json`, JSON.stringify(manifest))
await copyFile(`${sourceDir}citybits_texture.png`, `${outDir}kit.png`)
console.log(`baked ${models.length} models, ${indexStart / 3} triangles, ${(bin.byteLength / 1024).toFixed(0)} kB`)
