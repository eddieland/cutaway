import type { CapabilityTier } from '@cutaway/core'
import type { ExhibitModule } from '@cutaway/kit'

/**
 * The exhibits that exist. Each is a lazy import, so an exhibit's code is only downloaded
 * when someone opens it. Everything else in the catalog is a "coming soon" card.
 */
export const REGISTRY: Readonly<Record<string, () => Promise<ExhibitModule>>> = {
    'hello-xray': async () => (await import('@cutaway/exhibit-hello-xray')).exhibit,
    'from-scratch': async () => (await import('@cutaway/exhibit-from-scratch')).exhibit,
    'draw-call-tax': async () => (await import('@cutaway/exhibit-draw-call-tax')).exhibit,
    'frozen-frustum': async () => (await import('@cutaway/exhibit-frozen-frustum')).exhibit,
    'divide-the-world': async () => (await import('@cutaway/exhibit-divide-the-world')).exhibit,
    'the-sieve': async () => (await import('@cutaway/exhibit-the-sieve')).exhibit,
    'hide-and-seek': async () => (await import('@cutaway/exhibit-hide-and-seek')).exhibit,
    'far-enough': async () => (await import('@cutaway/exhibit-far-enough')).exhibit,
    meshlets: async () => (await import('@cutaway/exhibit-meshlets')).exhibit,
    'near-and-far': async () => (await import('@cutaway/exhibit-near-and-far')).exhibit,
    'first-frame': async () => (await import('@cutaway/exhibit-first-frame')).exhibit,
    'sharpen-on-approach': async () => (await import('@cutaway/exhibit-sharpen-on-approach')).exhibit,
    'the-conveyor': async () => (await import('@cutaway/exhibit-the-conveyor')).exhibit,
    'hitch-hunter': async () => (await import('@cutaway/exhibit-hitch-hunter')).exhibit,
    horizon: async () => (await import('@cutaway/exhibit-horizon')).exhibit,
    infinite: async () => (await import('@cutaway/exhibit-infinite')).exhibit,
    swarm: async () => (await import('@cutaway/exhibit-swarm')).exhibit,
    flow: async () => (await import('@cutaway/exhibit-flow')).exhibit,
    crowd: async () => (await import('@cutaway/exhibit-crowd')).exhibit,
    'let-it-settle': async () => (await import('@cutaway/exhibit-let-it-settle')).exhibit,
    'where-the-milliseconds-go': async () => (await import('@cutaway/exhibit-where-the-milliseconds-go')).exhibit,
    'many-lights': async () => (await import('@cutaway/exhibit-many-lights')).exhibit,
    'fewer-pixels': async () => (await import('@cutaway/exhibit-fewer-pixels')).exhibit,
    bounce: async () => (await import('@cutaway/exhibit-bounce')).exhibit,
    'no-engine': async () => (await import('@cutaway/exhibit-no-engine')).exhibit,
    'one-ray': async () => (await import('@cutaway/exhibit-one-ray')).exhibit,
    'twenty-questions': async () => (await import('@cutaway/exhibit-twenty-questions')).exhibit,
    'line-of-sight': async () => (await import('@cutaway/exhibit-line-of-sight')).exhibit,
    'a-thousand-guesses': async () => (await import('@cutaway/exhibit-a-thousand-guesses')).exhibit,
    'the-tour': async () => (await import('@cutaway/exhibit-the-tour')).exhibit,
    siege: async () => (await import('@cutaway/exhibit-siege')).exhibit,
    seed: async () => (await import('@cutaway/exhibit-seed')).exhibit,
    octaves: async () => (await import('@cutaway/exhibit-octaves')).exhibit,
    blocks: async () => (await import('@cutaway/exhibit-blocks')).exhibit,
    'bigger-quads': async () => (await import('@cutaway/exhibit-bigger-quads')).exhibit,
    rooms: async () => (await import('@cutaway/exhibit-rooms')).exhibit,
    doorways: async () => (await import('@cutaway/exhibit-doorways')).exhibit,
    'tiles-that-fit': async () => (await import('@cutaway/exhibit-tiles-that-fit')).exhibit,
    caves: async () => (await import('@cutaway/exhibit-caves')).exhibit,
    biomes: async () => (await import('@cutaway/exhibit-biomes')).exhibit,
    'elbow-room': async () => (await import('@cutaway/exhibit-elbow-room')).exhibit,
    downhill: async () => (await import('@cutaway/exhibit-downhill')).exhibit,
    switchbacks: async () => (await import('@cutaway/exhibit-switchbacks')).exhibit,
    'keys-before-locks': async () => (await import('@cutaway/exhibit-keys-before-locks')).exhibit,
    'a-thousand-dungeons': async () => (await import('@cutaway/exhibit-a-thousand-dungeons')).exhibit,
    torchlight: async () => (await import('@cutaway/exhibit-torchlight')).exhibit,
    'bigger-than-a-chunk': async () => (await import('@cutaway/exhibit-bigger-than-a-chunk')).exhibit,
    'only-what-changed': async () => (await import('@cutaway/exhibit-only-what-changed')).exhibit,
    'round-the-corners': async () => (await import('@cutaway/exhibit-round-the-corners')).exhibit,
    'small-planet': async () => (await import('@cutaway/exhibit-small-planet')).exhibit,
    'survival-of-the-furthest': async () => (await import('@cutaway/exhibit-survival-of-the-furthest')).exhibit,
    'do-as-i-do': async () => (await import('@cutaway/exhibit-do-as-i-do')).exhibit,
    'oval-champion': async () => (await import('@cutaway/exhibit-oval-champion')).exhibit,
}

/**
 * The exhibit the gallery's hero runs: the tour, where the device can run it, and E2.2 playing its own reveal where
 * it cannot (D59). `?hero=<id>` picks another, for testing. With the words around the hero's two live numbers.
 */
export function heroFor(tier: CapabilityTier, query: URLSearchParams): string {
    const asked = query.get('hero')
    if (asked !== null && asked in REGISTRY) {
        return asked
    }
    return tier === 'full' && 'the-tour' in REGISTRY ? 'the-tour' : 'frozen-frustum'
}

export const HERO_WORDS: Readonly<Record<string, readonly [string, string, string]>> = {
    'frozen-frustum': ['This town has', 'objects. Only the', 'inside the wedge are being drawn.'],
    'the-tour': ['This city has', 'people walking it. Only the', 'you can see are being drawn.'],
}
