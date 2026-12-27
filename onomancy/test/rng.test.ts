import { describe, expect, it } from 'vitest'

import { nextInt, seedRng } from '@sim/rng'

const draw = (seed: number) => {
    let rng = seedRng(seed)
    const values: number[] = []
    for (let i = 0; i < 20; i += 1) {
        const [value, next] = nextInt(rng, 800, 1200)
        values.push(value)
        rng = next
    }
    return values
}

describe('rng', () => {
    it('gives the same sequence for the same seed', () => {
        expect(draw(42)).toEqual(draw(42))
        expect(draw(42)).not.toEqual(draw(43))
    })

    it('stays inside the requested range, both ends included', () => {
        let rng = seedRng(7)
        for (let i = 0; i < 500; i += 1) {
            const [value, next] = nextInt(rng, -3, 3)
            expect(value).toBeGreaterThanOrEqual(-3)
            expect(value).toBeLessThanOrEqual(3)
            expect(Number.isInteger(value)).toBe(true)
            rng = next
        }
    })

    it('round-trips its state through JSON', () => {
        const rng = seedRng(99)
        const revived = JSON.parse(JSON.stringify(rng)) as readonly number[]
        expect(revived).toEqual(rng)
        expect(nextInt(revived, 0, 1_000_000)).toEqual(nextInt(rng, 0, 1_000_000))
    })

    it('is pure: drawing does not disturb the state it was given', () => {
        const rng = seedRng(5)
        const before = [...rng]
        nextInt(rng, 0, 100)
        nextInt(rng, 0, 100)
        expect([...rng]).toEqual(before)
    })
})
