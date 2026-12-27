/**
 * Regenerates `test/fixtures/battle-vectors.json`: the outcomes of the plain
 * resolver, pinned.
 *
 * These vectors were computed once, by the resolver as it stood before
 * techniques existed, and they are the mechanical half of "a creature that
 * learned nothing fights exactly as it did" (techniques spec, "Innate-only
 * battles are the plain resolver"). The test replays every entry with both
 * sides knowing only a neutral technique -- `power` `scale`, `accuracy` 0,
 * `tempo` `scale` -- and asserts the same winner and the same draw count.
 *
 * So: do not run this to make a failing test pass. A vector moves only in a
 * commit that deliberately changes battle resolution or a `battle.*` tuning
 * key and says so, the way the shrine's origin vectors move.
 *
 * `pnpm tsx tools/battle-vectors.ts`
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import type { StatId } from '@content/schema/index.ts'
import { STAT_IDS } from '@content/schema/index.ts'
import { loadContent } from '@content/validate.ts'
import type { Combatant, Stats } from '@sim/index.ts'
import { resolveBattle } from '@sim/index.ts'
import { nextInt, seedRng } from '@sim/rng.ts'

interface Block {
    readonly name: string
    readonly stats: Stats
}

function block(name: string, values: readonly number[]): Block {
    const stats: Record<StatId, number> = { might: 0, guard: 0, pace: 0, wit: 0, grit: 0, poise: 0 }
    for (const [index, stat] of STAT_IDS.entries()) {
        stats[stat] = values[index] ?? 0
    }
    return { name, stats }
}

/**
 * Eight archetypes, one per stat plus an even one and a frail one. Between
 * them they cover the branches the resolver has: a guard wall drives damage
 * to its floor, a sprinter takes several actions per exchange, a sage sits at
 * the hit ceiling and a dull one at the floor, and the frail block dies in a
 * couple of blows.
 *
 * Order is might, guard, pace, wit, grit, poise.
 */
const BLOCKS: readonly Block[] = [
    block('even', [40, 40, 40, 40, 40, 40]),
    block('bruiser', [80, 20, 35, 30, 45, 20]),
    block('wall', [25, 90, 20, 25, 60, 30]),
    block('sprinter', [35, 25, 90, 35, 30, 40]),
    block('sage', [30, 30, 35, 90, 30, 45]),
    block('tank', [30, 45, 25, 25, 95, 35]),
    block('dancer', [30, 35, 45, 30, 30, 90]),
    block('frail', [15, 10, 18, 12, 8, 10]),
]

/** The three corners a challenger is measured against, by name. */
const OPPONENTS: readonly string[] = ['even', 'wall', 'sprinter']

/** Below and above `battle.fatiguePenalty.threshold`, so both branches run. */
const FATIGUES: readonly number[] = [0, 70]

const SEEDS: readonly number[] = [1, 7]

interface Vector {
    readonly challenger: { readonly name: string; readonly stats: Stats; readonly fatigue: number }
    readonly opponent: { readonly name: string; readonly stats: Stats }
    readonly seed: number
    readonly winner: string
    /** RNG draws the battle consumed, which is its action count. */
    readonly draws: number
}

/**
 * A side knowing only the innate blow, which is the `power = scale`,
 * `accuracy = 0`, `tempo = scale` case and so the pre-technique fighter
 * exactly. The vectors are the plain resolver's, and this is what plain means.
 */
function plain(stats: Stats, fatigue: number, content: ReturnType<typeof loadContent>): Combatant {
    const blow = content.techniques.find((candidate) => candidate.innate && candidate.class === 'strike')
    if (blow === undefined) {
        throw new Error('battle-vectors: content has no innate attack')
    }
    return { stats, fatigue, techniques: [blow], stance: 'strike' }
}

function findBlock(name: string): Block {
    const found = BLOCKS.find((candidate) => candidate.name === name)
    if (found === undefined) {
        throw new Error(`battle-vectors: no block named '${name}'`)
    }
    return found
}

/**
 * Draws between two states, by stepping the first until it matches. A battle
 * takes at most `battle.maxActions` of them, so the walk is bounded and the
 * count is exact rather than inferred.
 */
function drawsBetween(before: readonly number[], after: readonly number[], scale: number, limit: number) {
    let state = before
    for (let draws = 0; draws <= limit; draws += 1) {
        if (JSON.stringify(state) === JSON.stringify(after)) {
            return draws
        }
        state = nextInt(state, 0, scale - 1)[1]
    }
    throw new Error('battle-vectors: draw count exceeded battle.maxActions')
}

function main(): void {
    const content = loadContent()
    const { tuning } = content
    const vectors: Vector[] = []

    for (const challenger of BLOCKS) {
        for (const opponentName of OPPONENTS) {
            const opponent = findBlock(opponentName)
            for (const [index, seed] of SEEDS.entries()) {
                const fatigue = FATIGUES[index % FATIGUES.length] ?? 0
                const rng = seedRng(seed)
                const outcome = resolveBattle(
                    plain(challenger.stats, fatigue, content),
                    plain(opponent.stats, 0, content),
                    tuning,
                    rng,
                )
                vectors.push({
                    challenger: { name: challenger.name, stats: challenger.stats, fatigue },
                    opponent: { name: opponent.name, stats: opponent.stats },
                    seed,
                    winner: outcome.winner,
                    draws: drawsBetween(rng, outcome.rng, tuning.scale, tuning.battle.maxActions),
                })
            }
        }
    }

    // Two stalls, which the cross product above cannot produce: two walls that
    // cannot hurt each other run out of actions, and two statues never act at
    // all. Both end on the hit-point fraction, and an exact tie goes to the
    // house.
    const wall = findBlock('wall')
    const statue = block('statue', [10, 10, 0, 10, 10, 10])
    for (const [challenger, opponent] of [
        [wall, wall],
        [statue, statue],
    ] as const) {
        const rng = seedRng(3)
        const outcome = resolveBattle(
            plain(challenger.stats, 0, content),
            plain(opponent.stats, 0, content),
            tuning,
            rng,
        )
        vectors.push({
            challenger: { name: challenger.name, stats: challenger.stats, fatigue: 0 },
            opponent: { name: opponent.name, stats: opponent.stats },
            seed: 3,
            winner: outcome.winner,
            draws: drawsBetween(rng, outcome.rng, tuning.scale, tuning.battle.maxActions),
        })
    }

    const path = join('test', 'fixtures', 'battle-vectors.json')
    writeFileSync(path, `${JSON.stringify({ tuningVersion: tuning.version, vectors }, null, 2)}\n`, 'utf8')
    console.log(`battle-vectors: ${String(vectors.length)} entries -> ${path}`)
}

main()
