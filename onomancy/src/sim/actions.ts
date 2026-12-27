/**
 * The Action union. Everything that can happen to the game is one of these,
 * including the passage of time.
 *
 * `applicability` is the same predicate `reduce` uses to decide whether an
 * action is the identity, with the clause that failed named. `isApplicable`
 * is its boolean. Both are exported so policies, the CLI, and the portal can
 * avoid emitting no-ops rather than discovering them afterwards -- and so a
 * screen can say *why* a move is refused without restating a rule that lives
 * here (ADR 0014).
 */
import type { Content, Intensity, TechniqueClass } from '@content/schema/index.ts'
import { rankIndex } from '@content/schema/index.ts'

import type { Answer, State } from './state.ts'
import { findDrill, findFood, findPastime, findTournament, isAlive } from './state.ts'
import { isOpen } from './systems/pastimes.ts'

export interface TrainAction {
    readonly type: 'train'
    readonly drill: string
    readonly intensity: Intensity
}

export interface RestAction {
    readonly type: 'rest'
}

/** A month spent on neither. Takes the regimen slot, like the other three. */
export interface PlayAction {
    readonly type: 'play'
    readonly pastime: string
}

/**
 * What the player says to the moment the ledger holds. Saying nothing is not
 * an action: the month's end is what makes it silence.
 */
export interface RespondAction {
    readonly type: 'respond'
    readonly answer: Answer
}

export interface FeedAction {
    readonly type: 'feed'
    readonly food: string
}

/**
 * Entering names how the creature fights as well as where. The stance is the
 * class it leads with; selection falls through to what it actually knows, so
 * a creature that learned nothing fights its innate strike whatever it names
 * (design D6).
 *
 * A payload rather than a creature field: the choice is only ever consulted
 * on entry, and a memoryless policy that wanted a stance in state would have
 * to emit a `set_stance` whenever the state disagreed with it -- the same
 * information passed a worse way.
 */
export interface EnterTournamentAction {
    readonly type: 'enter_tournament'
    readonly tournament: string
    readonly stance: TechniqueClass
    /**
     * What the player calls, one list for each battle in bracket order and one class for each corner of it. Absent
     * means a bout without corners, which is every entry a policy makes (ADR 0018).
     */
    readonly calls?: readonly (readonly TechniqueClass[])[]
}

export interface AdvanceMonthAction {
    readonly type: 'advance_month'
}

/** What becomes of the retiring creature. Exactly one of three, never two. */
export type Legacy = 'coach' | 'offspring' | 'none'

/**
 * Retire the dead creature and seat its successor, in one action. The
 * successor is the shrine's reading of `keyword`: breed choice at succession
 * is keyword choice, because the shrine is the only door into the game.
 * `replace` names the roster slot to overwrite and belongs only to legacy
 * `coach` with a full roster.
 */
export interface SucceedAction {
    readonly type: 'succeed'
    readonly legacy: Legacy
    /** Any string. The shrine reads it; nothing compares it against a literal. */
    readonly keyword: string
    readonly replace?: number
}

export type Action =
    | TrainAction
    | RestAction
    | PlayAction
    | RespondAction
    | FeedAction
    | EnterTournamentAction
    | SucceedAction
    | AdvanceMonthAction

/**
 * Why `reduce` would return its input untouched. A closed set, one member
 * per clause the predicate below checks, and not a tuning value: a client
 * switches on it exhaustively and gives each one words of its own.
 *
 * The order of the union is the order the clauses are checked in, which is
 * also the order a reason is chosen in when several are true at once: a meet
 * in the wrong month that the creature is also too poor and too junior for
 * reads `wrong_month`, because that is the first thing wrong with it.
 */
export type InapplicableReason =
    | 'dead'
    | 'alive'
    | 'regimen_spent'
    | 'already_fed'
    | 'unknown_drill'
    | 'unknown_pastime'
    | 'not_open_yet'
    | 'no_moment'
    | 'already_answered'
    | 'unknown_food'
    | 'unknown_tournament'
    | 'wrong_month'
    | 'rank_too_low'
    | 'cannot_pay'
    | 'roster_full'
    | 'bad_replace'
    | 'no_breeds'

/** Applicable, or the one clause that refused. */
export type Applicability = { readonly ok: true } | { readonly ok: false; readonly reason: InapplicableReason }

const APPLIES: Applicability = { ok: true }

function refused(reason: InapplicableReason): Applicability {
    return { ok: false, reason }
}

