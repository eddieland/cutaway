// oxlint-disable-next-line unicorn/prefer-math-trunc -- wraps to 32 bits, which Math.trunc does not
const i32 = (x: number): number => x | 0

/** A small seeded generator (sfc32). The same seed always gives the same creature, career and bout. */
export class Rng {
    private a: number
    private b: number
    private c: number
    private d: number

    constructor(seed: number | string) {
        const n = typeof seed === 'string' ? hashText(seed) : seed >>> 0
        this.a = 0x9e3779b9 ^ n
        this.b = 0x243f6a88 + Math.imul(n, 0x85ebca6b)
        this.c = 0xb7e15162
        this.d = n | 1
        for (let i = 0; i < 12; i++) {
            this.next()
        }
    }

    /** Uniform in [0, 1). */
    next(): number {
        const t = i32(i32(this.a + this.b) + this.d)
        this.d = i32(this.d + 1)
        this.a = this.b ^ (this.b >>> 9)
        this.b = i32(this.c + (this.c << 3))
        this.c = ((this.c << 21) | (this.c >>> 11)) + t
        return (t >>> 0) / 4294967296
    }

    range(min: number, max: number): number {
        return min + (max - min) * this.next()
    }

    /** An integer in [min, max], both included. */
    int(min: number, max: number): number {
        return min + Math.floor(this.next() * (max - min + 1))
    }

    chance(p: number): boolean {
        return this.next() < p
    }

    pick<T>(items: readonly T[]): T {
        return items[Math.floor(this.next() * items.length)]
    }

    weighted<T>(items: readonly T[], weight: (item: T) => number): T {
        let total = 0
        for (const item of items) {
            total += Math.max(0, weight(item))
        }
        let roll = this.next() * total
        for (const item of items) {
            roll -= Math.max(0, weight(item))
            if (roll < 0) {
                return item
            }
        }
        return items.at(-1) as T
    }

    /** Roughly normal, mean 0, about -1 to 1. */
    bell(): number {
        return (this.next() + this.next() + this.next()) * (2 / 3) - 1
    }

    /** An independent generator, so that adding a roll to one part does not reshuffle the others. */
    fork(label: string): Rng {
        return new Rng((Math.floor(this.next() * 4294967296) ^ hashText(label)) >>> 0)
    }

    save(): [number, number, number, number] {
        return [this.a, this.b, this.c, this.d]
    }

    static load(state: readonly [number, number, number, number]): Rng {
        const rng = new Rng(0)
        ;[rng.a, rng.b, rng.c, rng.d] = state
        return rng
    }
}

/** FNV-1a with a final mix. */
export function hashText(text: string): number {
    let h = 0x811c9dc5
    for (let i = 0; i < text.length; i++) {
        h = Math.imul(h ^ (text.codePointAt(i) ?? 0), 0x01000193)
    }
    h ^= h >>> 15
    h = Math.imul(h, 0x2c1b3c6d)
    h ^= h >>> 12
    return h >>> 0
}

export const clamp = (x: number, min: number, max: number): number => Math.min(max, Math.max(min, x))
export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x))
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const smoothstep = (a: number, b: number, x: number): number => {
    const t = clamp01((x - a) / (b - a))
    return t * t * (3 - 2 * t)
}
/** Moves `from` toward `to` at a rate that does not depend on the frame length. */
export const damp = (from: number, to: number, rate: number, dtS: number): number =>
    lerp(from, to, 1 - Math.exp(-rate * dtS))
