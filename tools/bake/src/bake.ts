/**
 * Asset bake. Two products, both under apps/lab/public/baked/ (a build product, not
 * committed):
 *
 *   kit.bin, kit.json, kit.png   the CC0 kit's models as one mesh table, and its palette
 *   kit-lods.bin                 a LOD chain per kit model: a second mesh table, listed in kit.json
 *   world.json, world-<hash>/    the streamed world: a manifest and one recipe per chunk
 *
 *   node tools/bake/src/bake.ts
 *
 * The binary layouts are in packages/core/src/baked.ts; why they look the way they do is
 * decision D20.
 */
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import {
    DISTRICTS,
    WORLD,
    WORLD_KINDS,
    expandedSize,
    generateChunk,
    parseMeshTable,
    writeChunkRecipe,
    writeMeshTable,
} from '@cutaway/core'
import type { KitLodManifest } from '@cutaway/core'

import { loadFlatMesh } from './gltf.ts'
import { bakeLodChain } from './lod.ts'
import { simplifierReady } from './simplify.ts'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const sourceDir = `${root}assets/kaykit-city-builder-bits/`
const outDir = `${root}apps/lab/public/baked/`
await mkdir(outDir, { recursive: true })

// ----- The art kit -----
const names = (await readdir(sourceDir))
    .filter((file) => file.endsWith('.gltf'))
    .map((file) => file.slice(0, -'.gltf'.length))
    .toSorted()
const meshes = await Promise.all(names.map((name) => loadFlatMesh(`${sourceDir}${name}.gltf`)))
const kitBytes = writeMeshTable(meshes)
const kit = parseMeshTable(kitBytes.buffer)
await writeFile(`${outDir}kit.bin`, kitBytes)

// ----- LOD chains: every level below the original, in a mesh table of their own -----
await simplifierReady()
const chains = meshes.map((mesh) => bakeLodChain(mesh))
const lodMeshes = chains.flatMap((chain) => chain.slice(1).map((level) => level.mesh))
const lodBytes = writeMeshTable(lodMeshes)
await writeFile(`${outDir}kit-lods.bin`, lodBytes)
let lodEntry = 0
const lods: KitLodManifest = {
    file: 'kit-lods.bin',
    bytes: lodBytes.byteLength,
    models: chains.map((chain) => {
        const first = lodEntry
        lodEntry += chain.length - 1
        return {
            first,
            levels: chain.slice(1).map(({ triangles, errorM, bytes }) => ({
                triangles,
                errorM: Math.round(errorM * 1e4) / 1e4,
                bytes,
            })),
        }
    }),
}
await writeFile(
    `${outDir}kit.json`,
    JSON.stringify({
        source: 'KayKit City Builder Bits 1.0 (CC0)',
        texture: 'kit.png',
        models: names,
        lods,
        // Sizes of the two files beside this one, so a loader can plan before either has arrived (E10).
        bytes: { bin: kitBytes.byteLength, texture: (await stat(`${sourceDir}citybits_texture.png`)).size },
    }),
)
await copyFile(`${sourceDir}citybits_texture.png`, `${outDir}kit.png`)
console.log(
    `kit: ${names.length} models, ${kit.indices.length / 3} triangles, ${(kitBytes.byteLength / 1024).toFixed(0)} kB`,
)
console.log(
    `lods: ${lodMeshes.length} levels below the originals, ` +
        `${lodMeshes.reduce((sum, mesh) => sum + mesh.indices.length / 3, 0)} triangles, ` +
        `${(lodBytes.byteLength / 1024).toFixed(0)} kB. Per level: triangles, error in model units, bytes`,
)
for (const [m, chain] of chains.entries()) {
    const cells = chain.map(
        (level) => `${level.triangles} ${level.errorM.toFixed(3)} ${(level.bytes / 1024).toFixed(1)}k`,
    )
    console.log(`       ${(names[m] ?? '').replace('_withoutBase', '').padEnd(12)} ${cells.join(' | ')}`)
}

// ----- The world -----
const modelOfKind = WORLD_KINDS.map((kind) => {
    const index = names.indexOf(kind)
    if (index === -1) {
        throw new Error(`The kit has no model "${kind}"`)
    }
    return index
})
const n = WORLD.sizeChunks
const files: Uint8Array[] = []
const wireBytes: number[] = []
const liveBytes: number[] = []
const triangles: number[] = []
const district: number[] = []
const hash = createHash('sha256')
for (let cz = 0; cz < n; cz++) {
    for (let cx = 0; cx < n; cx++) {
        const content = generateChunk(WORLD, cx, cz)
        const model = content.kind.map((kind) => modelOfKind[kind] ?? 0)
        const bytes = writeChunkRecipe({ ...content, cx, cz, model }, WORLD.chunkSizeM)
        const size = expandedSize({ count: content.count, model }, kit)
        files.push(bytes)
        hash.update(bytes)
        wireBytes.push(bytes.byteLength)
        liveBytes.push(size.bytes)
        triangles.push(size.indices / 3)
        district.push(content.district)
    }
}
// One directory name for the whole world's content: its files can be cached forever.
const dir = `world-${hash.digest('hex').slice(0, 8)}/`
const stale = (await readdir(outDir)).filter((entry) => entry.startsWith('world-'))
await Promise.all(stale.map((entry) => rm(`${outDir}${entry}`, { recursive: true })))
await mkdir(`${outDir}${dir}`)
await Promise.all(files.map((bytes, i) => writeFile(`${outDir}${dir}${i % n}_${Math.floor(i / n)}.bin`, bytes)))
const manifest = {
    version: 1,
    seed: WORLD.seed,
    sizeChunks: n,
    chunkSizeM: WORLD.chunkSizeM,
    dir,
    districts: DISTRICTS,
    /** Row by row: index = cz * sizeChunks + cx. */
    wireBytes,
    liveBytes,
    triangles,
    district,
}
const manifestText = JSON.stringify(manifest)
await writeFile(`${outDir}world.json`, manifestText)

const sum = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0)
const kB = (bytes: number): string => `${(bytes / 1024).toFixed(1)} kB`
console.log(
    `world: ${files.length} chunks, ${kB(sum(wireBytes))} of recipes ` +
        `(${kB(sum(wireBytes) / files.length)} each, largest ${kB(Math.max(...wireBytes))}), ` +
        `manifest ${kB(manifestText.length)}`,
)
console.log(
    `       expands to ${(sum(liveBytes) / 2 ** 20).toFixed(0)} MB and ` +
        `${(sum(triangles) / 1e6).toFixed(1)} M triangles; a chunk averages ` +
        `${kB(sum(liveBytes) / files.length)}, ${Math.round(sum(triangles) / files.length)} triangles ` +
        `(largest ${kB(Math.max(...liveBytes))}, ${Math.max(...triangles)} triangles)`,
)
for (const [d, name] of DISTRICTS.entries()) {
    const mine = triangles.filter((_, i) => district[i] === d)
    console.log(`       ${name}: ${mine.length} chunks, ${Math.round(sum(mine) / mine.length)} triangles each`)
}
