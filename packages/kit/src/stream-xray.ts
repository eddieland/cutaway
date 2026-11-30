/**
 * The observer's view of a streamer: chunk lifecycle colours, the load and keep rings, and
 * chunk seams. E12 The Conveyor is the exhibit these were written for; they moved here when
 * E15 Infinite needed the same picture over a generated world.
 */
import { PALETTE } from '@cutaway/core'
import type { DebugDraw } from '@cutaway/gfx'
import { CHUNK_STATE, reachM } from '@cutaway/stream'
import type { ChunkStreamer } from '@cutaway/stream'

/** The part of a streamer these drawings read: its public records, whatever its chunks decode to. */
export type StreamerView = Pick<
    ChunkStreamer<unknown>,
    | 'highWater'
    | 'state'
    | 'cx'
    | 'cz'
    | 'distance'
    | 'slicesDone'
    | 'sliceTotal'
    | 'flashAtS'
    | 'flashCx'
    | 'flashCz'
    | 'timeS'
>

/** Height of the overlay above the ground, unless a caller's ground is somewhere else. */
const STREET_Y = 0.2
/** How long an eviction keeps flashing. */
const FLASH_S = 0.7
const RING_SEGMENTS = 72

function square(
    draw: DebugDraw,
    y: number,
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    hex: number,
    dashed: boolean,
): void {
    draw.line(x0, y, z0, x1, y, z0, hex, dashed)
    draw.line(x1, y, z0, x1, y, z1, hex, dashed)
    draw.line(x1, y, z1, x0, y, z1, hex, dashed)
    draw.line(x0, y, z1, x0, y, z0, hex, dashed)
}

function cross(draw: DebugDraw, y: number, x0: number, z0: number, x1: number, z1: number, hex: number): void {
    draw.line(x0, y, z0, x1, y, z1, hex)
    draw.line(x0, y, z1, x1, y, z0, hex)
}

/**
 * Every chunk the streamer is working on, drawn in the shared lifecycle colours
 * (docs/EXHIBITS.md). Each state also has its own shape, so the picture reads without
 * colour: queued is a dashed outline, fetching a pulsing one, decoding a double outline,
 * uploading fills with bars as slices land, failed is a cross. Live chunks get no overlay.
 *
 * With `generating` set the transport is a generator (E15), and a chunk waiting on it is
 * drawn as being made, not fetched: a solid outline with a bar sweeping across it, like a
 * print head, in the generating colour.
 */
export function drawLifecycle(
    draw: DebugDraw,
    streamer: StreamerView,
    chunkSizeM: number,
    timeS: number,
    generating = false,
    y = STREET_Y,
): void {
    const pulse = 0.5 + 0.5 * Math.sin(timeS * 9)
    for (let slot = 0; slot < streamer.highWater; slot++) {
        const state = streamer.state[slot]
        if (state === CHUNK_STATE.free || state === CHUNK_STATE.live) {
            continue
        }
        const x0 = (streamer.cx[slot] ?? 0) * chunkSizeM
        const z0 = (streamer.cz[slot] ?? 0) * chunkSizeM
        const x1 = x0 + chunkSizeM
        const z1 = z0 + chunkSizeM
        if (state === CHUNK_STATE.queued) {
            square(draw, y, x0 + 2, z0 + 2, x1 - 2, z1 - 2, PALETTE.chunkQueued.hex, true)
        } else if (state === CHUNK_STATE.fetching && generating) {
            square(draw, y, x0 + 1.5, z0 + 1.5, x1 - 1.5, z1 - 1.5, PALETTE.chunkGenerating.hex, false)
            // Each chunk's bar starts somewhere else, so a row of them does not sweep in step.
            const phase = (timeS * 1.6 + ((streamer.cx[slot] ?? 0) * 7 + (streamer.cz[slot] ?? 0) * 13) * 0.37) % 1
            const z = z0 + 3 + (phase < 0 ? phase + 1 : phase) * (chunkSizeM - 6)
            draw.line(x0 + 3, y, z, x1 - 3, y, z, PALETTE.chunkGenerating.hex)
        } else if (state === CHUNK_STATE.fetching) {
            const inset = 1.5 + pulse * 3.5
            square(draw, y, x0 + inset, z0 + inset, x1 - inset, z1 - inset, PALETTE.chunkFetching.hex, true)
            square(draw, y, x0 + 1.5, z0 + 1.5, x1 - 1.5, z1 - 1.5, PALETTE.chunkFetching.hex, false)
        } else if (state === CHUNK_STATE.decoding) {
            square(draw, y, x0 + 1.5, z0 + 1.5, x1 - 1.5, z1 - 1.5, PALETTE.chunkDecoding.hex, false)
            square(draw, y, x0 + 4, z0 + 4, x1 - 4, z1 - 4, PALETTE.chunkDecoding.hex, false)
        } else if (state === CHUNK_STATE.uploading) {
            square(draw, y, x0 + 1.5, z0 + 1.5, x1 - 1.5, z1 - 1.5, PALETTE.chunkUploading.hex, false)
            // One bar per slice already on the GPU.
            const total = Math.max(1, streamer.sliceTotal[slot] ?? 1)
            const done = streamer.slicesDone[slot] ?? 0
            for (let i = 0; i < done; i++) {
                const z = z0 + 3 + ((i + 0.5) / total) * (chunkSizeM - 6)
                draw.line(x0 + 3, y, z, x1 - 3, y, z, PALETTE.chunkUploading.hex)
            }
        } else {
            cross(draw, y, x0 + 3, z0 + 3, x1 - 3, z1 - 3, PALETTE.chunkFailed.hex)
            square(draw, y, x0 + 1.5, z0 + 1.5, x1 - 1.5, z1 - 1.5, PALETTE.chunkFailed.hex, true)
        }
    }

    // Evictions: a brief magenta flash where a chunk has just been dropped.
    for (let i = 0; i < streamer.flashAtS.length; i++) {
        const age = streamer.timeS - (streamer.flashAtS[i] ?? -1e9)
        if (age < 0 || age > FLASH_S) {
            continue
        }
        const grow = (age / FLASH_S) * 5
        const x0 = (streamer.flashCx[i] ?? 0) * chunkSizeM
        const z0 = (streamer.flashCz[i] ?? 0) * chunkSizeM
        square(
            draw,
            y,
            x0 + 1 + grow,
            z0 + 1 + grow,
            x0 + chunkSizeM - 1 - grow,
            z0 + chunkSizeM - 1 - grow,
            PALETTE.chunkEvicted.hex,
            false,
        )
        cross(draw, y, x0 + 6, z0 + 6, x0 + chunkSizeM - 6, z0 + chunkSizeM - 6, PALETTE.chunkEvicted.hex)
    }
}

