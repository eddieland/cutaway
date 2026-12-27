/** A small yard in place of the ranch: it keeps time and orders, and it draws nothing. */
import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'

import { Rng } from '@stage/core/rng.ts'

import type { Dweller, Yard } from '../src/ranch/company.ts'
import { Errand } from '../src/ranch/errand.ts'

interface Small {
    yard: Yard
    who: Dweller
    orders: string[]
    pass: (seconds: number) => Promise<void>
}

/** `speedMps` of 0 is a creature that never arrives. */
function small(speedMps = 1): Small {
    const orders: string[] = []
    const position = new Vector3()
    const waiters: { left: number; until: () => boolean; done: () => void }[] = []
    const creature = {
        root: { position, rotation: { y: 0 } },
        acting: null as string | null,
        moving: false,
        act: (action: string): number => {
            orders.push(action)
            return 1
        },
        turnTo: (): void => {
            orders.push('turn')
        },
        lookAt: (): void => {
            orders.push('look')
        },
    }
    const who = {
        creature,
        looks: { temperament: { bold: 0, warm: 0, busy: 0, stubborn: 0 } },
        path: [] as Vector3[],
        pace: 1,
        trip: 0,
        boredS: 0,
        voiceAge: 0,
        keeps: null,
    } as unknown as Dweller
    const yard = {
        rng: new Rng('yard'),
        route: (one: Dweller, x: number, z: number) => {
            orders.push('walk')
            one.path = [new Vector3(x, 0, z)]
        },
        waitFor: (until: () => boolean, mostS: number) =>
            new Promise<void>((done) => {
                waiters.push({ left: mostS, until, done })
            }),
        wait: (seconds: number) => yard.waitFor(() => false, seconds),
    } as unknown as Yard
    const pass = async (seconds: number): Promise<void> => {
        for (let t = 0; t < seconds; t += 0.1) {
            const [next] = who.path
            if (next && speedMps > 0) {
                const far = position.distanceTo(next)
                position.lerp(next, Math.min(1, (speedMps * 0.1) / Math.max(far, 1e-6)))
                who.path = far <= speedMps * 0.1 ? [] : who.path
            }
            for (const waiter of waiters.splice(0)) {
                waiter.left -= 0.1
                if (waiter.left <= 0 || waiter.until()) {
                    waiter.done()
                } else {
                    waiters.push(waiter)
                }
            }
            // oxlint-disable-next-line no-await-in-loop -- one frame after another, and the scripts between them
            await new Promise((done) => {
                setTimeout(done, 0)
            })
        }
    }
    return { yard, who, orders, pass }
}

const nothing = (): void => {
    // Nobody waits for the end.
}

describe('an errand', () => {
    it('gives no orders after its end', async () => {
        const { yard, who, orders } = small()
        const errand = new Errand(yard, who, nothing)
        errand.begin('sniff')
        expect(orders).toEqual(['sniff'])
        errand.end()
        errand.look(null)
        errand.begin('proud')
        expect(await errand.act('proud')).toBe(false)
        expect(await errand.face({ x: 1, z: 1 })).toBe(false)
        expect(await errand.walk(3, 0, 1)).toBe(false)
        expect(orders).toEqual(['sniff'])
    })

    it('ends when the story takes the creature', () => {
        const { yard, who } = small()
        const errand = new Errand(yard, who, nothing)
        errand.watch()
        expect(errand.live).toBe(true)
        who.boredS = Infinity
        errand.watch()
        expect(errand.live).toBe(false)
        // The story has it, so the errand leaves its time alone.
        expect(who.boredS).toBe(Infinity)
    })

    it('has arrived when it is there, also after a long way', async () => {
        const { yard, who, pass } = small(1)
        const walk = new Errand(yard, who, nothing).walk(16, 0, 1)
        await pass(20)
        expect(await walk).toBe(true)
        expect(who.creature.root.position.x).toBeCloseTo(16)
    })

    it('has not arrived when it is still on its way', async () => {
        const { yard, who, pass } = small(0)
        const walk = new Errand(yard, who, nothing).walk(1, 0, 1)
        await pass(12)
        expect(await walk).toBe(false)
    })
})
