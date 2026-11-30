/** Seeded random numbers. The only source of randomness simulation code may use. */
export interface Rng {
    /** Uniform in [0, 1). */
    next: () => number
    /** Uniform in [min, max). */
    range: (min: number, max: number) => number
    /** Uniform integer in [0, n). */
    int: (n: number) => number
    /** True with probability p. */
    chance: (p: number) => boolean
    /** A new independent generator, derived from this one's seed and a label. */
    fork: (label: string) => Rng
}

/** FNV-1a. Turns a label into a 32-bit number for seeding. */
export function hashString(text: string): number {
    let h = 0x811c9dc5
    for (let i = 0; i < text.length; i++) {
        // oxlint-disable-next-line unicorn/prefer-code-point -- the hash is over UTF-16 units; code points would change seeds
        h ^= text.charCodeAt(i)
        h = Math.imul(h, 0x01000193)
    }
    return h >>> 0
}

/** mulberry32: tiny, fast, and good enough for scattering props. Not for cryptography. */
export function createRng(seed: number): Rng {
    const seed32 = seed >>> 0
    let state = seed32
    const next = (): number => {
        state = (state + 0x6d2b79f5) >>> 0
        let t = state
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    return {
        next,
        range: (min, max) => min + (max - min) * next(),
        int: (n) => Math.floor(next() * n),
        chance: (p) => next() < p,
        fork: (label) => createRng(Math.imul(seed32 ^ hashString(label), 0x9e3779b1) >>> 0),
    }
}
