/** node tools/fourteen-pulls/src/bot.ts */
import { pathToFileURL } from 'node:url'

import { createRng } from '@cutaway/core'

import { Fight, MOVES, REVERSE } from '../../../apps/lab/src/fourteen-pulls/fight.ts'
import type { Move } from '../../../apps/lab/src/fourteen-pulls/fight.ts'

export type Plan = 'repeat' | 'random' | 'betray'

export function play(seed: number, plan: Plan, trace = false): number {
    const fight = new Fight(seed)
    const dice = createRng(seed).fork('boss')
    let move: Move = MOVES[seed % MOVES.length] ?? 'Slam'
    while (fight.pull <= 100) {
        let log = ''
        while (!fight.over) {
            fight.prepare()
            if (plan === 'random') {
                move = MOVES[dice.int(MOVES.length)] ?? 'Slam'
            } else if (plan === 'betray' && fight.guess) {
                move = REVERSE[fight.guess]
            }
            fight.cast(move)
            fight.strike()
            if (trace) {
                log += ` ${move.slice(0, 2)}${fight.hits}${fight.traps ? '!' : ''}`
            }
        }
        if (trace) {
            console.log(fight.pull, log, fight.hp.toFixed(1), fight.alive)
        }
        if (!fight.hp) {
            return fight.pull
        }
        fight.regroup()
    }
    throw new Error('Guild never won')
}

/** Play the same five pulls twice. Force Slam only on the opener, otherwise punish any prediction. */
function opener(seed: number, sixth: Move): number | null {
    const fight = new Fight(seed)
    while (fight.pull < 6) {
        let move: Move = 'Slam'
        while (!fight.over) {
            fight.prepare()
            if (fight.beat && fight.guess) {
                move = REVERSE[fight.guess]
            }
            fight.cast(move)
            fight.strike()
        }
        if (!fight.hp) {
            return null
        }
        fight.regroup()
    }
    fight.prepare()
    fight.cast(sixth)
    fight.strike()
    return fight.hits
}

const seeds = Array.from({ length: 200 }, (_, i) => i + 1)

export function compareOpeners() {
    let pairs = 0
    let slam = 0
    let ring = 0
    for (const seed of seeds) {
        const same = opener(seed, 'Slam')
        const switchToRing = opener(seed, 'Ring')
        if (same !== null && switchToRing !== null) {
            pairs++
            slam += same
            ring += switchToRing
        }
    }
    return { pairs, slam, ring }
}

export function score(plan: Plan) {
    const runs = seeds.map((seed) => play(seed, plan)).toSorted((a, b) => a - b)
    const mean = runs.reduce((a, b) => a + b, 0) / runs.length
    return { mean, p10: runs[19], median: ((runs[99] ?? 0) + (runs[100] ?? 0)) / 2, p90: runs[179] }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    console.log('Defeating pull, seeds 1–200')
    for (const plan of ['repeat', 'random', 'betray'] as const) {
        console.log(plan, score(plan))
        if (process.argv[2]) {
            play(Number(process.argv[2]), plan, true)
        }
    }
    console.log('Pull six, total hits on the opener', compareOpeners())
}
