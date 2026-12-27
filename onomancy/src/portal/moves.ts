/**
 * Every move the game has this month, with the sim's verdict on each.
 *
 * The portal enumerates and the sim judges. Enumeration walks content and the
 * schema's closed tables -- drills by intensities, pastimes, answers, foods,
 * meets by stances --
 * so the list changes when content changes and nothing here is a fixed
 * number of anything. Judgment is `applicability` and only `applicability`:
 * this module decides nothing, which is why a move it marks applicable always
 * moves the state and one it marks otherwise never does.
 *
 * This is the one place above the sim that builds an action. That is what
 * lets the web client be forbidden from writing an action literal at all:
 * every button on a screen is a `Move` the portal handed it (ADR 0014).
 *
 * The order is fixed and is content order throughout, because the text
 * golden and the accessibility-tree golden are diffs, and an order that
 * depended on anything but content would make both of them noisy.
 */
import type { Content } from '@content/schema/index.ts'
import { INTENSITIES, TECHNIQUE_CLASSES } from '@content/schema/index.ts'
import type { Action, Applicability, EnterTournamentAction, State, TechniqueClass } from '@sim/index.ts'
import { ANSWERS, applicability } from '@sim/index.ts'

export interface Move {
    readonly action: Action
    readonly applicability: Applicability
}

/** The three legacies, in the order a screen offers them. */
export const LEGACIES = ['coach', 'offspring', 'none'] as const

/**
 * Every candidate action but a succession, in content order: each drill at
 * each intensity, rest, each pastime, each answer, each food, each meet in
 * each stance, and the month.
 *
 * A pastime this farm is too young for is listed and refused with
 * `not_open_yet`, so a screen can show what a later generation brings.
 *
 * Succession is left out because it needs a keyword, which is the player's
 * input and not the portal's to invent; `successions` takes one.
 */
export function moves(state: State, content: Content): readonly Move[] {
    const candidates: Action[] = []

    for (const drill of content.drills) {
        for (const intensity of INTENSITIES) {
            candidates.push({ type: 'train', drill: drill.id, intensity })
        }
    }
    candidates.push({ type: 'rest' })
    for (const pastime of content.pastimes) {
        candidates.push({ type: 'play', pastime: pastime.id })
    }
    for (const answer of ANSWERS) {
        candidates.push({ type: 'respond', answer })
    }
    for (const food of content.foods) {
        candidates.push({ type: 'feed', food: food.id })
    }
    for (const tournament of content.tournaments) {
        for (const stance of TECHNIQUE_CLASSES) {
            candidates.push({ type: 'enter_tournament', tournament: tournament.id, stance })
        }
    }
    candidates.push({ type: 'advance_month' })

    return candidates.map((action) => ({ action, applicability: applicability(state, action, content) }))
}

/** The same entry, with what the player has called so far: one list for each battle, one class for each corner. */
export function withCalls(
    entry: EnterTournamentAction,
    calls: readonly (readonly TechniqueClass[])[],
): EnterTournamentAction {
    return { ...entry, calls }
}

/**
 * Every `succeed` for `keyword`: the coach legacy, the offspring, and
 * neither.
 *
 * A full roster expands `coach` into one entry per seat, because with the
 * roster full a replacement is required and each seat is a different move --
 * a screen that offered one "retire as coach" button would have to ask a
 * second question the enumeration has already answered.
 *
 * The keyword arrives canonicalised, from the client that collected it. The
 * portal neither holds it nor normalises it (ADR 0015).
 */
export function successions(state: State, content: Content, keyword: string): readonly Move[] {
    const candidates: Action[] = []
    const full = state.coaches.length >= content.tuning.coach.slots

    for (const legacy of LEGACIES) {
        if (legacy === 'coach' && full) {
            for (const [index] of state.coaches.entries()) {
                candidates.push({ type: 'succeed', legacy, keyword, replace: index })
            }
            continue
        }
        candidates.push({ type: 'succeed', legacy, keyword })
    }

    return candidates.map((action) => ({ action, applicability: applicability(state, action, content) }))
}
