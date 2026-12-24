/**
 * Five ways to use ten seconds, on the same floor, the same seeds and with the same hands. They differ in what they
 * want. A thousand runs take about a minute. Run: node tools/ten-second-hoard/src/bot.ts [runs]
 */
import { once } from 'node:events'
import { pathToFileURL } from 'node:url'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'

import { LIFT, burst, stepField, throwBack } from '../../../apps/lab/src/ten-second-hoard/field.ts'
import type { Field, Loot } from '../../../apps/lab/src/ten-second-hoard/field.ts'
import {
    BOSSES,
    GRAB_S,
    SLOTS,
    fight,
    isDoubled,
    leftABigOne,
    power,
} from '../../../apps/lab/src/ten-second-hoard/rules.ts'
import { createRng } from '../../../packages/core/src/rng.ts'
import type { Rng } from '../../../packages/core/src/rng.ts'

type Held = (Loot | null)[]

export interface Mind {
    name: string
    /** Seconds to look and decide before each move. Thinking about sets takes longer than spotting the biggest. */
    thinkS: number
    /** Share of the pieces on the floor it notices at each look. The big ones are always noticed. */
    notices: number
    /** How good this would be to hold. The bot takes the move that raises it most for the time it costs. */
    likes: (held: Held) => number
}

const sizes = (held: Held) => held.reduce((sum, piece) => sum + (piece?.size ?? 0), 0)

/** Power, and hope: two of a color are most of the way to three while there is still a hand free. */
function hope(held: Held): number {
    let best = power(held)
    const free = held.filter((piece) => piece === null).length
    for (let color = 0; color < 3; color++) {
        const of = held.filter((piece) => piece?.color === color)
        if (of.length === 2 && free >= 1) {
            best += 0.55 * sizes(of)
        } else if (of.length === 1 && free >= 2) {
            best += 0.25 * sizes(of)
        }
    }
    return best
}

export const SWEEPER: Mind = { name: 'takes whatever is nearest', thinkS: 0.25, notices: 1, likes: () => 0 }
export const GREEDY: Mind = { name: 'takes the biggest piece', thinkS: 0.25, notices: 0.4, likes: sizes }
export const BUILDER: Mind = { name: 'builds sets', thinkS: 0.45, notices: 0.4, likes: hope }
export const COLLECTOR: Mind = {
    name: 'sets of any size',
    thinkS: 0.35,
    notices: 0.4,
    likes: (held) => held.filter((piece) => piece !== null && isDoubled(held, piece.color)).length + hope(held) * 1e-3,
}

/** Someone new to it: builds sets, but slowly, and sees few of the pieces. For how hard the first runs are. */
export const NEWCOMER: Mind = { name: 'builds sets, slowly', thinkS: 1.1, notices: 0.12, likes: hope }

const MINDS: readonly Mind[] = [SWEEPER, GREEDY, COLLECTOR, BUILDER, NEWCOMER]

const HAND_UNITS_PER_S = 900
const TAP_S = 0.08

/** Ten seconds with one pair of hands. Returns what they hold at the end. */
export function grab(field: Field, mind: Mind, rng: Rng): Held {
    const held: Held = Array.from({ length: SLOTS }, () => null)
    const dt = 1 / 60
    let x = field.width / 2
    let y = field.height
    let readyS = 0.4 + mind.thinkS
    const next: { target: Loot | null; slot: number } = { target: null, slot: 0 }
    while (field.nowS + dt < GRAB_S) {
        stepField(field, dt)
        if (field.nowS < readyS) {
            continue
        }
        const { target, slot } = next
        if (target !== null) {
            // The hand has arrived. A swap throws the old piece back first.
            const old = held[slot] ?? null
            if (old !== null) {
                throwBack(field, old, ((slot + 0.5) / SLOTS) * field.width, rng)
            }
            target.where = 'held'
            held[slot] = target
            x = target.x
            y = target.y
            next.target = null
            readyS = field.nowS + mind.thinkS
            continue
        }
        let best = 1e-3
        const now = mind.likes(held)
        for (const piece of field.loot) {
            if (piece.where !== 'field' || (piece.size < 4 && !rng.chance(mind.notices))) {
                continue
            }
            const reachS = Math.hypot(piece.x - x, piece.y - piece.z * LIFT - y) / HAND_UNITS_PER_S + TAP_S
            for (let i = 0; i < SLOTS; i++) {
                const old = held[i] ?? null
                if (old === null && held.indexOf(null) !== i) {
                    continue
                }
                held[i] = piece
                // Without a wish of its own (the sweeper), any piece for an empty hand will do.
                const gain = mind.likes(held) - now + (mind === SWEEPER && old === null ? 1 : 0)
                held[i] = old
                const costS = mind.thinkS + reachS + (old === null ? 0 : 0.35)
                if (gain / costS > best && field.nowS + costS < GRAB_S) {
                    best = gain / costS
                    next.target = piece
                    next.slot = i
                    readyS = field.nowS + costS - mind.thinkS
                }
            }
        }
        if (next.target === null) {
            readyS = field.nowS + 0.15
        }
    }
    return held
}

