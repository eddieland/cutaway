import { baseDamage, distance, flareCharge, maxDamage, readyRolls, rollHealth } from '../combat/bout.ts'
import type { Order } from '../combat/bout.ts'
import { bird, kits, shelteredSalt } from './road.ts'
import type { Contest } from './road.ts'

export function orderAvailable(g: Contest, order: Order) {
    const a = g.left
    switch (order) {
        case 'answer':
            return !g.wheel && a.bells > 0 && !a.muted && a.weapon === a.home
        case 'eat':
            return a.food > 0 && (a.hp < a.max || (g.move === 'toll' && g.right.due - g.tick === 1))
        case 'flare':
            return (!g.wheel || g.move === 'recoil') && a.charge === flareCharge && !a.armed
        case 'back':
            return a.tile > 0
        default:
            return true
    }
}

export function shelter(g: Contest, order: Order) {
    const { bank } = g
    if (bank === undefined) return ''
    if (bank === 0) return 'Bank at the edge'
    const tile = g.projectedTile(order)
    if (order !== 'wait') {
        if (tile < bank) return 'Next · behind bank'
        return tile === bank ? 'Next · on bank' : 'Next · exposed'
    }
    const steps = g.left.tile - bank + 1
    if (steps <= 0) return tile < bank ? 'Behind bank' : 'Auto steps onto bank'
    return steps === 1 ? 'On bank · 1 step to cover' : `Exposed · ${steps} steps to cover`
}

function cue(order: Order, text: string) {
    return { order, text }
}

export function guidance(g: Contest) {
    const { left, right, move } = g
    const n = right.due - g.tick
    const gap = distance(left, right)
    const after = g.site === bird ? g.projectedGap('wait') : 0
    if (move === 'dig') {
        if (g.open && g.drive && !g.pressed) return cue('close', 'Close now · drive her off the road')
        if (n === 1 && g.projectedGap('wait') === 1) return cue('back', 'Back now · clear her tusks')
        if (left.tile < 2 && n > 1 && !g.open) return cue('close', 'Close · leave room behind you')
        if (n === 2) return cue('wait', gap === 1 ? 'Wait · Back next tick' : 'The tusks cut up close')
    }
    if (move === 'charge' && g.bank !== undefined) {
        const bank = g.bank
        if (bank === 0) return cue('wait', 'No room · Close before the next dig')
        if (n <= 2) {
            if (g.projectedTile('wait') < bank) return cue('wait', 'Wait · the bank is between you')
            if (!left.tile) return cue('wait', 'At the edge · Bow can hold ground')
            if (left.tile >= bank + n) return cue('wait', 'Too late · Back as her tail lifts')
            return cue('back', left.tile > bank ? 'Back now · again next tick' : 'Back now · 1 step behind the bank')
        }
        if (n === 3 && left.tile >= bank) return cue('wait', 'Back when her tail goes up')
    }
    if ((move === 'dig' || move === 'charge') && left.hp <= left.max - rollHealth && orderAvailable(g, 'eat')) {
        return cue('eat', 'Eat now · recover 8 health')
    }
    if (move === 'fan' && (n <= 2 || gap > 1)) {
        if (after === 1) {
            return cue(
                'wait',
                n === 1 ? `Hold at 1 · salt stings for ${shelteredSalt}` : 'Hold at 1 · stay under her wings',
            )
        }
        if (n === 1 && g.projectedGap('close') > 1) return cue('wait', 'Too far · Close earlier next time')
        return cue('close', n === 2 ? 'Close now · follow her hop' : 'Close now · get under her wings')
    }
    if (n <= 2 && move === 'bill') {
        if (after >= 3) return cue('wait', 'Hold · clear of the bill')
        if (gap + left.tile < 3) return cue('wait', 'At the wall · no room to clear the bill')
        if (n === 1 && g.projectedGap('back') < 3) return cue('wait', 'Too late · Back on both warning ticks')
        return cue('back', gap === 1 ? 'Back now · Back next tick too' : 'Back now · clear the bill')
    }
    if (n <= 2 && move === 'hook') {
        if (after === 2) return cue('wait', 'Hold at 2')
        if (after > 2) return cue('close', 'Close now · aim for 2')
        return left.tile > 0 ? cue('back', 'Back now · aim for 2') : cue('wait', 'At the wall · no room to Back')
    }
    if (move === 'toll' && n === 1 && left.food) return cue('eat', 'Eat now · pay one roll')
    if (move === 'vow' && n <= 2) {
        return n === 2
            ? cue('close', 'Close now · bow to the shrine')
            : cue('wait', g.bowed ? 'Hold · leave this tick empty' : 'Missed the bow · leave this tick empty')
    }
    if (move === 'knell' && n === 1 && left.hp > maxDamage(right) && g.canAnswer) {
        const effect = g.intact ? 'can drop the beam' : 'strike first'
        return cue('answer', `Answer now · ${effect} · risk ${baseDamage(right)}–${maxDamage(right)}`)
    }
    if (g.site === bird && left.hp <= left.max - rollHealth && orderAvailable(g, 'eat')) {
        return cue('eat', 'Eat now · recover 8 health')
    }
    if (orderAvailable(g, 'flare')) return cue('flare', 'Flare now · boost your next strike')
    if (move === 'toll') {
        if (!left.food) return cue('wait', 'Both rolls spent · expect the toll')
        return cue('wait', n === 2 ? 'Hold this tick · Eat on the toll' : 'Save your rolls for the toll')
    }
    if (move === 'knell' && n <= 2) {
        if (n === 2) return cue('wait', 'Hold this tick · Knell lands next')
        if (!orderAvailable(g, 'answer')) return cue('wait', 'No Answer ready · expect a hit')
        return cue('wait', g.canAnswer ? 'Low health · leave the bell quiet' : 'Out of reach · leave the bell quiet')
    }
    return undefined
}

