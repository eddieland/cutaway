import { dice } from '../mesh.ts'
import type { Life } from './press.ts'

export const wares = {
    roll: ['Hearth roll', 5],
    shaft: ['Rook shafts', 3],
    chip: ['Kiln chips', 3],
    wood: ['Wood', 4],
    sap: ['Sap flask', 6],
    scale: ['Mirror scale', 10],
    jar: ['Light jar', 8],
    pin: ['Roof pin', 12],
} as const
export type Ware = keyof typeof wares
export const rows: Ware[] = ['roll', 'shaft', 'chip', 'wood', 'sap', 'scale', 'jar', 'pin']
type Call = [string, Life, string, Ware, string, number]
const calls: Call[] = [
    ['Nell', 'Spark', '#347c80', 'chip', 'My last cast went wide. The ram’s still out there.', 3],
    ['mudPie', 'Bow', '#a34368', 'shaft', 'One shot ahead. She’s gone for more bread.', 4],
    ['The cook', 'Maker', '#c64c29', 'roll', 'That rook took the whole tray. Again.', 2],
    ['Fen pilot', 'Round', '#315996', 'jar', 'One dark landing and nobody gets home.', 5],
    ['Tansy', 'Blade', '#aa352c', 'wood', 'I owe the lodge another rung.', 1],
    ['Ivo', 'Round', '#485986', 'pin', 'The stair misses the roof by a finger.', 4],
    ['The binder', 'Maker', '#996229', 'sap', 'The next boat wants a dry pole.', 2],
    ['Ash scout', 'Blade', '#a84334', 'scale', 'There are two suns on the sand today.', 4],
    ['Nell', 'Spark', '#347c80', 'roll', 'Save me a bite before I go back in.', 1],
    ['mudPie', 'Bow', '#a34368', 'sap', 'Watch me shoot straight through the rain.', 3],
    ['The cook', 'Maker', '#c64c29', 'wood', 'The night crew’s due. The oven’s cold.', 4],
    ['Fen pilot', 'Round', '#315996', 'pin', 'I fished the old one out in two pieces.', 2],
    ['Tansy', 'Blade', '#aa352c', 'shaft', 'The cap’s awake. I’ll line the near tap.', 1],
    ['Ivo', 'Round', '#485986', 'scale', 'I can hold the hinge if you keep it cool.', 3],
    ['The binder', 'Maker', '#996229', 'chip', 'Nell lent me her mold. It’s still hot.', 1],
    ['Ash scout', 'Blade', '#a84334', 'jar', 'I’ll pay to see where that shadow ends.', 3],
]
// A delivery opens one cheaper order at the counter that traveler supplies.
const returns: Record<Ware, Ware> = {
    chip: 'pin',
    shaft: 'sap',
    wood: 'roll',
    roll: 'chip',
    sap: 'shaft',
    jar: 'scale',
    pin: 'wood',
    scale: 'jar',
}
export const duration = 300
export const span = 12
const opening = 42
export function stall(seed: number) {
    const draw = dice(seed)
    const stock = { roll: 2, shaft: 1, chip: 1, wood: 2, sap: 1, scale: 1, jar: 2, pin: 1 }
    const heat = { roll: 0, shaft: 0, chip: 0, wood: 0, sap: 0, scale: 0, jar: 0, pin: 0 }
    const coming = { ...heat }
    const tags = { roll: 7, shaft: 5, chip: 5, wood: 6, sap: 8, scale: 12, jar: 10, pin: 14 }
    function caller(first = false) {
        const call = calls[first ? 0 : Math.floor(draw() * calls.length)]
        if (!call) {
            throw new Error('No traveler')
        }
        const [name, life, color, g, why, urge] = call
        const side: 'east' | 'west' = draw() < 0.5 ? 'west' : 'east'
        const cap = wares[g][1] + urge + (urge >= 3 ? 2 : 0) + Math.floor(draw() * 3)
        // A fixed tell per visitor. Probing the boundary reveals the tell, never their exact purse.
        const hint = cap + Math.floor(draw() * 4) - 1
        return { name, life, color, g, why, side, cap, hint }
    }
    const capital = opening + rows.reduce((s, g) => s + stock[g] * wares[g][1], 0)
    const state = {
        capital,
        favor: new Set<Ware>(),
        stock,
        coming,
        tags,
        heat,
        coins: opening,
        spent: 0,
        taken: 0,
        served: 0,
        lost: 0,
        west: 0,
        east: 0,
        left: duration,
        patience: span,
        started: false,
        now: caller(true),
        next: caller(),
        note: '',
        count: 1,
    }
    function cost(g: Ware) {
        return wares[g][1] + Math.floor(heat[g] / 2) - (state.favor.has(g) ? 2 : 0)
    }
    function room() {
        return 12 - rows.reduce((s, k) => s + stock[k] + coming[k], 0)
    }
    function buy(g: Ware) {
        if (state.left <= 0 || room() <= 0 || cost(g) > state.coins) {
            return
        }
        state.started = true
        const bill = cost(g)
        state.coins -= bill
        state.spent += bill
        state.favor.delete(g)
        coming[g]++
        heat[g] = Math.min(12, heat[g] + 3)
    }
    function move(n: -1 | 1) {
        if (state.left <= 0 || state.note) {
            return
        }
        state.started = true
        const { g } = state.now
        tags[g] = Math.max(1, Math.min(24, tags[g] + n))
    }
    function answer(offer: boolean) {
        if (state.left <= 0 || state.note) {
            return
        }
        const { g, cap, side } = state.now
        if (offer && !stock[g]) {
            return
        }
        state.started = true
        if (offer && tags[g] <= cap) {
            state.coins += tags[g]
            state.taken += tags[g]
            stock[g]--
            state[side]++
            state.served++
            state.favor.add(returns[g])
            if (room() === 12 && rows.every((k) => state.coins < wares[k][1] - (state.favor.has(k) ? 2 : 0))) {
                state.left = 0
            }
            state.note = `Sold  +${tags[g]}c`
        } else {
            state.lost++
            state.note = offer ? `Too high. I had ${cap}c.` : 'Passed by'
        }
        state.patience = 2.4
    }
    function tick(seconds: number) {
        if (!state.started || seconds <= 0) {
            return
        }
        let delta = Math.min(state.left, seconds)
        while (delta > 0) {
            const advance = Math.min(delta, state.patience)
            delta -= advance
            state.left = Math.max(0, state.left - advance)
            state.patience -= advance
            if (state.patience <= 0) {
                if (!state.note) {
                    state.lost++
                }
                state.now = state.next
                state.next = caller()
                state.count++
                state.patience = span
                state.note = ''
                // The cart cools between orders. The passing buyer also takes from the town's stock.
                for (const k of rows) {
                    stock[k] += coming[k]
                    coming[k] = 0
                    heat[k] = Math.max(0, heat[k] - 1)
                }
                const { g } = state.now
                heat[g] = Math.min(12, heat[g] + 1)
            }
        }
    }
    function reply() {
        const { hint, g } = state.now
        if (tags[g] <= hint - 2) {
            return 'I’d take that.'
        }
        if (tags[g] <= hint + 1) {
            return 'That’s a stretch…'
        }
        return 'Far too dear.'
    }
    return { state, tick, buy, answer, move, cost, room, reply }
}
