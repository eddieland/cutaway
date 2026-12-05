/**
 * The build worker's entry point. It scatters the town, measures it, and sorts it into a
 * grid and a tree: the work that is done once so that every frame can be cheap. The real
 * work is in packages/core (`scatterTown`, `buildGrid`, `buildBvh`); this file only speaks
 * the protocol.
 */
import { buildBvh, buildGrid, computeTownBounds, scatterTown } from '@cutaway/core'
import type { TownBounds } from '@cutaway/core'

import { isBuildMessage } from './protocol.ts'
import type { BuildFailedMessage, BuiltMessage, StructuresResult, TownResult } from './protocol.ts'
import { cellSizeFor } from './technique.ts'

/** The town this worker last scattered. Structures are built from it without sending it back. */
let bounds: TownBounds | null = null
let areaM2 = 1

function reply(message: BuiltMessage | BuildFailedMessage, transfer: ArrayBuffer[]): void {
    postMessage(message, { transfer })
}

addEventListener('message', (event: MessageEvent<unknown>) => {
    const message = event.data
    if (!isBuildMessage(message)) {
        return
    }
    try {
        // The clock only measures the work, for the HUD. Nothing is scheduled from it.
        const startMs = performance.now()
        if (message.job === 'town') {
            const town = scatterTown(message.seed, message.count)
            bounds = computeTownBounds(town, message.boxes)
            const { layout } = town
            areaM2 = layout.blocksX * layout.pitchX * layout.blocksZ * layout.pitchZ
            // The main thread gets its own copy of the bounds; this one stays here.
            const copy: TownBounds = {
                count: bounds.count,
                center: new Float32Array(bounds.center),
                radius: new Float32Array(bounds.radius),
                half: new Float32Array(bounds.half),
                groundY: new Float32Array(bounds.groundY),
            }
            const result: TownResult = {
                job: 'town',
                layout,
                seed: town.seed,
                // The placements themselves are handed over: only the bounds are needed here again.
                x: new Float32Array(town.x),
                z: new Float32Array(town.z),
                yawRad: new Float32Array(town.yawRad),
                scale: new Float32Array(town.scale),
                kind: new Uint8Array(town.kind),
                kindStart: new Uint32Array(town.kindStart),
                bounds: copy,
                areaM2,
                buildMs: performance.now() - startMs,
            }
            reply({ type: 'built', id: message.id, result }, [
                result.x.buffer,
                result.z.buffer,
                result.yawRad.buffer,
                result.scale.buffer,
                result.kind.buffer,
                result.kindStart.buffer,
            ])
            return
        }
        if (bounds === null) {
            throw new Error('structures before town')
        }
        const { center, half, count } = bounds
        const bvh = buildBvh(center, half, count, message.leafSize)
        const bvhMs = performance.now() - startMs
        const grid = buildGrid(center, half, count, cellSizeFor(message.leafSize, areaM2, count))
        const gridMs = performance.now() - startMs - bvhMs
        const result: StructuresResult = { job: 'structures', leafSize: message.leafSize, bvh, grid, bvhMs, gridMs }
        reply({ type: 'built', id: message.id, result }, [])
    } catch (error) {
        reply({ type: 'failed', id: message.id, message: String(error) }, [])
    }
})
