/** node tools/boombloom/src/bot.ts */
import { createRng } from '@cutaway/core'

import { resolve, start, suggest } from '../../../apps/lab/src/boombloom/battle.ts'
import { at, Drums, patterns } from '../../../apps/lab/src/boombloom/clock.ts'
import type { Order } from '../../../apps/lab/src/boombloom/clock.ts'

const orders: Order[] = ['March', 'Strike', 'Guard', 'Bloom']
const profiles = {
    blind: { jitterSec: 0.035, readsCues: false },
    loose: { jitterSec: 0.165, readsCues: true },
    both: { jitterSec: 0.035, readsCues: true },
}

function run(seed: number, profile: keyof typeof profiles) {
    const { jitterSec, readsCues } = profiles[profile]
    const drums = new Drums()
    const choices = createRng(seed).fork('choices')
    const taps = createRng(seed).fork('taps')
    let s = start(seed)
    let misses = 0
    while (!s.done) {
        // Everyone follows the four opening calls. The blind drummer then picks uniformly
        // from legal orders. The others know only what's visible, never a future state.
        const order = readsCues || s.turn < 4 ? suggest(s) : (orders[choices.int(orders.length)] ?? 'March')
        const first = s.turn * 8
        for (let i = 0; i < 4; i++) {
            drums.hit(Number(patterns[order][i]), at(first + i) + taps.range(-jitterSec, jitterSec))
        }
        const call = drums.call(first)
        if (call.order === 'Miss') {
            misses++
        }
        s = resolve(s, call)
    }
    return { ...s, misses }
}

export function trials(profile: keyof typeof profiles) {
    const runs = Array.from({ length: 256 }, (_, seed) => run(seed, profile))
    const mean = (key: 'score' | 'misses' | 'crowns' | 'kills') =>
        runs.reduce((sum, s) => sum + s[key], 0) / runs.length
    const scores = runs.map((s) => s.score)
    return {
        profile,
        seeds: runs.length,
        score: mean('score'),
        min: Math.min(...scores),
        max: Math.max(...scores),
        misses: mean('misses'),
        kills: mean('kills'),
        crowns: mean('crowns'),
        allThree: runs.filter((s) => s.crowns === 3).length,
    }
}

if (import.meta.main) {
    console.table([trials('blind'), trials('loose'), trials('both')])
}