/**
 * The two rings around the traveller: the load region (solid; an ellipse that leans toward
 * the direction of travel) and the keep circle (dashed). Plus the traveller and heading.
 */
export function drawRings(
    draw: DebugDraw,
    x: number,
    z: number,
    dirX: number,
    dirZ: number,
    loadRadiusM: number,
    keepRadiusM: number,
    lean: number,
    y = STREET_Y,
): void {
    let previousX = 0
    let previousZ = 0
    for (let i = 0; i <= RING_SEGMENTS; i++) {
        const angle = (i / RING_SEGMENTS) * Math.PI * 2
        const reach = reachM(loadRadiusM, lean, angle)
        // `angle` is measured from the direction of travel, so rotate into world axes.
        const along = Math.cos(angle) * reach
        const across = Math.sin(angle) * reach
        const px = x + dirX * along - dirZ * across
        const pz = z + dirZ * along + dirX * across
        if (i > 0) {
            draw.line(previousX, y, previousZ, px, y, pz, PALETTE.ink.hex)
        }
        previousX = px
        previousZ = pz
    }
    if (keepRadiusM > loadRadiusM) {
        draw.circle(x, y, z, keepRadiusM, 1, 0, 0, 0, 0, 1, PALETTE.frustum.hex, RING_SEGMENTS)
        draw.label('keep', x, y, z - keepRadiusM, PALETTE.frustum.hex)
    }
    const ahead = reachM(loadRadiusM, lean, 0)
    draw.label('load', x + dirX * ahead, y, z + dirZ * ahead, PALETTE.ink.hex)

    // The traveller: a marker and an arrow along the direction of travel.
    draw.sphere(x, y + 1.3, z, 1.5, PALETTE.frustum.hex)
    const tipX = x + dirX * 14
    const tipZ = z + dirZ * 14
    draw.line(x, y, z, tipX, y, tipZ, PALETTE.frustum.hex)
    draw.line(tipX, y, tipZ, tipX - dirX * 4 - dirZ * 2.5, y, tipZ - dirZ * 4 + dirX * 2.5, PALETTE.frustum.hex)
    draw.line(tipX, y, tipZ, tipX - dirX * 4 + dirZ * 2.5, y, tipZ - dirZ * 4 - dirX * 2.5, PALETTE.frustum.hex)
    draw.label('you', x, y + 3.8, z, PALETTE.frustum.hex)
}

/** Under the Lens: the outline of every live chunk nearby, so the seams can be seen. */
export function drawSeams(
    draw: DebugDraw,
    streamer: StreamerView,
    chunkSizeM: number,
    withinM: number,
    y = STREET_Y,
): void {
    for (let slot = 0; slot < streamer.highWater; slot++) {
        if (streamer.state[slot] !== CHUNK_STATE.live) {
            continue
        }
        if ((streamer.distance[slot] ?? 0) > withinM) {
            continue
        }
        const x0 = (streamer.cx[slot] ?? 0) * chunkSizeM
        const z0 = (streamer.cz[slot] ?? 0) * chunkSizeM
        square(draw, y, x0, z0, x0 + chunkSizeM, z0 + chunkSizeM, PALETTE.ink.hex, false)
    }
}
