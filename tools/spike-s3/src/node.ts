/** Spike S3 on this machine: `node tools/spike-s3/src/node.ts` (after `npm run bake`). */
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

import { parseChunkRecipe, parseMeshTable } from '@cutaway/core'
import { expandChunk } from '@cutaway/stream'

import { encodeGeometry, encodeGlb, pickSamples, runSpike } from './formats.ts'
import type { SpikeSample } from './formats.ts'

const baked = fileURLToPath(new URL('../../../apps/lab/public/baked/', import.meta.url))
// oxlint-disable-next-line typescript/no-unsafe-assignment -- a spike reading the manifest this repository's own bake wrote
const manifest: { dir: string; sizeChunks: number; chunkSizeM: number; liveBytes: number[] } = JSON.parse(
    await readFile(`${baked}world.json`, 'utf8'),
)
const kitFile = await readFile(`${baked}kit.bin`)
const kitBytes = kitFile.buffer.slice(kitFile.byteOffset, kitFile.byteOffset + kitFile.byteLength)
const names = ['lightest', 'median', 'heaviest']
const samples: SpikeSample[] = await Promise.all(
    pickSamples(manifest.liveBytes).map(async (index, i) => {
        const n = manifest.sizeChunks
        const file = await readFile(`${baked}${manifest.dir}${index % n}_${Math.floor(index / n)}.bin`)
        return {
            name: names[i] ?? '',
            recipe: file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
        }
    }),
)

const rows = await runSpike(kitBytes, samples, manifest.chunkSizeM, 50)
const kit = parseMeshTable(kitBytes)
console.table(
    rows.map((row, i) => {
        const sample = samples[i]
        if (sample === undefined) {
            return row
        }
        const plain = expandChunk(parseChunkRecipe(sample.recipe, manifest.chunkSizeM), kit, {
            chunkSizeM: manifest.chunkSizeM,
            occlusion: false,
        })
        return {
            sample: row.sample,
            vertices: row.vertices,
            'recipe B': row.recipeBytes,
            'geometry B': row.geometryBytes,
            'glb B': row.glbBytes,
            'recipe gz': gzipSync(new Uint8Array(sample.recipe)).byteLength,
            'geometry gz': gzipSync(encodeGeometry(plain)).byteLength,
            'glb gz': gzipSync(encodeGlb(plain)).byteLength,
            'recipe ms': row.recipeMs.toFixed(3),
            'geometry ms': row.geometryMs.toFixed(3),
            'glb ms': row.glbMs.toFixed(3),
            'recipe + AO ms': row.recipeBakedMs.toFixed(2),
        }
    }),
)
