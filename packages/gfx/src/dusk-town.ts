import { TOWN_KINDS, buildBounceTown, isProbeManifest } from '@cutaway/core'
import type { BounceTown, ProbeManifest } from '@cutaway/core'

import type { ArtKit } from './kit-assets.ts'

/** The light bake's manifest, or null where nothing was baked. E5.4 reads its probe grids from it. */
export async function fetchProbeManifest(assetsUrl: string, signal: AbortSignal): Promise<ProbeManifest | null> {
    try {
        const response = await fetch(`${assetsUrl}probes.json`, { signal })
        const manifest: unknown = response.ok ? await response.json() : null
        return isProbeManifest(manifest) ? manifest : null
    } catch {
        return null
    }
}

/**
 * E5.4's town at dusk as the light bake sees it: every object its box, in the color the bake found for its kind.
 * E5.4 lights it with probes; the Rays track (E5.6 to E5.9) asks rays about the same boxes. Without a bake every
 * kind is mid gray.
 */
export function buildDuskTown(kit: ArtKit, manifest: ProbeManifest | null, seed: number): BounceTown {
    const boxes = TOWN_KINDS.map((name) => kit.model(name))
    const albedo = new Float32Array(TOWN_KINDS.length * 3).fill(0.5)
    albedo.set(manifest?.albedo.slice(0, albedo.length) ?? [])
    return buildBounceTown(seed, boxes, albedo)
}
