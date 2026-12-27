/**
 * The character mode: is there a right way to treat a creature?
 *
 * Three questions, all read as Cliff's delta on the climb order over paired
 * seeds.
 *
 * - **Answers.** Each sampled keyword is raised on its own best drill by five
 *   players who differ only in what they say to a moment. If one blanket
 *   answer were right for everybody, no keyword would prefer another.
 * - **Pastimes.** The same keywords are raised by `balanced`, by a player who
 *   gives half of the rests to a pastime, and by one who gives up training.
 * - **Habits.** Each habit is held at full strength for a whole life, on every
 *   breed's centre, under six training plans. A habit nobody would ever want,
 *   or everybody always would, is a stat and not a habit.
 *
 * The best drill is chosen on seeds the comparison does not use. Choosing it
 * on the same ones would credit the player who says nothing with the luck that
 * got the drill chosen.
 */
import type { Content } from '@content/schema/index.ts'
import type { Policy } from '@policies/index.ts'
import {
    alwaysPraise,
    alwaysScold,
    answering,
    balanced,
    fickle,
    focus,
    focusName,
    idler,
    planFor,
    playful,
    policies,
    towardPlan,
} from '@policies/index.ts'
import type { State } from '@sim/index.ts'
import { initialState, newborn } from '@sim/index.ts'

import type { AssertionResult } from './assertions.ts'
import { characterAssertions } from './assertions.ts'
import { runLifecycleFrom } from './run.ts'
import type { Summary } from './stats.ts'
import { cliffsDelta, summarize } from './stats.ts'
import { bestOrFirst, centreOrigin, focusNames, runPolicy } from './sweep.ts'
import type { PolicyRuns } from './sweep.ts'
import { CHARACTER_EFFECT_SIZE } from './targets.ts'

const MILLI = 1000

/** What a player does about moments, in report order. `silent` is the raising policy as it stands. */
export const ANSWER_POLICIES = ['silent', 'praise', 'scold', 'fickle', 'plan'] as const

export type AnswerPolicyName = (typeof ANSWER_POLICIES)[number]

/** The three that say the same thing every time. */
export const BLANKET_ANSWERS = ['silent', 'praise', 'scold'] as const satisfies readonly AnswerPolicyName[]

/** How one player did against another, over the sampled keywords. */
export interface Matchup {
    readonly better: string
    readonly worse: string
    /** Cliff's delta on the climb order, one value per keyword. */
    readonly delta: Summary
    /** Shares of keywords, in thousandths, where the effect size is reached each way. */
    readonly wins: number
    readonly losses: number
}

/** One habit's best and worst cell. */
export interface HabitRange {
    readonly habit: string
    /** Every cell's delta, held at full strength against not at all. */
    readonly cells: Readonly<Record<string, number>>
    readonly best: number
    readonly worst: number
}

/** Everything the mode measured, as the snapshot holds it. */
export interface CharacterResult {
    /** Keywords per best drill, in content order. */
    readonly bestDrills: Readonly<Record<string, number>>
    readonly answers: readonly Matchup[]
    readonly pastimes: readonly Matchup[]
    readonly habits: readonly HabitRange[]
    readonly assertions: readonly AssertionResult[]
}

/** A matchup from one delta per keyword. */
export function matchup(better: string, worse: string, deltas: readonly number[]): Matchup {
    const share = (count: number) => (deltas.length === 0 ? 0 : Math.trunc((count * MILLI) / deltas.length))
    return {
        better,
        worse,
        delta: summarize(deltas),
        wins: share(deltas.filter((delta) => delta >= CHARACTER_EFFECT_SIZE).length),
        losses: share(deltas.filter((delta) => delta <= -CHARACTER_EFFECT_SIZE).length),
    }
}

/** One player's run set per keyword, by player name. */
type Raised = Readonly<Record<string, PolicyRuns>>

function compare(raised: readonly Raised[], better: string, worse: string): Matchup {
    const deltas = raised.map((byName) => {
        const [one, other] = [byName[better], byName[worse]]
        if (one === undefined || other === undefined) {
            throw new Error(`harness: no runs for '${better}' against '${worse}'`)
        }
        return cliffsDelta(one.climbOrder, other.climbOrder)
    })
    return matchup(better, worse, deltas)
}