/**
 * A tournament is enterable only in its month, at or above its rank, and
 * with the fee in hand. The month check is against the calendar year, so
 * every meet comes round again as long as the creature lives.
 *
 * The stance is not checked: it is a closed enum, every value of it is a way
 * to fight, and one the creature knows no technique of simply falls through
 * to what it does know. A stance never makes an entry the identity.
 */
function canEnter(state: State, tournamentId: string, content: Content): Applicability {
    if (state.ledger.regimen !== 'none') {
        return refused('regimen_spent')
    }

    const tournament = findTournament(content, tournamentId)
    if (tournament === undefined) {
        return refused('unknown_tournament')
    }

    const monthOfYear = state.month % content.tuning.calendar.monthsPerYear
    if (monthOfYear !== tournament.monthOfYear) {
        return refused('wrong_month')
    }
    if (rankIndex(state.creature.rank) < rankIndex(tournament.rank)) {
        return refused('rank_too_low')
    }
    if (state.money < tournament.entryFee) {
        return refused('cannot_pay')
    }
    return APPLIES
}

/** A pastime needs a free month and a farm old enough to know it. */
function canPlay(state: State, pastimeId: string, content: Content): Applicability {
    if (state.ledger.regimen !== 'none') {
        return refused('regimen_spent')
    }
    const pastime = findPastime(content, pastimeId)
    if (pastime === undefined) {
        return refused('unknown_pastime')
    }
    return isOpen(state, pastime) ? APPLIES : refused('not_open_yet')
}

/**
 * Succession is the one action a dead creature admits, and the only action a
 * living one refuses (ADR 0008). `replace` is meaningful for legacy `coach`
 * alone: given anywhere else it is a mistake, not a field to ignore, so it
 * makes the action inapplicable rather than being silently dropped. The
 * keyword never makes it inapplicable.
 */
function canSucceed(state: State, action: SucceedAction, content: Content): Applicability {
    if (isAlive(state)) {
        return refused('alive')
    }
    // Every string is a keyword, so the "unknown breed" identity case is gone.
    // What remains is content with nothing for the shrine to choose from, which
    // no loadable file can be: the guard keeps `reduce` total anyway.
    if (content.breeds.length === 0) {
        return refused('no_breeds')
    }

    if (action.legacy !== 'coach') {
        return action.replace === undefined ? APPLIES : refused('bad_replace')
    }

    if (action.replace === undefined) {
        return state.coaches.length < content.tuning.coach.slots ? APPLIES : refused('roster_full')
    }
    const names = Number.isInteger(action.replace) && action.replace >= 0 && action.replace < state.coaches.length
    return names ? APPLIES : refused('bad_replace')
}

/**
 * Whether `reduce` would produce a new state, and when it would not, the one
 * clause that refused: the creature is dead and the action is not a
 * succession, the month's regimen or feed slot is already spent, or the
 * action names something content does not have.
 *
 * A refusal is the *first* failing clause, in the order written here. That
 * order is a promise a client can read: it walks from the categorical (the
 * creature is dead) through the structural (content has no such drill) to the
 * contingent (come back with the fee), so the reason a screen shows is the
 * first thing the player would have to fix.
 */
export function applicability(state: State, action: Action, content: Content): Applicability {
    if (action.type === 'succeed') {
        return canSucceed(state, action, content)
    }
    if (!isAlive(state)) {
        return refused('dead')
    }

    switch (action.type) {
        case 'train': {
            if (state.ledger.regimen !== 'none') {
                return refused('regimen_spent')
            }
            return findDrill(content, action.drill) === undefined ? refused('unknown_drill') : APPLIES
        }
        case 'rest': {
            return state.ledger.regimen === 'none' ? APPLIES : refused('regimen_spent')
        }
        case 'play': {
            return canPlay(state, action.pastime, content)
        }
        case 'respond': {
            if (state.ledger.moment === null) {
                return refused('no_moment')
            }
            return state.ledger.moment.answer === 'none' ? APPLIES : refused('already_answered')
        }
        case 'feed': {
            if (state.ledger.fed) {
                return refused('already_fed')
            }
            return findFood(content, action.food) === undefined ? refused('unknown_food') : APPLIES
        }
        case 'enter_tournament': {
            return canEnter(state, action.tournament, content)
        }
        case 'advance_month': {
            return APPLIES
        }
    }
}

/**
 * False when `reduce` would return the input state untouched. The boolean
 * half of `applicability`, and literally its `.ok`: there is one predicate,
 * so the two can never disagree about a state (a fast-check property says so
 * at a thousand runs, and the committed snapshots are the backstop).
 */
export function isApplicable(state: State, action: Action, content: Content): boolean {
    return applicability(state, action, content).ok
}
