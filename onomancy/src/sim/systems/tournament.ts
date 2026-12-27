/**
 * Tournament brackets, entry requirements, payouts, and rank progression.
 *
 * A meet is a fee, an ordered bracket, and a prize. The creature fights the
 * opponents in content order and stops at the first loss, so a bracket is a
 * ladder inside a ladder: rounds won is how close it got.
 *
 * Three rules keep the invariants honest. The creature's stat block and its
 * technique list are snapshotted before the first round, with its habits
 * already in the block, so the fatigue it earns in the ring cannot weaken it
 * mid-bracket -- a battle is a pure
 * function of the combatant it started from. A tournament writes money, rank,
 * and two meters; it never writes stats, techniques, fullness, weight,
 * lifespan, or the month. And the log a meet produces is derived here on
 * demand and never stored: `narrateTournament` resolves the same combatants
 * `runTournament` would and tells the same battles (ADR 0011).
 */
import type { Content, Opponent, TechniqueClass, Tournament } from '@content/schema/index.ts'
import { nextRank } from '@content/schema/index.ts'

import type { EnterTournamentAction } from '../actions.ts'
import { isApplicable } from '../actions.ts'
import { clamp } from '../math.ts'
import type { RngState } from '../rng.ts'
import type { State } from '../state.ts'
import { findTechnique, findTournament } from '../state.ts'
import type { BattleLog, Combatant } from './battle.ts'
import { narrateBattle, resolveBattle } from './battle.ts'
import { heedChance } from './corner.ts'
import { ringStats } from './habits.ts'

interface Bracket {
    readonly roundsWon: number
    readonly won: boolean
    readonly rng: RngState
}

/**
 * The techniques an ordered list of ids names, in that order. An id content
 * no longer has is skipped rather than thrown on: a state outlives a content
 * edit, and `reduce` is total (AGENTS.md invariant 5).
 */
function resolveTechniques(ids: readonly string[], content: Content) {
    return ids.flatMap((id) => {
        const technique = findTechnique(content, id)
        return technique === undefined ? [] : [technique]
    })
}

/** The challenger as the ring sees it: its block under its habits, its list, and its stance. */
function challengerFor(state: State, stance: TechniqueClass, content: Content): Combatant {
    return {
        stats: ringStats(state.creature, content),
        fatigue: state.creature.fatigue,
        techniques: resolveTechniques(state.creature.techniques, content),
        stance,
    }
}

/** The same challenger for one battle of the bracket, with what the player calls in it. */
function calledFor(
    challenger: Combatant,
    state: State,
    calls: EnterTournamentAction['calls'],
    round: number,
    content: Content,
): Combatant {
    return calls === undefined
        ? challenger
        : { ...challenger, corner: { calls: calls[round] ?? [], heed: heedChance(state.creature, content) } }
}

/** An opponent as the ring sees it: never tired, and fighting in its own style. */
function opponentFor(opponent: Opponent, content: Content): Combatant {
    return {
        stats: opponent.stats,
        fatigue: 0,
        techniques: resolveTechniques(opponent.techniques, content),
        stance: opponent.stance,
    }
}

/**
 * The bracket, round by round, threading the RNG through each battle. The
 * challenger is the same combatant in every round; only the RNG and the
 * player's calls move.
 */
function fightBracket(
    entrant: State,
    tournament: Tournament,
    stance: TechniqueClass,
    calls: EnterTournamentAction['calls'],
    content: Content,
): Bracket {
    const challenger = challengerFor(entrant, stance, content)
    let state = entrant.rng
    let roundsWon = 0

    for (const opponent of tournament.opponents) {
        const called = calledFor(challenger, entrant, calls, roundsWon, content)
        const outcome = resolveBattle(called, opponentFor(opponent, content), content.tuning, state)
        state = outcome.rng
        if (outcome.winner === 'opponent') {
            return { roundsWon, won: false, rng: state }
        }
        roundsWon += 1
    }

    return { roundsWon, won: true, rng: state }
}

/**
 * One month spent competing. The caller has already established that the
 * entry is applicable, so this never rejects: it charges the fee, fights in
 * the named stance, pays out, and promotes.
 */
