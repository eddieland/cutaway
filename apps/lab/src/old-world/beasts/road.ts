import { distance, exchange, fighter } from '../combat/bout.ts'
import type { Order, Style, Stroke } from '../combat/bout.ts'

export const encounters = [
    {
        id: 'ape',
        name: 'Brinehand',
        kind: 'Giant ape',
        x: 0,
        z: -29,
        height: 5.7,
        radius: 2.25,
        hp: 101,
        note: 'The salt bell sounds like his missing troop.',
        prize: 'Salt bell',
    },
    {
        id: '2',
        name: 'Sievewing',
        kind: 'Salt fisher',
        x: -1,
        z: -36,
        height: 3.6,
        radius: 1.5,
        hp: 40,
        note: 'She fans the drifts for salt flies.',
        prize: 'Sieve plume',
    },
    {
        id: '3',
        name: 'Ninth Toll',
        kind: 'Road shrine',
        x: 1,
        z: -44,
        height: 4.1,
        radius: 1.5,
        hp: 44,
        note: 'The old road still collects its bread toll.',
        prize: 'Toll weight',
    },
] as const
export type Site = (typeof encounters)[number]
export const [gate, bird, shrine] = encounters

// Trained visitors can also borrow the yard’s one-bell mail. The town saves no progression.
export const kits = [
    { name: 'New', level: 1, build: 'Pure' },
    { name: '5 h pure', level: 15, build: 'Pure' },
    { name: '15 h pure', level: 40, build: 'Pure' },
    { name: '5 h mail', level: 15, build: 'Half' },
    { name: '15 h mail', level: 40, build: 'Half' },
] as const
export type Kit = (typeof kits)[number]
export const moves = {
    sweep: { reach: 2, low: 7, spread: 5, speed: 4 },
    scoop: { reach: 2, low: 7, spread: 5, speed: 4 },
    pound: { reach: 1, low: 21, spread: 6, speed: 5 },
    fan: { reach: 7, minimum: 2, low: 11, spread: 6, speed: 5 },
    bill: { reach: 1, low: 3, spread: 4, speed: 4 },
    toll: { reach: 7, low: 10, spread: 5, speed: 5 },
} satisfies Record<string, Stroke>
export type Move = keyof typeof moves
const light = { reach: 2, low: 1, spread: 4, speed: 4 }
const sequence: Move[] = ['sweep', 'pound', 'scoop', 'pound']

export function contest(site: Site, kit: Kit, style: Style, seed: number) {
    const left = fighter(style, kit.build, 2)
    left.level = kit.level
    const right = fighter('Hoof', 'Round', 5)
    right.max = right.hp = site.hp
    right.due = 4
    const match = exchange(left, right, seed)
    // Pick a shoulder without advancing the four combat draws. Same rolls keeps the opening.
    let count = seed & 0x20000000 ? 2 : 0
    let move: Move = site === bird ? 'fan' : site === shrine ? 'toll' : count ? 'scoop' : 'sweep'
    let changed = false
    let caught = false
    let cart = true
    function setStroke() {
        right.stroke = (move === 'sweep' && !changed) || (move === 'scoop' && changed) ? light : moves[move]
    }
    setStroke()
    function pursuit(): Order {
        if (site === shrine) {
            return 'wait'
        }
        if (move === 'fan') {
            return right.due - match.tick === 2 ? 'back' : 'wait'
        }
        return distance(left, right) > 1 ? 'close' : 'wait'
    }
    function step(order: Order) {
        const incoming = move
        const bell = right.stroke === light
        const payment =
            left.food > 0 && left.hp < left.max && order === 'eat' && move === 'toll' && right.due === match.tick + 1
        if (payment) {
            right.due++
        }
        const result = match.step(order, pursuit())
        const { a, b, tick } = result
        let aid = 0
        let burst = false
        let turn = false
        if (b.attempt || payment) {
            if (payment) {
                right.due = tick + moves.toll.speed
            }
            if (right.hp > 0 && left.hp > 0) {
                if (bell && a.first && !caught) {
                    // The two gate archers get one clear shot apiece when the brass wrist rings.
                    aid = 10
                    caught = true
                    right.due += 2
                }
                if (incoming === 'pound' && b.contact === 'Short' && cart && right.tile === 4) {
                    cart = false
                    burst = true
                    aid = 7
                    right.due += 3
                }
                right.hp = Math.max(0, right.hp - aid)
            }
            count++
            if (site === gate) {
                move = sequence[count % sequence.length] ?? 'sweep'
            }
            if (site === bird) {
                move = incoming === 'fan' ? 'bill' : 'fan'
            }
        }
        // Never change the wager during a tell. Finish it, then move the cuff during the display.
        if (site === gate && !changed && right.hp > 0 && right.hp <= right.max / 2 && right.due - tick > 2) {
            turn = true
            changed = true
            caught = false
            right.due += 2
        }
        setStroke()
        return { ...result, incoming, aid, turn, burst, payment, bell }
    }
    return {
        site,
        kit,
        left,
        right,
        step,
        get tick() {
            return match.tick
        },
        get move() {
            return move
        },
        get changed() {
            return changed
        },
        get bell() {
            return right.stroke === light
        },
        get cart() {
            return cart
        },
        get caught() {
            return caught
        },
    }
}
export type Contest = ReturnType<typeof contest>
