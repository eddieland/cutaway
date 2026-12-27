import { mechanism, well } from './well.ts'
import type { Job, Stage } from './well.ts'
import { distance, exchange, fighter, spendRoll } from '../combat/bout.ts'
import type { Order, Style, Stroke } from '../combat/bout.ts'

// These three prizes are consecutive in existing satchels. Rutsow’s goes after the hearth roll.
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
        x: -7,
        z: -41,
        height: 6.1,
        radius: 2.3,
        hp: 105,
        note: 'She still feeds the empty nest.',
        prize: 'Sieve plume',
    },
    {
        id: '3',
        name: 'Ninth Toll',
        kind: 'Road shrine',
        x: -10,
        z: -54,
        height: 6.4,
        radius: 2.3,
        hp: 91,
        note: 'He takes bread for eight sealed mouths.',
        prize: 'Toll weight',
    },
] as const
export const finishes = ['ruts', 'mended', 'driven', 'led'] as const
export type Finish = (typeof finishes)[number]
export const driveGoal = 13
export const sow = {
    id: 'rutsow',
    name: 'Rutsow',
    kind: 'East road',
    x: 34,
    z: 0,
    height: 2.83,
    radius: 2.12,
    hp: 850,
    note: 'That detour costs me a wheel a week.',
    prize: 'Cap truffle',
} as const
export const sites = [...encounters, sow, well] as const
export type Site = (typeof sites)[number]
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
    dig: { reach: 1, low: 3, spread: 1, speed: 5, planted: true, sure: true },
    charge: { reach: 7, low: 9, spread: 1, speed: 4, planted: true, sure: true },
    sweep: { reach: 2, low: 7, spread: 5, speed: 4 },
    scoop: { reach: 2, low: 7, spread: 5, speed: 4 },
    pound: { reach: 1, low: 21, spread: 6, speed: 5 },
    fan: { reach: 7, minimum: 2, low: 15, spread: 6, speed: 5 },
    bill: { reach: 2, planted: true, low: 16, spread: 6, speed: 4 },
    hook: { reach: 7, blindSpot: 2, low: 14, spread: 5, speed: 4 },
    knell: { reach: 7, low: 5, spread: 4, speed: 4 },
    vow: { reach: 7, low: 17, spread: 5, speed: 5 },
    toll: { reach: 7, low: 17, spread: 5, speed: 5 },
} satisfies Record<string, Stroke>
export type Move = keyof typeof moves | Job
export const shelteredSalt = 9
const light = { ...moves.sweep, low: 1, spread: 4 }
type Attack = keyof typeof moves
const sequence: Attack[] = ['sweep', 'pound', 'scoop', 'pound']

