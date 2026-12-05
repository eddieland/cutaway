import type { CapabilityTier } from '@cutaway/core'
import type { ExhibitModule } from '@cutaway/kit'

/**
 * The exhibits that exist. Each is a lazy import, so an exhibit's code is only downloaded
 * when someone opens it. Everything else in the catalog is a "coming soon" card.
 */
export const REGISTRY: Readonly<Record<string, () => Promise<ExhibitModule>>> = {
    '00-hello-xray': async () => (await import('@cutaway/exhibit-00-hello-xray')).exhibit,
    '01-draw-call-tax': async () => (await import('@cutaway/exhibit-01-draw-call-tax')).exhibit,
    '02-frozen-frustum': async () => (await import('@cutaway/exhibit-02-frozen-frustum')).exhibit,
    '03-divide-the-world': async () => (await import('@cutaway/exhibit-03-divide-the-world')).exhibit,
    '04-the-sieve': async () => (await import('@cutaway/exhibit-04-the-sieve')).exhibit,
    '05-hide-and-seek': async () => (await import('@cutaway/exhibit-05-hide-and-seek')).exhibit,
    '06-far-enough': async () => (await import('@cutaway/exhibit-06-far-enough')).exhibit,
    '07-meshlets': async () => (await import('@cutaway/exhibit-07-meshlets')).exhibit,
    '08-from-scratch': async () => (await import('@cutaway/exhibit-08-from-scratch')).exhibit,
    '10-first-frame': async () => (await import('@cutaway/exhibit-10-first-frame')).exhibit,
    '11-sharpen-on-approach': async () => (await import('@cutaway/exhibit-11-sharpen-on-approach')).exhibit,
    '12-the-conveyor': async () => (await import('@cutaway/exhibit-12-the-conveyor')).exhibit,
    '13-hitch-hunter': async () => (await import('@cutaway/exhibit-13-hitch-hunter')).exhibit,
    '14-horizon': async () => (await import('@cutaway/exhibit-14-horizon')).exhibit,
    '15-infinite': async () => (await import('@cutaway/exhibit-15-infinite')).exhibit,
    '20-swarm': async () => (await import('@cutaway/exhibit-20-swarm')).exhibit,
    '21-flow': async () => (await import('@cutaway/exhibit-21-flow')).exhibit,
    '22-crowd': async () => (await import('@cutaway/exhibit-22-crowd')).exhibit,
    '24-let-it-settle': async () => (await import('@cutaway/exhibit-24-let-it-settle')).exhibit,
    '30-where-the-milliseconds-go': async () => (await import('@cutaway/exhibit-30-where-the-milliseconds-go')).exhibit,
    '31-many-lights': async () => (await import('@cutaway/exhibit-31-many-lights')).exhibit,
    '32-fewer-pixels': async () => (await import('@cutaway/exhibit-32-fewer-pixels')).exhibit,
    '33-bounce': async () => (await import('@cutaway/exhibit-33-bounce')).exhibit,
    '60-no-engine': async () => (await import('@cutaway/exhibit-60-no-engine')).exhibit,
    '70-one-ray': async () => (await import('@cutaway/exhibit-70-one-ray')).exhibit,
    '71-twenty-questions': async () => (await import('@cutaway/exhibit-71-twenty-questions')).exhibit,
    '72-line-of-sight': async () => (await import('@cutaway/exhibit-72-line-of-sight')).exhibit,
    '73-a-thousand-guesses': async () => (await import('@cutaway/exhibit-73-a-thousand-guesses')).exhibit,
    '40-the-tour': async () => (await import('@cutaway/exhibit-40-the-tour')).exhibit,
    '41-siege': async () => (await import('@cutaway/exhibit-41-siege')).exhibit,
    '50-seed': async () => (await import('@cutaway/exhibit-50-seed')).exhibit,
    '51-octaves': async () => (await import('@cutaway/exhibit-51-octaves')).exhibit,
    '52-blocks': async () => (await import('@cutaway/exhibit-52-blocks')).exhibit,
    '53-bigger-quads': async () => (await import('@cutaway/exhibit-53-bigger-quads')).exhibit,
    '54-rooms': async () => (await import('@cutaway/exhibit-54-rooms')).exhibit,
    '55-doorways': async () => (await import('@cutaway/exhibit-55-doorways')).exhibit,
    '56-tiles-that-fit': async () => (await import('@cutaway/exhibit-56-tiles-that-fit')).exhibit,
    '57-caves': async () => (await import('@cutaway/exhibit-57-caves')).exhibit,
    '58-biomes': async () => (await import('@cutaway/exhibit-58-biomes')).exhibit,
    '80-elbow-room': async () => (await import('@cutaway/exhibit-80-elbow-room')).exhibit,
    '81-downhill': async () => (await import('@cutaway/exhibit-81-downhill')).exhibit,
    '82-switchbacks': async () => (await import('@cutaway/exhibit-82-switchbacks')).exhibit,
    '83-keys-before-locks': async () => (await import('@cutaway/exhibit-83-keys-before-locks')).exhibit,
    '84-a-thousand-dungeons': async () => (await import('@cutaway/exhibit-84-a-thousand-dungeons')).exhibit,
    '85-torchlight': async () => (await import('@cutaway/exhibit-85-torchlight')).exhibit,
    '86-bigger-than-a-chunk': async () => (await import('@cutaway/exhibit-86-bigger-than-a-chunk')).exhibit,
    '87-only-what-changed': async () => (await import('@cutaway/exhibit-87-only-what-changed')).exhibit,
    '88-round-the-corners': async () => (await import('@cutaway/exhibit-88-round-the-corners')).exhibit,
    '89-small-planet': async () => (await import('@cutaway/exhibit-89-small-planet')).exhibit,
}

/**
 * The exhibit the gallery's hero runs: the tour, where the device can run it, and E02 playing its own reveal where
 * it cannot (D59). `?hero=<id>` picks another, for testing. With the words around the hero's two live numbers.
 */
export function heroFor(tier: CapabilityTier, query: URLSearchParams): string {
    const asked = query.get('hero')
    if (asked !== null && asked in REGISTRY) {
        return asked
    }
    return tier === 'full' && '40-the-tour' in REGISTRY ? '40-the-tour' : '02-frozen-frustum'
}

export const HERO_WORDS: Readonly<Record<string, readonly [string, string, string]>> = {
    '02-frozen-frustum': ['This town has', 'objects. Only the', 'inside the wedge are being drawn.'],
    '40-the-tour': ['This city has', 'people walking it. Only the', 'you can see are being drawn.'],
}