// Read the options as they were before the fatal tick spent bread, bells or health.
export function fallLesson(g: Contest, order: Order, paid: number) {
    const { move, left, right, kit } = g
    const loan =
        kit.level < kits[4].level || kit.build !== kits[4].build
            ? 'Try the level 40 mail loan at the offer.'
            : `Try ${left.home === 'Blade' ? 'Bow' : 'Blade'} at the offer.`
    switch (move) {
        case 'dig':
            return order === 'close'
                ? 'You stepped into her lifting tusks instead of backing clear.'
                : 'You stayed within reach when she dug, so Back as her tusks dip.'
        case 'charge': {
            const at = g.projectedTile(order)
            if (g.bank === 0) return 'You let her dig at the edge, leaving no room behind the bank.'
            if (order === 'answer') return 'You rang into her charge with no bank between you.'
            if (at === g.bank) return 'You stood on the bank and needed one more step Back to get behind it.'
            if (at > left.tile) return 'You stepped toward her as she charged instead of getting behind the bank.'
            return 'You stayed on her side of the bank when her tail went up.'
        }
        case 'toll':
            if (left.food) return 'Spend a roll on the tick the toll lands.'
            return paid < readyRolls
                ? 'Save your rolls for the toll. Eating early still spends one.'
                : `You spent both rolls paying tolls. ${loan}`
        case 'knell':
            if (order === 'answer')
                return 'Leave the bell quiet at low health. Answer lets Knell hit back if the shrine survives.'
            return loan
        case 'vow':
            return g.bowed
                ? 'After the bow, leave the last tick empty.'
                : 'Bow with Close when the Vow has two ticks left.'
        case 'fan':
            return g.projectedGap(order) === 1
                ? `Salt still stings at one apart. ${loan}`
                : 'Start closing before the wings open. Aim for a gap of one.'
        case 'bill':
            return distance(left, right) + left.tile < 3
                ? 'At the wall. Leave room to Back before Needle bill.'
                : 'Make three tiles of space. Start backing up when the bill has two ticks left.'
        case 'hook':
            return !left.tile && g.projectedGap('wait') < 2
                ? 'At the wall. Make room to reach a gap of two before Hook step.'
                : 'Aim for a gap of two on Hook step.'
        default:
            return loan
    }
}