export function contest(site: Site, kit: Kit, style: Style, seed: number, driveOff = false, checkpoint: Stage = 0) {
    const drive = site === sow && driveOff
    const left = fighter(style, kit.build, 2)
    left.level = kit.level
    const right = fighter('Hoof', 'Round', 5)
    right.max = right.hp = site.hp
    right.due = 4
    const match = exchange(left, right, seed)
    const wheel = site === well ? mechanism(match, seed, checkpoint) : undefined
    // Pick a shoulder without advancing the four combat draws. Same rolls keeps the opening.
    let count = seed & 0x20000000 ? 2 : 0
    let move: Attack = site === sow ? 'dig' : site === bird ? 'fan' : site === shrine ? 'toll' : count ? 'scoop' : 'sweep'
    let changed = false
    let caught = false
    let cart = true
    let intact = true
    let bowed = false
    let bank: number | undefined
    let stops = 0
    let pushes = 0
    let pressed = false
    function setStroke() {
        if (wheel) return
        if (move === 'charge' && bank !== undefined) {
            if (right.stroke?.bank !== bank) right.stroke = { ...moves.charge, bank }
            return
        }
        right.stroke = (move === 'sweep' && !changed) || (move === 'scoop' && changed) ? light : moves[move]
    }
    setStroke()
    function pursuit(): Order {
        if (wheel) return 'wait'
        if (site === sow) {
            // Three ticks nose down, then pull out and make another run.
            if (match.tick < right.openUntil) return 'wait'
            if (move === 'dig') return right.tile < 5 ? 'back' : 'wait'
            return 'wait'
        }
        if (site === shrine) {
            return 'wait'
        }
        if (move === 'fan') {
            return right.due - match.tick === 2 ? 'back' : 'wait'
        }
        // Leave a pocket for the hook even if the previous retreat ended at the wall.
        if (move === 'hook' && !left.tile && right.tile <= 2 && right.due - match.tick > 2) {
            return right.tile === 1 ? 'back' : 'wait'
        }
        // Feet planted for both ticks of the stab and the hook.
        if (site === bird && right.due - match.tick <= 2) return 'wait'
        return distance(left, right) > 1 ? 'close' : 'wait'
    }
    // The ground marker, warning and run all share this forecast between ticks.
    let queued: Order | undefined
    let landing = 0
    let boot = 0
    function forecast(order: Order) {
        if (queued === order) return
        const after = match.preview(order, pursuit())
        landing = after.right.tile
        boot = after.left.tile
        queued = order
    }
    function step(order: Order) {
        queued = undefined
        const incoming = wheel?.stroke.job ?? move
        const bell = right.stroke === light
        const beats = right.due - match.tick
        const payment = left.food > 0 && order === 'eat' && move === 'toll' && beats === 1
        const kept = move === 'vow' && beats === 1 && bowed && order === 'wait'
        if (move === 'vow' && beats === 2) bowed = order === 'close'
        // A whole roll may be given away even in perfect health. The yard only eats when hurt.
        if (payment && left.hp === left.max) {
            spendRoll(left, match.tick + 1)
        }
        if (payment || kept) {
            right.due++
        }
        const push = drive && match.tick < right.openUntil && !pressed && order === 'close'
        const result = match.step(order, pursuit())
        if (push && distance(left, right) === 1 && right.hp) {
            pressed = true
            pushes++
        }
        const { a, b, tick } = result
        // One tile shelters the visitor from the full gust. The salt still lands.
        const stopped = incoming === 'charge' && b.contact === 'Short'
        const salted = incoming === 'fan' && b.contact === 'Short'
        if (salted) {
            b.damage = shelteredSalt
            left.hp = Math.max(0, left.hp - shelteredSalt)
        }
        let aid = 0
        let burst = false
        let turn = false
        let intervention = false
        if (wheel) {
            wheel.resolve(result)
        } else if (b.attempt || payment || kept) {
            if (payment || kept) {
                right.due = tick + moves[move].speed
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
                if (intact && ((incoming === 'bill' && b.contact === 'Short') || (incoming === 'knell' && a.first))) {
                    intervention = true
                    intact = false
                    aid = 12
                    right.due += 3
                }
                if (stopped) aid = 20
                right.hp = Math.max(0, right.hp - aid)
            }
            if (incoming === 'dig') {
                // Throw earth as far as the visitor's boots, at least two tiles out.
                bank = Math.min(left.tile, right.tile - 2)
                move = 'charge'
            } else if (incoming === 'charge') {
                if (stopped) {
                    stops++
                    pressed = false
                    right.openUntil = tick + 3
                    right.due += 3
                }
                bank = undefined
                move = 'dig'
            }
            count++
            if (site === gate) {
                move = sequence[count % sequence.length] ?? 'sweep'
            }
            if (site === bird) {
                move = incoming === 'fan' ? 'bill' : incoming === 'bill' ? 'hook' : 'fan'
            }
            if (site === shrine) {
                bowed = false
                move = incoming === 'toll' ? 'knell' : incoming === 'knell' ? 'vow' : 'toll'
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
        return { ...result, incoming, stopped, aid, turn, burst, payment, kept, intervention, bell, salted }
    }
    return {
        site,
        wheel,
        kit,
        match,
        left,
        right,
        step,
        // Preview the same simultaneous steps, including her hop and automatic pursuit.
        projectedGap(order: Order) {
            const { left, right } = match.preview(order, pursuit())
            return distance(left, right)
        },
        chargeEnd(order: Order) {
            forecast(order)
            return landing
        },
        projectedTile(order: Order) {
            forecast(order)
            return boot
        },
        get bank() {
            return bank
        },
        get open() {
            return Math.max(0, right.openUntil - match.tick)
        },
        drive,
        get pushes() {
            return pushes
        },
        get pressed() {
            return pressed
        },
        get driven() {
            // In Drive off her bar is nerve. She can also tire before the last push.
            return drive && (pushes >= driveGoal || !right.hp)
        },
        get stops() {
            return stops
        },
        get canAnswer() {
            return match.preview('answer', pursuit()).a.first
        },
        get tick() {
            return match.tick
        },
        get move() {
            return wheel?.stroke.job ?? move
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
        get intact() {
            return intact
        },
        get bowed() {
            return bowed
        },
        get caught() {
            return caught
        },
    }
}
export type Contest = ReturnType<typeof contest>
