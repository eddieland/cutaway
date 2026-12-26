import { pathToFileURL } from 'node:url'

import { bend } from '../../../apps/lab/src/last-of-a-thousand/course.ts'
import { Race } from '../../../apps/lab/src/last-of-a-thousand/race.ts'

/** A glance through traffic. Score gaps within reach, including where cars in the way are headed. */
function cost(race: Race, x: number, turn: number): number {
    const p = race.player
    const reach = Math.abs(x - p.x)
    let risk = reach * 0.8 - turn * x * 0.44
    let wake = 0
    for (let i = Math.max(0, race.cars.length - race.place - 5); i < race.cars.length; i++) {
        const c = race.cars[i]
        if (!c || c.s - p.s > 48) {
            break
        }
        const gap = c.s - p.s
        if (gap < -5) {
            continue
        }
        const closing = Math.max(4, p.speed - c.speed + 3)
        const before = Math.max(0, (gap - 4.4) / closing)
        const meet = Math.max(0, gap / closing)
        const predict = c.x + Math.sin(c.yaw) * c.speed * Math.min(0.35, meet)
        const clearance = Math.abs(x - predict)
        if (before < 0.91) {
            const blocked = Math.max(0, 1.95 - clearance)
            risk += blocked * (0.91 - before) ** 2 * 12
        }
        if (gap > 12 && before > 0.36 && gap < 36 && race.draft < 0.6) {
            wake = Math.max(wake, 1.55 - clearance)
        }
    }
    return risk - wake
}

/** Inputs only. Let the car drift into a wake, then pull clear and take the inside if it is open. */
export function drive(race: Race): void {
    const p = race.player
    const turn = bend(p.s + 24) * 170
    let best = Infinity
    let target = 0
    for (let i = -20; i <= 20; i++) {
        const x = i * 0.35
        const score = cost(race, x, turn)
        if (score < best) {
            best = score
            target = x
        }
    }
    race.step((target - p.x) * 0.72 + turn * 0.29 - p.yaw * 1.3, 0)
}

/** Avoid the grass. Otherwise keep the wheel straight, regardless of traffic. */
export function cruise(race: Race): void {
    const { x } = race.player
    race.step(Math.abs(x) > 5 ? -0.5 * Math.sign(x) : 0, 0)
}

export function play(seed: number, bot: (race: Race) => void): number {
    const race = new Race(seed)
    while (race.timeS < 180) {
        bot(race)
    }
    return race.place
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    const n = Number(process.argv[2] ?? 50)
    if (!Number.isSafeInteger(n) || n <= 0) {
        throw new Error('Expected a positive number of seeds')
    }
    const good: number[] = []
    const careless: number[] = []
    for (let i = 1; i <= n; i++) {
        good.push(play(i, drive))
        careless.push(play(i, cruise))
    }
    for (const places of [good, careless]) {
        const sorted = places.toSorted((a, b) => a - b)
        const mean = places.reduce((sum, value) => sum + value, 0) / n
        const median = ((sorted[Math.floor((n - 1) / 2)] ?? 0) + (sorted[Math.floor(n / 2)] ?? 0)) / 2
        const firsts = places.filter((place) => place === 1).length
        console.log(
            `${places === good ? 'Gap finder' : 'Cruiser'} mean place ${mean.toFixed(1)}, median ${median}, ` +
                `best ${sorted[0]}, worst ${sorted.at(-1)}, first in ${firsts} races`,
        )
    }
    const leads = careless.map((place, i) => place - (good[i] ?? 0))
    const wins = leads.filter((lead) => lead > 0).length
    const smallest = leads.reduce((a, b) => Math.min(a, b))
    console.log(`Gap finder ahead in ${wins} of ${n}, smallest lead ${smallest} places`)
}
