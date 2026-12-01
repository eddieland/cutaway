import { PALETTE, lodRampHex, projectedPx } from '@cutaway/core'
import type { DebugDraw } from '@cutaway/gfx'

import type { FarScene } from './scene.ts'
import { switchDistancesM } from './technique.ts'

const RING_SEGMENTS = 96
/** Rings are drawn just above the street, so they do not fight the ground for depth. */
const RING_Y = 0.06
const ringsM = new Float32Array(8)

/**
 * Under the Lens: where the boundaries are. A ring on the ground for each level of the building the flight
 * started from, at the distance from the camera where that level takes over. Inside the first ring such a
 * building is drawn in full; beyond the last it is not drawn at all.
 */
export function drawLevelRings(
    draw: DebugDraw,
    scene: FarScene,
    camX: number,
    camY: number,
    camZ: number,
    pxPerRadian: number,
    allowedPx: number,
): void {
    const { chains } = scene.instances
    const kind = scene.town.kind[scene.focus] ?? 0
    const first = chains.start[kind] ?? 0
    const count = (chains.start[kind + 1] ?? 0) - first
    const scale = scene.town.scale[scene.focus] ?? 1
    const rings = switchDistancesM(chains.errorsM, first, count, scale, pxPerRadian, allowedPx, ringsM)
    for (let r = 0; r < rings; r++) {
        const reach = ringsM[r] ?? 0
        // The boundary is a sphere around the camera; the ring is where it meets the ground.
        if (reach <= camY) {
            continue
        }
        const radius = Math.sqrt(reach * reach - camY * camY)
        const last = r === rings - 1
        const hex = last ? PALETTE.rejectedDistance.hex : lodRampHex(r + 1)
        draw.circle(camX, RING_Y, camZ, radius, 1, 0, 0, 0, 0, 1, hex, RING_SEGMENTS)
        draw.label(last ? 'not drawn beyond' : `level ${r + 1} from here`, camX, RING_Y, camZ - radius, hex)
    }
}

/** What each sampled building's label last said, so a label is only rebuilt when it changes. */
export interface LabelCache {
    readonly key: Int32Array
    readonly text: string[]
}

export function createLabelCache(samples: number): LabelCache {
    return { key: new Int32Array(samples).fill(-1), text: Array.from({ length: samples }, () => '') }
}

/**
 * Under the Lens: a label on a few buildings, each with the level it is drawn at and that level's error in
 * pixels from here. Colour is not the only signal: the number says which level, and how close to the limit.
 */
export function drawLevelLabels(
    draw: DebugDraw,
    scene: FarScene,
    cache: LabelCache,
    camX: number,
    camY: number,
    camZ: number,
    pxPerRadian: number,
): void {
    const { chains, selector } = scene.instances
    const { center, half } = scene.bounds
    scene.samples.forEach((i, s) => {
        const level = selector.level[i] ?? 0
        const run = (chains.start[scene.town.kind[i] ?? 0] ?? 0) + level
        const x = center[i * 3] ?? 0
        const y = center[i * 3 + 1] ?? 0
        const z = center[i * 3 + 2] ?? 0
        const distanceM = Math.hypot(x - camX, y - camY, z - camZ)
        const errorM = (chains.errorsM[run] ?? 0) * (scene.town.scale[i] ?? 1)
        const drawn = (chains.triangles[run] ?? 0) > 0
        const tenths = drawn ? Math.round(projectedPx(errorM, distanceM, pxPerRadian) * 10) : -1
        const key = level * 100_000 + tenths
        if (cache.key[s] !== key) {
            cache.key[s] = key
            cache.text[s] = drawn ? `level ${level} · ${(tenths / 10).toFixed(1)} px` : 'too small: not drawn'
        }
        const top = y + (half[i * 3 + 1] ?? 0) + 0.3
        draw.label(cache.text[s] ?? '', x, top, z, drawn ? lodRampHex(level) : PALETTE.rejectedDistance.hex)
    })
}
