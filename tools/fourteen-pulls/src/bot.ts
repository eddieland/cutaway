import { pathToFileURL } from 'node:url'

import { CASTS_S, MOVES, OPPOSITE, Raid } from '../../../apps/lab/src/fourteen-pulls/raid.ts'
import type { Move } from '../../../apps/lab/src/fourteen-pulls/raid.ts'
import { createRng } from '../../../packages/core/src/rng.ts'

const STEP_S = 1 / 30
const SCORE = ['Fixed pyre', 'Fixed crown', 'Fixed fault', 'Fixed pinch', 'Random', 'Teach and betray'] as const
type Plan = (typeof SCORE)[number]

export function play(seed: number, plan: Plan, keepSixthOpener = false) {
    const raid = new Raid(seed)
    const rng = createRng(seed).fork('boss')
    const fixed = new Map<Plan, Move>([
        ['Fixed pyre', 'pyre'],
        ['Fixed crown', 'crown'],
        ['Fixed fault', 'fault'],
        ['Fixed pinch', 'pinch'],
    ])
    while (raid.phase !== 'fallen') {
        const choose = (slot: number): Move => {
            if (plan === 'Random') {
                return MOVES[rng.int(MOVES.length)] ?? 'pyre'
            }
            if (plan !== 'Teach and betray') {
                return fixed.get(plan) ?? 'pyre'
            }
            const repeat = MOVES[(slot + Math.floor(raid.pull / 3)) % MOVES.length] ?? 'pyre'
            const habit = raid.habits[slot]
            if (!habit?.move) {
                return repeat
            }
            if (slot === 0 && (raid.pull <= 5 || (keepSixthOpener && raid.pull === 6))) {
                return habit.move
            }
            if (raid.pull === 2 && slot % 2 === 1) {
                return OPPOSITE[habit.move]
            }
            if (raid.pull === 3 && slot === 4) {
                return OPPOSITE[habit.move]
            }
            return habit.streak >= 2 ? OPPOSITE[habit.move] : habit.move
        }
        raid.start('pyre')
        let slot = -1
        while (raid.phase === 'raid') {
            if (raid.plays.length !== slot && raid.plays.length < CASTS_S.length) {
                slot = raid.plays.length
                raid.queued = choose(slot)
            }
            raid.step(STEP_S)
        }
    }
    return raid
}

function main(count: number) {
    let together = 0
    let switchedHits = 0
    let repeatedHits = 0
    let switchedTraps = 0
    for (const plan of SCORE) {
        const pulls: number[] = []
        let traps = 0
        for (let seed = 1; seed <= count; seed += 1) {
            const raid = play(seed, plan)
            pulls.push(raid.pull)
            traps += raid.traps
            if (plan === 'Teach and betray') {
                const switched = raid.attempts[5]?.opener
                const repeated = play(seed, plan, true).attempts[5]?.opener
                if (switched && repeated) {
                    together += 1
                    switchedHits += switched.hits
                    repeatedHits += repeated.hits
                    switchedTraps += switched.trapped
                }
            }
        }
        const sorted = pulls.toSorted((a, b) => a - b)
        const mean = pulls.reduce((a, b) => a + b, 0) / count
        const median = ((sorted[Math.floor((count - 1) / 2)] ?? 0) + (sorted[Math.floor(count / 2)] ?? 0)) / 2
        console.log(plan, mean.toFixed(2), median, sorted[0], sorted.at(-1), (traps / count).toFixed(1))
    }
    if (together > 0) {
        console.log(
            `Sixth opener, ${together} matched seeds: ${(switchedHits / together).toFixed(2)} hits on switch ` +
                `(${(switchedTraps / together).toFixed(2)} fooled), ${(repeatedHits / together).toFixed(2)} on repeat`,
        )
    }
}

const script = process.argv[1]
if (script && import.meta.url === pathToFileURL(script).href) {
    const count = Number(process.argv[2] ?? 200)
    if (!Number.isSafeInteger(count) || count < 1) {
        throw new Error('Provide a positive seed count')
    }
    main(count)
}
