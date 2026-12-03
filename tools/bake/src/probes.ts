/**
 * The light bake for E33 Bounce: gather light at a grid of probes, on the CPU, ahead of time.
 *
 * Everything that decides the answer is in `packages/core`: the town (`bounce-town.ts`), the rays
 * (`box-tracer.ts`), what a probe sees along them (`probe-gather.ts`) and the file (`probe-file.ts`). This step
 * supplies the one thing only the bake has, the colour of each kit model averaged over its surface from the palette,
 * and runs the gather for every probe of every spacing.
 */
import { createHash } from 'node:crypto'

import {
    BOUNCE_LIGHT,
    BOUNCE_PASSES,
    BOUNCE_RAYS,
    BOUNCE_SEED,
    BOUNCE_SPACINGS_M,
    TOWN_KINDS,
    bakeProbes,
    bounceGridShape,
    buildBounceTown,
    createGatherRays,
    writeProbeGrid,
} from '@cutaway/core'
import type { KindBox, MeshSource, ProbeGridEntry, ProbeManifest } from '@cutaway/core'

import { averageColour } from './colour.ts'
import type { Palette } from './colour.ts'

export interface BakedProbes {
    readonly manifest: ProbeManifest
    /** File name to bytes, to be written under `manifest.dir`. */
    readonly files: ReadonlyMap<string, Uint8Array>
}

/** `meshes[m]` is the kit model called `names[m]`. */
export function bakeBounceProbes(
    meshes: readonly MeshSource[],
    names: readonly string[],
    palette: Palette,
): BakedProbes {
    const albedo = new Float32Array(TOWN_KINDS.length * 3)
    const boxes: KindBox[] = TOWN_KINDS.map((kind, k) => {
        const mesh = meshes[names.indexOf(kind)]
        if (mesh === undefined) {
            throw new Error(`The kit has no model "${kind}"`)
        }
        albedo.set(
            averageColour(mesh, palette, () => true),
            k * 3,
        )
        const [minX = 0, minY = 0, minZ = 0] = mesh.min
        const [maxX = 0, maxY = 0, maxZ = 0] = mesh.max
        return { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] }
    })
    const town = buildBounceTown(BOUNCE_SEED, boxes, albedo)
    const rays = createGatherRays(BOUNCE_RAYS)
    const hash = createHash('sha256')
    const files = new Map<string, Uint8Array>()
    const grids: ProbeGridEntry[] = []
    for (const spacingM of BOUNCE_SPACINGS_M) {
        // The clock only reports how long the bake took. Nothing is decided from it.
        const started = process.hrtime.bigint()
        const baked = bakeProbes(town.world, BOUNCE_LIGHT, rays, bounceGridShape(town.layout, spacingM), BOUNCE_PASSES)
        const bakeMs = Number(process.hrtime.bigint() - started) / 1e6
        const bytes = writeProbeGrid(baked.grid)
        const file = `grid-${String(spacingM).replace('.', '_')}m.bin`
        hash.update(bytes)
        files.set(file, bytes)
        grids.push({
            spacingM,
            file,
            bytes: bytes.byteLength,
            probes: baked.grid.count,
            solid: baked.solid,
            raysCast: baked.rays,
            bakeMs: Math.round(bakeMs),
        })
    }
    return {
        manifest: {
            version: 1,
            seed: BOUNCE_SEED,
            dir: `probes-${hash.digest('hex').slice(0, 8)}/`,
            raysPerProbe: BOUNCE_RAYS,
            passes: BOUNCE_PASSES,
            albedo: [...albedo].map((value) => Math.round(value * 1e4) / 1e4),
            grids,
        },
        files,
    }
}
