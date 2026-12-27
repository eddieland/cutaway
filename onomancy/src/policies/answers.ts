/**
 * What a player says to a moment, as a rule composed onto a raising policy.
 *
 * A raising policy never answers, so `silent` is every reference policy as it
 * stands. The other rules wrap one: while the ledger holds an open moment the
 * rule speaks first, and the raising policy decides the rest of the month as
 * it always did. Two rules on one raising policy therefore differ in the
 * answers and in nothing else.
 *
 * These exist for the harness's question about character: is there one way to
 * answer that is right for every creature? They are not in the `policies` map,
 * for the reason the focus and stance policies are not.
 */
import type { Content, Drill, Habit, HabitEffect, StatId } from '@content/schema/index.ts'
import { STAT_IDS } from '@content/schema/index.ts'
import type { Answer, State } from '@sim/index.ts'

import type { Policy } from './types.ts'

/** The answer to an open moment, or `null` for saying nothing. */
export type AnswerRule = (habit: string, state: State, content: Content) => Answer | null

/** `raising`, with `rule` answering every moment it has an answer for. */
export function answering(raising: Policy, rule: AnswerRule): Policy {
    return (state, content) => {
        const { moment } = state.ledger
        if (moment?.answer === 'none') {
            const answer = rule(moment.habit, state, content)
            if (answer !== null) {
                return { type: 'respond', answer }
            }
        }
        return raising(state, content)
    }
}

/** Praise whatever it does. */
export const alwaysPraise: AnswerRule = () => 'praise'

/** Scold whatever it does. */
export const alwaysScold: AnswerRule = () => 'scold'

/** Say nothing, ever. What every reference policy already does. */
export const silent: AnswerRule = () => null

const ANSWERS: readonly (Answer | null)[] = ['praise', 'scold', null]

/**
 * Answers with no regard for the habit: praise, a scolding, or nothing, each a
 * third of the time. The control a plan is read against.
 *
 * A policy never touches the RNG, so the choice is a mix of the seed and the
 * month. It is fixed for a farm and unrelated to what the creature did.
 */
export const fickle: AnswerRule = (_habit, state) => {
    let mixed = Math.imul(state.seed ^ Math.imul(state.month + 1, 0x9e3779b1), 0x85ebca6b)
    mixed ^= mixed >>> 15
    return ANSWERS[(mixed >>> 0) % ANSWERS.length] ?? null
}

/**
 * What a player who has watched a few creatures climb thinks each stat is
 * worth in the ring, against the others. Might ends battles, pace buys turns,
 * and grit outlasts. A judgment, so it lives with the policy that makes it.
 */
const RING_VALUE: Readonly<Record<StatId, number>> = { might: 4, guard: 2, pace: 4, wit: 1, grit: 2, poise: 1 }

/** What a coin a month is worth against the same scale. */
const COIN_VALUE = 60

/**
 * The largest share of a plan for which faster training is worth more. Measured, and not derived. Without it the plan
 * player wins 0.24 to 0.27 of three hundred keywords, and with it 0.37 to 0.41 (seeds 1 and 101).
 */
const HASTE_SHARE = 1.2

/** A player's plan for the gym: how much of its training each stat gets. */
export type TrainingPlan = Readonly<Record<StatId, number>>

/** The plan that trains these drills in equal parts, as shares that sum to 6. */
export function planFor(drills: readonly Drill[]): TrainingPlan {
    const gained = (stat: StatId) => drills.reduce((sum, drill) => sum + drill.gains[stat], 0)
    const total = STAT_IDS.reduce((sum, stat) => sum + gained(stat), 0)
    return Object.fromEntries(
        STAT_IDS.map((stat) => [stat, total === 0 ? 0 : (gained(stat) * STAT_IDS.length) / total]),
    ) as TrainingPlan
}

/** How a creature is built: how much of its strength is in each stat, as shares that sum to 6. */
export type Build = Readonly<Record<StatId, number>>

export function buildOf(stats: Readonly<Record<StatId, number>>): Build {
    const total = STAT_IDS.reduce((sum, stat) => sum + stats[stat], 0)
    return Object.fromEntries(
        STAT_IDS.map((stat) => [stat, total === 0 ? 1 : (stats[stat] * STAT_IDS.length) / total]),
    ) as Build
}

/** How much one effect at full strength is worth to a plan, for a creature of this build. Comparable, and no unit. */
function effectWorth(effect: HabitEffect, plan: TrainingPlan, build: Build): number {
    switch (effect.kind) {
        // Faster training of a stat the plan does not train is worth nothing.
        case 'training': {
            // The stat that a plan trains most is far ahead of the others without help. Slower still costs.
            const share = effect.amount > 0 ? Math.min(plan[effect.stat], HASTE_SHARE) : plan[effect.stat]
            return (effect.amount * RING_VALUE[effect.stat] * share) / 4
        }
        case 'ring': {
            // A share of a stat that it hardly has is hardly anything.
            return (effect.amount * RING_VALUE[effect.stat] * build[effect.stat]) / 2
        }
        case 'fatigue_cost': {
            return -effect.amount
        }
        // Coins buy entries, and an entry is a climb.
        case 'coins': {
            return effect.amount * COIN_VALUE
        }
        case 'rest':
        case 'stress_cost':
        case 'appetite': {
            return 0
        }
    }
}

/**
 * What a habit is worth to a plan. Read off content, so it moves when a habit
 * does and nobody keeps a list of the good ones.
 */
export function habitWorth(habit: Habit, plan: TrainingPlan, build: Build): number {
    return habit.effects.reduce((sum, effect) => sum + effectWorth(effect, plan, build), 0)
}

/** Worth a player acts on. Below it, either way, the habit is let be. */
const PLAN_MARGIN = 60

/**
 * Praise the habits that serve the plan, scold the ones that work against it,
 * and let the rest be. A habit with no strength yet is never scolded: there is
 * nothing to take away, and the scolding still costs.
 */
export function towardPlan(plan: TrainingPlan): AnswerRule {
    return (id, state, content) => {
        const habit = content.habits.find((candidate) => candidate.id === id)
        if (habit === undefined) {
            return null
        }
        const worth = habitWorth(habit, plan, buildOf(state.creature.stats))
        if (worth > PLAN_MARGIN) {
            return 'praise'
        }
        return worth < -PLAN_MARGIN && (state.creature.habits[id] ?? 0) > 0 ? 'scold' : null
    }
}
