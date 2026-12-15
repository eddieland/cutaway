/**
 * Asset bake. Its products, both under apps/lab/public/baked/ (a build product, not
 * committed):
 *
 *   kit.bin, kit.json, kit.png   the CC0 kit's models as one mesh table, and its palette
 *   kit-lods.bin                 a LOD chain per kit model: a second mesh table, listed in kit.json
 *   crowd.bin, crowd.json, .png  one character, simplified, with its animation clips as a table of poses
 *   world.json, world-<hash>/    the streamed world: a manifest and one recipe per chunk
 *   hlod.json, hlod-<hash>/      the tile tree over that world: a stand-in per tile of every level
 *   textures.json, textures-<hash>/  large CC0 photographs as KTX2 files with full mip chains (D40), for E3.2
 *   meshlets.json, meshlets-<hash>/  E2.7's moon and its clusters at three sizes (tools/bake/src/meshlets.ts, D62)
 *   cut.json, cut-<hash>/            E2.8's island as a hierarchy of clusters, gzipped (tools/bake/src/cut.ts, D89)
 *   probes.json, probes-<hash>/      E5.4's light probes at three spacings (tools/bake/src/probes.ts, D69)
 *
 *   node tools/bake/src/bake.ts
 *
 * The binary layouts are in packages/core/src/baked.ts; why they look the way they do is
 * decision D20.
 */
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import {
    DISTRICTS,
    HLOD_LEVELS,
    WORLD,
    WORLD_KINDS,
    concatMeshTables,
    isTextureManifest,
    expandedSize,
    generateChunk,
    parseMeshTable,
    writeChunkRecipe,
    writeMeshTable,
} from '@cutaway/core'
import type { ChunkContent, HlodLevelManifest, HlodManifest, KitLodManifest, TextureManifest } from '@cutaway/core'

import { Palette } from './color.ts'
import { CROWD_CLIPS, CROWD_TRIANGLES, bakeCrowd } from './crowd.ts'
import { bakeCut } from './cut.ts'
import { loadFlatMesh } from './gltf.ts'
import { bakeRecipeTile, coarsen, meshTile, rasterizeWorld, standInColors } from './hlod.ts'
import type { BakedTile, HeightGrid, HlodSource } from './hlod.ts'
import { readJpeg } from './jpeg.ts'
import { writeKtx2 } from './ktx2.ts'
import { bakeLodChain } from './lod.ts'
import { bakeMeshlets } from './meshlets.ts'
import { readPng } from './png.ts'
import { bakeBounceProbes } from './probes.ts'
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
const palette = new Palette(await readPng(`${sourceDir}citybits_texture.png`))
const chains = meshes.map((mesh) => bakeLodChain(mesh, palette))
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
        // Sizes of the two files beside this one, so a loader can plan before either has arrived (E3.1).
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

// ----- The crowd: one rigged character, simplified, and its clips as a table of poses (D43) -----
const crowd = await bakeCrowd(
    `${root}assets/kaykit-skeletons/Skeleton_Minion.glb`,
    'KayKit Character Pack: Skeletons 1.0 (CC0), Skeleton_Minion',
    CROWD_CLIPS,
    CROWD_TRIANGLES,
)
await writeFile(`${outDir}crowd.bin`, crowd.bin)
await writeFile(`${outDir}crowd.png`, crowd.texture)
await writeFile(`${outDir}crowd.json`, JSON.stringify(crowd.manifest))
const made = crowd.manifest
console.log(
    `crowd: ${made.triangles} triangles (from ${made.sourceTriangles}), ${made.vertexCount} vertices, ` +
        `${made.bones} bones, ${made.clips.length} clips, ${made.frames} frames, ` +
        `${(crowd.bin.byteLength / 1024).toFixed(0)} kB`,
)
console.log(`       ${made.clips.map((clip) => `${clip.name} ${clip.frames}`).join(' | ')}`)

// ----- E2.7's moon, cut into clusters (D62) -----
const meshlets = await bakeMeshlets()
const staleMeshlets = (await readdir(outDir)).filter((entry) => entry.startsWith('meshlets-'))
await Promise.all(staleMeshlets.map((entry) => rm(`${outDir}${entry}`, { recursive: true })))
await mkdir(`${outDir}${meshlets.manifest.dir}`)
await Promise.all(
    [...meshlets.files].map(([name, bytes]) => writeFile(`${outDir}${meshlets.manifest.dir}${name}`, bytes)),
)
await writeFile(`${outDir}meshlets.json`, JSON.stringify(meshlets.manifest))
const clusterSizes = meshlets.manifest.sizes
    .map((size) => `of ${size.maxTriangles}: ${size.clusterCount}, ${(size.bytes / 1024).toFixed(0)} kB`)
    .join('; ')
console.log(`meshlets: a moon of ${meshlets.manifest.triangleCount} triangles; clusters ${clusterSizes}`)

