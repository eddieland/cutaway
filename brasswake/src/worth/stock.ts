import { shelf } from '../skills/market.ts'

export type Staple = keyof typeof shelf
export const lot = { roll: 5, shaft: 6, chip: 6, mend: 1 }
export const source = { roll: 'sheaf', shaft: 'wood', chip: 'stone', mend: 'stone' } as const
export const step = { roll: 1, shaft: 1, chip: 1, mend: 6 }
const low = { roll: 6, shaft: 2, chip: 2, mend: 36 }
export function ask(g: Staple, n: number) {
    return low[g] + step[g] * Math.floor((4 * (shelf[g] - n)) / shelf[g])
}
export function bid(g: Staple, n: number) {
    return n >= shelf[g] ? 0 : ask(g, n + 1) - step[g]
}

const raw = ['sheaf', 'wood', 'fiber', 'sap', 'stone', 'scale', 'rime'] as const
// One durable order. Batch staples and their work in progress are booked separately.
const bills = {
    pole: { wood: 1, sap: 10 },
    bow: { wood: 2, fiber: 1 },
    coat: { fiber: 3 },
    ladder: { wood: 2, fiber: 1 },
    shield: { scale: 1, fiber: 1 },
    bench: { wood: 2, pin: 1 },
    knife: { stone: 2, wood: 1 },
    rod: { stone: 2, wood: 1 },
    shell: { stone: 2 },
    jar: { stone: 1 },
    casting: { stone: 1 },
    flue: { casting: 1 },
    stove: { casting: 1, scale: 1 },
    pin: { casting: 1, rime: 1 },
}
type Durable = keyof typeof bills
type Material = (typeof raw)[number]
function durable(key: string): key is Durable {
    return Object.hasOwn(bills, key)
}
function ingredient(key: string): key is Durable | Material {
    return durable(key) || raw.some((g) => g === key)
}
export const empty = () => ({ roll: 0, shaft: 0, chip: 0, mend: 0 })
export function warehouse() {
    const book = {
        sheaf: row(),
        wood: row(),
        fiber: row(),
        sap: row(),
        stone: row(),
        scale: row(),
        rime: row(),
        roll: row(shelf.roll),
        shaft: row(shelf.shaft),
        chip: row(shelf.chip),
        mend: row(shelf.mend),
        pole: row(),
        bow: row(),
        coat: row(),
        ladder: row(),
        shield: row(),
        bench: row(),
        knife: row(),
        rod: row(),
        shell: row(),
        jar: row(),
        casting: row(),
        flue: row(),
        stove: row(),
        pin: row(),
    }
    // Durable suborders come from the resident workshops, made just in time.
    function order(g: Material | Durable, n = 1, into: 'input' | 'fitted' = 'fitted') {
        if (durable(g)) {
            for (const [k, count] of Object.entries(bills[g])) {
                if (ingredient(k)) {
                    order(k, n * count, 'input')
                } else {
                    throw new Error(k)
                }
            }
        }
        book[g].made += n
        book[g][into] += n
    }
    function finish(g: Staple, batches: number) {
        book[source[g]].input += batches
        book[g].made += batches * lot[g]
    }
    return { book, order, finish }
}
const row = (open = 0) => ({ open, made: 0, input: 0, road: 0, meals: 0, fitted: 0, close: 0 })
