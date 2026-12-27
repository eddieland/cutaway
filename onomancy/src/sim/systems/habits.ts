/**
 * Habits: what a creature does without being told, and what that is worth.
 *
 * A habit is a strength per content id. Strength 0 is not having it. Every
 * effect a habit has is data, and `habitBonus` is the one function that reads
 * it, so a system that wants to know what the creature's habits do to its own
 * number asks here and names the kind.
 *
 * An id content no longer has is skipped and one the creature does not hold
 * reads 0, which keeps `reduce` total across a content edit.
 *
 * Nothing here draws. Which habit shows is `moments.ts`.
 */
import type { Content, Habit, HabitEffectKind, StatId, TemperId, Tuning } from '@content/schema/index.ts'
import { STAT_IDS } from '@content/schema/index.ts'

import { clamp, idiv } from '../math.ts'
import { leaning } from './temper.ts'

/** Strength per habit id, in `[0, habits.cap]`. */
export type Habits = Readonly<Record<string, number>>

/** The strength a creature holds of one habit. 0 for one it has never had. */
export function habitStrength(habits: Habits, id: string): number {
    return habits[id] ?? 0
}

/** One effect's amount at a strength: its content amount, scaled. */
export function effectAt(amount: number, strength: number, tuning: Tuning): number {
    return idiv(amount * strength, tuning.habits.cap)
}

/**
 * Everything the creature's habits add to one number, in that kind's unit.
 * `stat` is for the two kinds that have one, and a kind without a stat
 * ignores it.
 */
export function habitBonus(habits: Habits, kind: HabitEffectKind, content: Content, stat?: StatId): number {
    let total = 0
    for (const habit of content.habits) {
        const strength = habitStrength(habits, habit.id)
        if (strength === 0) {
            continue
        }
        for (const effect of habit.effects) {
            if (effect.kind !== kind || ('stat' in effect && effect.stat !== stat)) {
                continue
            }
            total += effectAt(effect.amount, strength, content.tuning)
        }
    }
    return total
}

/** `value` with its habits' multiplier applied. Bit-identical at a bonus of 0. */
export function withHabits(
    value: number,
    habits: Habits,
    kind: HabitEffectKind,
    content: Content,
    stat?: StatId,
): number {
    const { scale } = content.tuning
    const bonus = habitBonus(habits, kind, content, stat)
    // Most calls find nothing, and a multiplier of exactly `scale` is the value.
    return bonus === 0 ? value : idiv(value * (scale + bonus), scale)
}

/**
 * The stats a creature brings into the ring. The resolver takes them as given
 * and knows nothing about habits.
 */
export function ringStats(
    creature: { readonly stats: Readonly<Record<StatId, number>>; readonly habits: Habits },
    content: Content,
): Readonly<Record<StatId, number>> {
    const stats: Record<StatId, number> = { ...creature.stats }
    for (const stat of STAT_IDS) {
        stats[stat] = withHabits(creature.stats[stat], creature.habits, 'ring', content, stat)
    }
    return stats
}

/**
 * The habits a temper brings with it: one strength for every habit in content
 * order, 0 for each one the temper does not lean toward far enough.
 */
export function innateHabits(temper: Readonly<Record<TemperId, number>>, content: Content): Habits {
    const { cap, innate } = content.tuning.habits
    return Object.fromEntries(
        content.habits.map((habit) => {
            const past = leaning(temper, habit.leaning) - innate.threshold
            return [habit.id, clamp(idiv(past * innate.perPoint, content.tuning.scale), 0, cap)]
        }),
    )
}

/** A habit and how strong it is. */
export interface HeldHabit {
    readonly habit: Habit
    readonly strength: number
}

/** The habits a creature holds, strongest first and content order on a tie. */
export function heldHabits(habits: Habits, content: Content): readonly HeldHabit[] {
    return content.habits
        .map((habit) => ({ habit, strength: habitStrength(habits, habit.id) }))
        .filter((held) => held.strength > 0)
        .toSorted((left, right) => right.strength - left.strength)
}

/**
 * What an offspring arrives with: its own innate habits, and a share of its
 * parent's strongest ones where that share is the larger.
 *
 * The larger of the two and not the sum, so a line that keeps one keyword
 * does not gain strength by being born (AGENTS.md invariant 7).
 */
export function inheritedHabits(parent: Habits, own: Habits, content: Content): Habits {
    const { count, inheritance } = content.tuning.combine.habits
    const taken: Record<string, number> = { ...own }
    for (const { habit, strength } of heldHabits(parent, content).slice(0, count)) {
        const share = idiv(strength * inheritance, content.tuning.scale)
        taken[habit.id] = Math.max(habitStrength(own, habit.id), share)
    }
    return taken
}
