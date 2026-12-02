import type { ExhibitModule } from '@cutaway/kit'

/**
 * The exhibits that exist. Each is a lazy import, so an exhibit's code is only downloaded
 * when someone opens it. Everything else in the catalogue is a "coming soon" card.
 */
export const REGISTRY: Readonly<Record<string, () => Promise<ExhibitModule>>> = {
    '00-hello-xray': async () => (await import('@cutaway/exhibit-00-hello-xray')).exhibit,
    '01-draw-call-tax': async () => (await import('@cutaway/exhibit-01-draw-call-tax')).exhibit,
    '02-frozen-frustum': async () => (await import('@cutaway/exhibit-02-frozen-frustum')).exhibit,
    '03-divide-the-world': async () => (await import('@cutaway/exhibit-03-divide-the-world')).exhibit,
    '04-the-sieve': async () => (await import('@cutaway/exhibit-04-the-sieve')).exhibit,
    '05-hide-and-seek': async () => (await import('@cutaway/exhibit-05-hide-and-seek')).exhibit,
    '06-far-enough': async () => (await import('@cutaway/exhibit-06-far-enough')).exhibit,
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
    '32-fewer-pixels': async () => (await import('@cutaway/exhibit-32-fewer-pixels')).exhibit,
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
}

/** The exhibit the gallery's hero runs. */
export const HERO_EXHIBIT = '02-frozen-frustum'