// ----- E2.8's island: clusters in a hierarchy, every level in one gzipped file (D89) -----
const cut = await bakeCut()
const staleCut = (await readdir(outDir)).filter((entry) => entry.startsWith('cut-'))
await Promise.all(staleCut.map((entry) => rm(`${outDir}${entry}`, { recursive: true })))
await mkdir(`${outDir}${cut.manifest.dir}`)
await Promise.all([...cut.files].map(([name, bytes]) => writeFile(`${outDir}${cut.manifest.dir}${name}`, bytes)))
await writeFile(`${outDir}cut.json`, JSON.stringify(cut.manifest))
console.log(
    `cut: an island of ${cut.manifest.triangleCount} triangles; ${cut.manifest.clusterCount} clusters in ` +
        `${cut.manifest.levels.length} levels, ${(cut.manifest.bytes / 1024).toFixed(0)} kB, ` +
        `${(cut.manifest.wireBytes / 1024).toFixed(0)} kB gzipped; as a plain chain, ` +
        `${cut.manifest.chain.length} levels down to ${cut.manifest.chain.at(-1)?.triangles ?? 0} triangles`,
)

// ----- E5.4's light probes: gathered on the CPU, a grid per spacing (D69) -----
const probes = bakeBounceProbes(meshes, names, palette)
const staleProbes = (await readdir(outDir)).filter((entry) => entry.startsWith('probes-'))
await Promise.all(staleProbes.map((entry) => rm(`${outDir}${entry}`, { recursive: true })))
await mkdir(`${outDir}${probes.manifest.dir}`)
await Promise.all([...probes.files].map(([name, bytes]) => writeFile(`${outDir}${probes.manifest.dir}${name}`, bytes)))
await writeFile(`${outDir}probes.json`, JSON.stringify(probes.manifest))
console.log(
    `probes: ${probes.manifest.raysPerProbe} rays a probe, ${probes.manifest.passes} passes. ` +
        `Per spacing: probes (inside walls), rays cast, bake time, bytes`,
)
for (const grid of probes.manifest.grids) {
    console.log(
        `       ${grid.spacingM} m: ${grid.probes} (${grid.solid}), ${(grid.raysCast / 1e6).toFixed(2)} M rays, ` +
            `${grid.bakeMs} ms, ${(grid.bytes / 1024).toFixed(0)} kB`,
    )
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
const contents: (ChunkContent & { model: number[] })[] = []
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
        contents.push({ ...content, model })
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
const stale = (await readdir(outDir)).filter((entry) => entry.startsWith('world-') || entry.startsWith('hlod-'))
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

// ----- The tile tree: a stand-in for every tile of every level above the chunks -----
const source: HlodSource = {
    world: WORLD,
    chunk(cx, cz) {
        const content = contents[(((cz % n) + n) % n) * n + (((cx % n) + n) % n)]
        if (content === undefined) {
            throw new Error(`no chunk ${cx}, ${cz}`)
        }
        return content
    },
    chains,
    lods,
    table: concatMeshTables(kit, parseMeshTable(lodBytes.buffer)),
}
const colors = standInColors(chains, palette)
// One height grid for the finest mesh level, and each coarser one made from the one before.
let grid: HeightGrid | null = null
const treeHash = createHash('sha256')
const levelFiles: Uint8Array[][] = []
const levels: HlodLevelManifest[] = []
for (const [l, spec] of HLOD_LEVELS.entries()) {
    const tilesPerSide = n / spec.spanChunks
    if (spec.kind === 'chunk') {
        // Level 0 is the world's own chunks, where they already are.
        levelFiles.push([])
        levels.push({ ...spec, tilesPerSide, dir, wireBytes, liveBytes, triangles, errorM: wireBytes.map(() => 0) })
        continue
    }
    if (spec.kind === 'mesh') {
        grid = grid === null ? rasterizeWorld(source, spec.targetErrorM) : coarsen(grid)
    }
    const tiles: BakedTile[] = []
    for (let t = 0; t < tilesPerSide ** 2; t++) {
        const tx = t % tilesPerSide
        const tz = Math.floor(t / tilesPerSide)
        const tile =
            spec.kind === 'mesh' && grid !== null
                ? meshTile(grid, grid.size / tilesPerSide, tx, tz, colors)
                : bakeRecipeTile(source, spec, tx, tz)
        tiles.push(tile)
        treeHash.update(tile.bytes)
    }
    levelFiles.push(tiles.map((tile) => tile.bytes))
    levels.push({
        ...spec,
        tilesPerSide,
        dir: `level-${l}/`,
        wireBytes: tiles.map((tile) => tile.bytes.byteLength),
        liveBytes: tiles.map((tile) => tile.liveBytes),
        triangles: tiles.map((tile) => tile.triangles),
        errorM: tiles.map((tile) => Math.round(tile.errorM * 1e4) / 1e4),
    })
}
const treeDir = `hlod-${treeHash.digest('hex').slice(0, 8)}/`
for (const [l, level] of levels.entries()) {
    if (level.kind === 'chunk') {
        continue
    }
    const levelDir = `${treeDir}level-${l}/`
    // oxlint-disable-next-line no-await-in-loop -- five directories, one after another
    await mkdir(`${outDir}${levelDir}`, { recursive: true })
    const side = level.tilesPerSide
    // oxlint-disable-next-line no-await-in-loop -- as above
    await Promise.all(
        (levelFiles[l] ?? []).map((bytes, i) =>
            writeFile(`${outDir}${levelDir}${i % side}_${Math.floor(i / side)}.bin`, bytes),
        ),
    )
    levels[l] = { ...level, dir: levelDir }
}
const hlod: HlodManifest = { version: 1, chunkSizeM: WORLD.chunkSizeM, sizeChunks: n, levels }
const hlodText = JSON.stringify(hlod)
await writeFile(`${outDir}hlod.json`, hlodText)

console.log(
    `tree: ${levels.length} levels over the world, manifest ${kB(hlodText.length)}. ` +
        `Per level: tile size, tiles, kind, error (worst), triangles a tile (most), bytes on the wire, decoded`,
)
for (const [l, level] of levels.entries()) {
    const count = level.triangles.length
    console.log(
        `       level ${l}: ${level.spanChunks * WORLD.chunkSizeM} m, ${count} ${level.kind} tiles, ` +
            `${Math.max(...level.errorM).toFixed(2)} m, ` +
            `${Math.round(sum(level.triangles) / count)} (${Math.max(...level.triangles)}) triangles, ` +
            `${kB(sum(level.wireBytes))} (${kB(sum(level.wireBytes) / count)} each), ` +
            `${(sum(level.liveBytes) / 2 ** 20).toFixed(1)} MB (${kB(sum(level.liveBytes) / count)} each)`,
    )
}

// ----- Streamed textures: each CC0 photograph as a KTX2 file with its whole mip chain (D40) -----
// Encoding takes seconds a texture, so the output is kept, under a directory named after a hash of the sources
// and of this step's settings, and remade only when either changes.
const textureSourceDir = `${root}assets/polyhaven-textures/`
const textureNames = (await readdir(textureSourceDir))
    .filter((file) => file.endsWith('_diff_2k.jpg'))
    .map((file) => file.slice(0, -'_diff_2k.jpg'.length))
    .toSorted()
const textureHash = createHash('sha256').update('ktx2 rgba8 srgb, box mips, zstd 9, v1')
const textureSources = await Promise.all(textureNames.map((name) => readFile(`${textureSourceDir}${name}_diff_2k.jpg`)))
for (const bytes of textureSources) {
    textureHash.update(bytes)
}
const textureDir = `textures-${textureHash.digest('hex').slice(0, 8)}/`
const staleTextures = (await readdir(outDir)).filter(
    (entry) => entry.startsWith('textures-') && `${entry}/` !== textureDir,
)
await Promise.all(staleTextures.map((entry) => rm(`${outDir}${entry}`, { recursive: true })))
const textureManifestPath = `${outDir}${textureDir}textures.json`
const kept: unknown = await readFile(textureManifestPath, 'utf8').then(JSON.parse, () => null)
let textureManifest: TextureManifest
if (isTextureManifest(kept)) {
    textureManifest = kept
    console.log(`textures: ${textureNames.length} KTX2 files unchanged, in ${textureDir}`)
} else {
    await mkdir(`${outDir}${textureDir}`, { recursive: true })
    const started = process.hrtime.bigint()
    const textures: TextureManifest['textures'][number][] = []
    for (const [i, name] of textureNames.entries()) {
        // oxlint-disable-next-line no-await-in-loop -- one at a time: each holds about 100 MB while it is made
        const baked = writeKtx2(await readJpeg(`${textureSourceDir}${name}_diff_2k.jpg`))
        // oxlint-disable-next-line no-await-in-loop -- as above
        await writeFile(`${outDir}${textureDir}${name}.ktx2`, baked.bytes)
        textures.push({
            name,
            file: `${name}.ktx2`,
            bytes: baked.bytes.byteLength,
            sourceBytes: textureSources[i]?.byteLength ?? 0,
            width: baked.levels[0]?.width ?? 0,
        })
        const sizes = baked.levels.map((level) => `${level.width} ${kB(level.wireBytes)}`)
        console.log(`       ${name.padEnd(28)} ${kB(baked.bytes.byteLength)}: ${sizes.slice(0, 4).join(' | ')} ...`)
    }
    textureManifest = {
        version: 1,
        source: 'Poly Haven (CC0), see assets/polyhaven-textures/README.md',
        dir: textureDir,
        textures,
    }
    await writeFile(textureManifestPath, JSON.stringify(textureManifest))
    const seconds = Number(process.hrtime.bigint() - started) / 1e9
    console.log(`textures: ${textures.length} KTX2 files made in ${seconds.toFixed(1)} s, in ${textureDir}`)
}
await writeFile(`${outDir}textures.json`, JSON.stringify(textureManifest))
const wire = sum(textureManifest.textures.map((texture) => texture.bytes))
const jpegBytes = sum(textureManifest.textures.map((texture) => texture.sourceBytes))
console.log(
    `          ${(wire / 2 ** 20).toFixed(1)} MB of KTX2 from ${(jpegBytes / 2 ** 20).toFixed(1)} MB of JPEG; ` +
        `each is ${(((4 / 3) * 4 * 2048 * 2048) / 2 ** 20).toFixed(1)} MB once decompressed with every level`,
)
