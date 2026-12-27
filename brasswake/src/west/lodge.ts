import { bagSize } from '../bag/carry.ts'
import type { Pack } from './cargo.ts'
import { braid, coins, fibre, fish, itemNames, logs, roll, trophyStart } from './cargo.ts'

export const keeper = 44
export const saltBell = trophyStart
export const supper = 7
export const basket = 9
export const dawn = 135
export const evening = (time: number) => time % 180 >= 45 && time % 180 < dawn

// A long load is unambiguous on either side of the lamp. Once the ladder stands,
// the only freight that can occupy its place on the shoulder or road is the bar.
export function lodgings() {
    return {
        stage: 0, nightRate: 0, bell: false, chest: itemNames.map(() => 0), bed: false, served: false,
    }
}
export type Lodgings = ReturnType<typeof lodgings>

// Keep interrupted lots. Only the last stroke at the jig or the house commits a conversion.
export const runs = {
    coppice: { item: logs, count: 5, interval: 20, tool: 0 },
    cast: { item: fish, count: 4, interval: 30, tool: 1 },
    boards: { item: logs, count: 4, interval: 20, tool: 0 },
} as const
export type Run = keyof typeof runs
export const isRun = (job: string): job is Run => Object.hasOwn(runs, job)

const pair = { ...runs.cast, count: 2 }
export function orderFor(job: Run, inn: Lodgings) {
    return job === 'cast' && inn.stage === 3 ? pair : runs[job]
}
export function nextCut(job: Run, bag: number[], inn: Lodgings) {
    const { item, count } = orderFor(job, inn)
    if ((bag[item] ?? 0) < count) return item
    return job === 'boards' && !bag[fibre] ? fibre : undefined
}

export const deliveries = {
    stack: { stage: 0, item: logs, count: 5, ticks: 40 },
    peat: { stage: 0, item: braid, count: 1, ticks: 8 },
    chowder: { stage: 1, item: fish, count: 4, ticks: 50 },
    bread: { stage: 1, item: roll, count: 2, ticks: 8 },
    hang: { stage: 2, item: -1, count: 1, ticks: 30 },
    balance: { stage: 2, item: saltBell, count: 1, ticks: 8 },
} as const
export type Delivery = keyof typeof deliveries
export const isDelivery = (job: string): job is Delivery => Object.hasOwn(deliveries, job)

export function supplied(job: Delivery, inn: Lodgings, pack: Pack) {
    const { stage, item, count } = deliveries[job]
    return inn.stage === stage && (item < 0 ? pack.shoulder : !pack.shoulder && (pack.bag[item] ?? 0) >= count)
}

export function deliver(job: Delivery, inn: Lodgings, pack: Pack) {
    if (!supplied(job, inn, pack)) return false
    const { item, count } = deliveries[job]
    if (item < 0) pack.shoulder = false
    else pack.take(item, count)
    if (job === 'balance') inn.bell = true
    inn.stage++
    return true
}

// The keeper puts away a whole kind at a time. Tools always stay with their owner.
// Delivery to the lodge secures loose goods, just like crossing the town wall.
export function transfer(inn: Lodgings, pack: Pack, item: number, withdraw: boolean) {
    if (!Number.isInteger(item) || item < logs || item >= inn.chest.length) return false
    const held = inn.chest[item] ?? 0
    if (withdraw) {
        const amount = item === coins ? held : Math.min(held, bagSize - pack.places())
        if (!amount || !pack.add(item, amount, true)) return false
        inn.chest[item] = held - amount
    } else {
        const amount = pack.bag[item] ?? 0
        if (!amount || !pack.take(item, amount)) return false
        inn.chest[item] = held + amount
    }
    return true
}