function raise(
    keyword: string,
    players: Readonly<Record<string, Policy>>,
    seed: number,
    runs: number,
    content: Content,
): Raised {
    return Object.fromEntries(
        Object.entries(players).map(([name, policy]) => [
            name,
            runPolicy(
                (runSeed) => runLifecycleFrom(policy, initialState(runSeed, keyword, content), content, name),
                seed,
                runs,
                content,
            ),
        ]),
    )
}

/** The drill index a keyword is best trained on, decided or not. */
function bestDrill(keyword: string, seed: number, runs: number, content: Content): number {
    const names = focusNames(content)
    const players = Object.fromEntries(names.map((name, index) => [name, focus(index)]))
    const { name } = bestOrFirst(raise(keyword, players, seed, runs, content), names, 'climbOrder')
    return Math.max(0, names.indexOf(name ?? ''))
}

function answerPlayers(drillIndex: number, content: Content): Readonly<Record<AnswerPolicyName, Policy>> {
    const raising = focus(drillIndex)
    return {
        silent: raising,
        praise: answering(raising, alwaysPraise),
        scold: answering(raising, alwaysScold),
        fickle: answering(raising, fickle),
        plan: answering(raising, towardPlan(planFor(content.drills.slice(drillIndex, drillIndex + 1)))),
    }
}

/**
 * Each habit at full strength against none, for a whole life. Silence is
 * switched off so the strength stays where it was put, and no player here
 * answers, so nothing else moves it.
 */
function habitRanges(seed: number, runs: number, content: Content): readonly HabitRange[] {
    const { answers } = content.tuning
    const still: Content = {
        ...content,
        tuning: { ...content.tuning, answers: { ...answers, silence: { habit: 0 } } },
    }
    const plans: readonly (readonly [string, Policy])[] = [
        ['balanced', balanced],
        ['train-heavy', policies['train-heavy']],
        ...content.drills.map((drill, index) => [focusName(drill.id), focus(index)] as const),
    ]
    const none = Object.fromEntries(content.habits.map((habit) => [habit.id, 0]))
    const cell = (breedIndex: number, breed: string, policy: Policy, held: string | null) => {
        const origin = centreOrigin(breedIndex, breed, still)
        const habits = held === null ? none : { ...none, [held]: content.tuning.habits.cap }
        const start = (runSeed: number): State => ({
            ...initialState(runSeed, origin.keyword, still),
            creature: newborn(origin, still, origin.base, habits),
        })
        return runPolicy((runSeed) => runLifecycleFrom(policy, start(runSeed), still, breed), seed, runs, still)
    }
    const bare = content.breeds.flatMap((breed, index) =>
        plans.map(([plan, policy]) => ({
            id: `${breed.id}/${plan}`,
            breed: breed.id,
            index,
            policy,
            climb: cell(index, breed.id, policy, null).climbOrder,
        })),
    )
    return content.habits.map((habit) => {
        const cells = Object.fromEntries(
            bare.map(({ id, breed, index, policy, climb }) => [
                id,
                cliffsDelta(cell(index, breed, policy, habit.id).climbOrder, climb),
            ]),
        )
        const deltas = Object.values(cells)
        return { habit: habit.id, cells, best: Math.max(...deltas), worst: Math.min(...deltas) }
    })
}

/** The whole mode, as data. */
export function runCharacter(
    keywords: readonly string[],
    seed: number,
    runs: number,
    habitRuns: number,
    content: Content,
): CharacterResult {
    const bestDrills: Record<string, number> = Object.fromEntries(content.drills.map((drill) => [drill.id, 0]))
    const raised = keywords.map((keyword) => {
        const index = bestDrill(keyword, seed + runs, runs, content)
        const id = content.drills[index]?.id ?? ''
        bestDrills[id] = (bestDrills[id] ?? 0) + 1
        return raise(keyword, { ...answerPlayers(index, content), balanced, playful, idler }, seed, runs, content)
    })

    const answers = [
        ...BLANKET_ANSWERS.flatMap((better) =>
            BLANKET_ANSWERS.filter((worse) => worse !== better).map((worse) => compare(raised, better, worse)),
        ),
        ...ANSWER_POLICIES.filter((worse) => worse !== 'plan').map((worse) => compare(raised, 'plan', worse)),
    ]
    const pastimes = [compare(raised, 'playful', 'balanced'), compare(raised, 'idler', 'balanced')]
    const habits = habitRanges(seed, habitRuns, content)

    return { bestDrills, answers, pastimes, habits, assertions: characterAssertions({ answers, pastimes, habits }) }
}