export interface Run {
    /** Fights won, 0 to 5. */
    wins: number
    /** Power taken into each fight. */
    powers: number[]
    /** Rounds that ended with a set in hand and a big piece left on the floor. */
    left: number
}

export function play(seed: number, mind: Mind): Run {
    const run: Run = { wins: 0, powers: [], left: 0 }
    for (let round = 0; round + 1 < BOSSES.length; round++) {
        const [dead, next] = [BOSSES[round], BOSSES[round + 1]]
        if (dead === undefined || next === undefined) {
            break
        }
        const rng = createRng(seed).fork(`round ${round}`)
        const field = burst(dead, 390, 650, rng.fork('burst'))
        const held = grab(field, mind, rng.fork('hands'))
        run.powers.push(power(held))
        const bigs = field.loot.filter((piece) => piece.where === 'field' && piece.size === 4).length
        run.left += leftABigOne(held, bigs) ? 1 : 0
        if (!fight(held, next, rng.fork('fight')).won) {
            break
        }
        run.wins += 1
    }
    return run
}

const mean = (list: readonly number[]) => list.reduce((sum, x) => sum + x, 0) / Math.max(1, list.length)
const percent = (share: number) => `${(share * 100).toFixed(0)}%`

export function playAll(runs: number, mind: Mind): Run[] {
    return Array.from({ length: runs }, (_, i) => play(i + 1, mind))
}

/** The runs of a mind, worked out in a thread of its own. */
async function playBeside(runs: number, index: number): Promise<Run[]> {
    const worker = new Worker(new URL(import.meta.url), { workerData: { runs, index } })
    const message: unknown[] = await once(worker, 'message')
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the last lines of this file sent it
    return message[0] as Run[]
}

function line(mind: Mind, played: readonly Run[]): string {
    const beaten = [1, 2, 3, 4, 5].map((n) => percent(played.filter((run) => run.wins >= n).length / played.length))
    const powers = [0, 1, 2, 3, 4].map((i) => mean(played.flatMap((run) => run.powers[i] ?? [])).toFixed(1))
    const left = percent(mean(played.map((run) => run.left / run.powers.length)))
    const wins = mean(played.map((run) => run.wins)).toFixed(2)
    return [
        `${mind.name.padEnd(26)} beats 1 to 5: ${beaten.join(' ')}`,
        `mean wins ${wins}`,
        `power ${powers.join(' ')}`,
        `left a big one ${left}`,
    ].join('   ')
}

async function report(runs: number): Promise<void> {
    const all = await Promise.all(MINDS.map((_, index) => playBeside(runs, index)))
    console.log(`${runs} runs, the same seeds for all`)
    for (const [i, mind] of MINDS.entries()) {
        console.log(line(mind, all[i] ?? []))
    }
    const greedy = all[MINDS.indexOf(GREEDY)] ?? []
    const gap = (all[MINDS.indexOf(BUILDER)] ?? []).map((run, i) => run.wins - (greedy[i]?.wins ?? 0))
    const [ahead, even] = [gap.filter((d) => d > 0).length / runs, gap.filter((d) => d === 0).length / runs]
    console.log(
        `Sets against biggest: further ${percent(ahead)}, equal ${percent(even)}, less ${percent(1 - ahead - even)}`,
    )
}

if (!isMainThread) {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- playBeside, above, sent it
    const { runs, index } = workerData as { runs: number; index: number }
    const mind = MINDS[index]
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a Node thread has no origin
    parentPort?.postMessage(mind === undefined ? [] : playAll(runs, mind))
} else if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    await report(Number(process.argv[2] ?? 1000))
}
