/**
 * The breeds mode: is each breed best at something, and does any of them sweep
 * the field?
 *
 * Every breed's centre is raised in the same eight ways on the same seeds:
 * balanced, one focus for each drill, and one stance for each technique class. That gives a
 * list of measures, and every measure is a sentence a player could say. "None
 * climbs higher in a strike stance." "None gets as much poise." "None has so
 * little it is bad at."
 *
 * A breed leads a measure when its mean is ahead of every other breed's by
 * `BREED_LEAD_MIN`. A measure that all breeds share has no leader, so a tie
 * makes nobody the best.
 */
import type { Content } from '@content/schema/index.ts'
import { STAT_IDS, TECHNIQUE_CLASSES } from '@content/schema/index.ts'
import type { Policy } from '@policies/index.ts'
import { balanced, focus, focusName, stance, stanceName } from '@policies/index.ts'
import { reduce } from '@sim/index.ts'

import type { AssertionResult } from './assertions.ts'
import { breedAssertions } from './assertions.ts'
import { runLifecycleFrom } from './run.ts'
import { accessState, runPolicy } from './sweep.ts'
import { BREED_LEAD_MIN } from './targets.ts'

const MILLI = 1000

/** One measure: every breed's mean, in thousandths, and who leads it. */
export interface BreedMeasure {
    readonly measure: string
    readonly means: Readonly<Record<string, number>>
    readonly leader: string | null
}

export interface BreedsResult {
    readonly measures: readonly BreedMeasure[]
    /** The measures that each breed leads. */
    readonly leads: Readonly<Record<string, readonly string[]>>
    readonly assertions: readonly AssertionResult[]
}

const meanMilli = (values: readonly number[]): number =>
    values.length === 0 ? 0 : Math.trunc((values.reduce((sum, value) => sum + value, 0) * MILLI) / values.length)

/** Who is ahead of everybody else by the margin, or nobody. */
export function leaderOf(means: Readonly<Record<string, number>>): string | null {
    const [first, second] = Object.entries(means).toSorted(([, a], [, b]) => b - a)
    if (first === undefined) {
        return null
    }
    const behind = second?.[1] ?? 0
    return (first[1] - behind) * MILLI >= behind * BREED_LEAD_MIN && first[1] > behind ? first[0] : null
}

/** The six stats of one breed's centre at its death, for each seed. */
function lastStats(
    breedIndex: number,
    breed: string,
    policy: Policy,
    seed: number,
    runs: number,
    content: Content,
): readonly Readonly<Record<string, number>>[] {
    return Array.from({ length: runs }, (_, run) => {
        let state = accessState(breedIndex, breed, breed, seed + run, content)
        while (state.creature.lifespan > 0) {
            state = reduce(state, policy(state, content), content)
        }
        return state.creature.stats
    })
}

/** The whole mode, as data. */
export function runBreeds(seed: number, runs: number, content: Content): BreedsResult {
    const drills = content.drills.map((drill, index) => [focusName(drill.id), focus(index)] as const)
    const stances = TECHNIQUE_CLASSES.map((className) => [stanceName(className), stance(className)] as const)
    const table = new Map<string, Record<string, number>>()
    const note = (measure: string, breed: string, value: number): void => {
        const row = table.get(measure) ?? {}
        row[breed] = value
        table.set(measure, row)
    }
    for (const [index, breed] of content.breeds.entries()) {
        for (const [name, policy] of [...drills, ...stances]) {
            const start = (runSeed: number) => accessState(index, breed.id, breed.id, runSeed, content)
            const taken = runPolicy(
                (runSeed) => runLifecycleFrom(policy, start(runSeed), content, name),
                seed,
                runs,
                content,
            )
            note(`climb:${name}`, breed.id, meanMilli(taken.climbOrder))
        }
        const trained = drills.map(([, policy]) => lastStats(index, breed.id, policy, seed, runs, content))
        for (const stat of STAT_IDS) {
            const means = trained.map((lives) => meanMilli(lives.map((stats) => stats[stat] ?? 0)))
            note(`most:${stat}`, breed.id, Math.max(...means))
        }
        const plain = lastStats(index, breed.id, balanced, seed, runs, content)
        note('weakest-stat', breed.id, meanMilli(plain.map((stats) => Math.min(...Object.values(stats)))))
        note('lifespan', breed.id, breed.lifespanMonths * MILLI)
    }
    const measures = [...table].map(([measure, means]) => ({ measure, means, leader: leaderOf(means) }))
    const leads = Object.fromEntries(
        content.breeds.map((breed) => [
            breed.id,
            measures.filter((row) => row.leader === breed.id).map((row) => row.measure),
        ]),
    )
    return { measures, leads, assertions: breedAssertions(leads, measures.length) }
}