export function runTournament(
    state: State,
    tournament: Tournament,
    stance: TechniqueClass,
    content: Content,
    calls?: EnterTournamentAction['calls'],
): State {
    const { tuning } = content
    const { creature } = state

    const bracket = fightBracket(state, tournament, stance, calls, content)

    // Every battle fought costs the same, win or lose, so a deep run is a
    // tiring one. Meters only: lifespan is the aging system's alone.
    const battles = bracket.won ? bracket.roundsWon : bracket.roundsWon + 1
    const fatigue = clamp(creature.fatigue + battles * tuning.battle.cost.fatigue, 0, tuning.fatigue.cap)
    const stress = clamp(creature.stress + battles * tuning.battle.cost.stress, 0, tuning.stress.cap)

    // Promotion needs a win at your own rank. Winning below it pays only, and
    // rank A has nothing above it to be promoted to.
    const promoted = bracket.won && tournament.rank === creature.rank
    const prize = bracket.won ? tournament.prize : 0

    return {
        ...state,
        rng: bracket.rng,
        money: state.money - tournament.entryFee + prize,
        creature: {
            ...creature,
            fatigue,
            stress,
            rank: promoted ? nextRank(creature.rank) : creature.rank,
        },
        ledger: {
            ...state.ledger,
            regimen: 'compete',
            tournament: { id: tournament.id, stance, roundsWon: bracket.roundsWon, won: bracket.won },
        },
    }
}

/** A meet and how far off it is, in the sim's own months. */
export interface CalendarEntry {
    readonly tournament: Tournament
    /**
     * Months from `state.month` until this meet's month of the year next
     * falls, in `[0, monthsPerYear)`. 0 means this month.
     *
     * Game time, not a duration: it counts months the creature must live
     * through, and nothing about how long anything takes to draw (ADR 0011).
     */
    readonly monthsUntil: number
}

/**
 * Every meet in content with the wait until it comes round, soonest first
 * and content order within a month.
 *
 * The arithmetic is `canEnter`'s own month check, turned from a yes-or-no
 * into a distance, which is what makes the two agree: an entry is refused
 * for `wrong_month` exactly when its `monthsUntil` is not 0. A second copy
 * of the calendar in a client is the thing this function exists to prevent
 * (ADR 0014).
 *
 * Fee, prize, rank, and bracket come along on the tournament itself; whether
 * the creature can pay or has climbed far enough is `applicability`'s answer
 * and not restated here.
 */
export function calendar(state: State, content: Content): readonly CalendarEntry[] {
    const perYear = content.tuning.calendar.monthsPerYear
    const monthOfYear = state.month % perYear

    return content.tournaments
        .map((tournament) => ({
            tournament,
            monthsUntil: (tournament.monthOfYear - monthOfYear + perYear) % perYear,
        }))
        .toSorted((left, right) => left.monthsUntil - right.monthsUntil)
}

/**
 * The same meet, told: one log per battle actually fought, in bracket order,
 * or an empty list when `reduce` would treat the entry as the identity.
 *
 * A pure function of the state before the action and the action, and nothing
 * it returns is ever stored. It resolves the combatants `runTournament`
 * resolves and threads the RNG the same way, so its winners agree with the
 * ledger's `roundsWon` and `won` by construction (ADR 0011).
 */
export function narrateTournament(state: State, action: EnterTournamentAction, content: Content): readonly BattleLog[] {
    if (!isApplicable(state, action, content)) {
        return []
    }
    const tournament = findTournament(content, action.tournament)
    if (tournament === undefined) {
        return []
    }

    const challenger = challengerFor(state, action.stance, content)
    const logs: BattleLog[] = []
    let rng = state.rng

    for (const opponent of tournament.opponents) {
        const called = calledFor(challenger, state, action.calls, logs.length, content)
        const told = narrateBattle(called, opponentFor(opponent, content), content.tuning, rng)
        rng = told.rng
        logs.push(told.log)
        if (told.winner === 'opponent') {
            break
        }
    }

    return logs
}
