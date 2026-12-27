/**
 * reduce(state, action) -> state. The only entry point that mutates game
 * state. Pure, total, and content-driven.
 *
 * Total means it never throws. An action that is not applicable -- the
 * creature is dead and the action is not a succession, the month's slot is
 * spent, the id is unknown -- returns the input state by reference, so a
 * caller can detect a no-op with `===` and a replay of a nonsense log still
 * terminates (ADR 0002).
 */
import type { Content } from '@content/schema/index.ts'

import type {
    Action,
    EnterTournamentAction,
    FeedAction,
    PlayAction,
    RespondAction,
    SucceedAction,
    TrainAction,
} from './actions.ts'
import { isApplicable } from './actions.ts'
import type { State } from './state.ts'
import { EMPTY_LEDGER, findDrill, findFood, findPastime, findTournament, newborn } from './state.ts'
import { applyAging } from './systems/aging.ts'
import { withCoach } from './systems/coaching.ts'
import { offspringStats } from './systems/combine.ts'
import { applyFeed, applyPassiveStep, applyRest, applyTrainingCost } from './systems/fatigue.ts'
import { habitBonus, inheritedHabits, innateHabits } from './systems/habits.ts'
import type { Occasion } from './systems/moments.ts'
import { applyAnswer, openMoment, settleMoment } from './systems/moments.ts'
import { applyPastime } from './systems/pastimes.ts'
import { consultShrine } from './systems/shrine.ts'
import { learnTechniques } from './systems/techniques.ts'
import { applyFeelingsStep, applyTaste, feel } from './systems/temper.ts'
import { runTournament } from './systems/tournament.ts'
import { trainStats } from './systems/training.ts'

/**
 * The end of every regimen action: the creature may do something of its own.
 * Reads the creature as the action left it, and always spends two draws.
 */
function withMoment(state: State, occasion: Occasion, content: Content): State {
    const opened = openMoment(state.creature, occasion, content, state.rng)
    return { ...state, rng: opened.rng, ledger: { ...state.ledger, moment: opened.moment } }
}

/**
 * A month in the gym: the gain, the cost, and then whatever the month taught.
 *
 * Learning comes last, and it reads the post-gain stats, so a creature one
 * point short of a threshold learns in the month it crosses. It draws
 * nothing: `trainStats` spends the one jitter draw and `withMoment` spends
 * two, so a `train` advances the stream by exactly three whether or not it
 * taught anything (design D5).
 */
function train(state: State, action: TrainAction, content: Content): State {
    const drill = findDrill(content, action.drill)
    if (drill === undefined) {
        return state
    }

    const { tuning } = content
    const outcome = trainStats(state.creature, drill, action.intensity, state.coaches, content, state.rng)
    const worked = feel(
        applyTrainingCost({ ...state.creature, stats: outcome.stats }, drill, action.intensity, content),
        -tuning.intensity[action.intensity].spirits,
        0,
        tuning,
    )

    return withMoment(
        {
            ...state,
            rng: outcome.rng,
            creature: { ...worked, techniques: learnTechniques(worked, drill.id, content) },
            ledger: { ...state.ledger, regimen: 'train' },
        },
        'train',
        content,
    )
}

function rest(state: State, content: Content): State {
    return withMoment(
        {
            ...state,
            creature: applyRest(state.creature, content),
            ledger: { ...state.ledger, regimen: 'rest' },
        },
        'rest',
        content,
    )
}

function play(state: State, action: PlayAction, content: Content): State {
    const pastime = findPastime(content, action.pastime)
    if (pastime === undefined) {
        return state
    }
    return withMoment(
        {
            ...state,
            creature: applyPastime(state.creature, pastime, content.tuning),
            ledger: { ...state.ledger, regimen: 'play' },
        },
        'play',
        content,
    )
}

/** Praise or a scolding, once. The moment stays on the ledger with its answer. */
function respond(state: State, action: RespondAction, content: Content): State {
    const { moment } = state.ledger
    if (moment === null) {
        return state
    }
    return {
        ...state,
        creature: applyAnswer(state.creature, moment.habit, action.answer, content.tuning),
        ledger: { ...state.ledger, moment: { ...moment, answer: action.answer } },
    }
}

function feed(state: State, action: FeedAction, content: Content): State {
    const food = findFood(content, action.food)
    if (food === undefined) {
        return state
    }

    return {
        ...state,
        creature: {
            ...applyTaste(applyFeed(state.creature, food, content.tuning), food.id, content.tuning),
            tasted: state.creature.tasted.includes(food.id)
                ? state.creature.tasted
                : [...state.creature.tasted, food.id],
        },
        ledger: { ...state.ledger, fed: true },
    }
}

function enterTournament(state: State, action: EnterTournamentAction, content: Content): State {
    const tournament = findTournament(content, action.tournament)
    if (tournament === undefined) {
        return state
    }
    return withMoment(runTournament(state, tournament, action.stance, content, action.calls), 'compete', content)
}

/**
 * Succession: the dead creature is retired and its successor seated, in one
 * step and with no month between them. The farm keeps its purse, its clock,
 * its RNG stream, and every coach the legacy does not overwrite.
 *
 * Nothing here revives anything. The dead creature leaves at most a frozen
 * roster entry or the surplus its offspring inherited (ADR 0008), and the
 * ledger is already clear because `advance_month` is the only writer of
 * lifespan 0 and it clears the ledger last.
 *
 * The successor is the shrine's reading of the action's keyword. Naming a
 * keyword rather than a breed is what makes the shrine the only door: a
 * caller can no longer seat a creature content did not name, and the "unknown
 * breed" identity case disappears because every string reads to something.
 *
 * `arrival` moves to the current month: the successor's own clock starts here,
 * and everything that reasons about a creature's age reads it (ADR 0009).
 *
 * The purse resets to `money.initial`. It used to carry over, which sounds
 * generous and played as a poverty trap: a creature that spent its winnings
 * left its successor unable to pay an entry fee, so the successor stalled a
 * rank below through no decision of the player's, and the farm oscillated
 * between rich and broke generations. Money is now per creature, and the
 * ratchet is coaches and offspring alone (ADR 0009).
 */
function succeed(state: State, action: SucceedAction, content: Content): State {
    const parent = state.creature.origin
    const origin = consultShrine(action.keyword, content)

    const stats =
        action.legacy === 'offspring'
            ? offspringStats(state.creature.stats, parent, origin, content.tuning)
            : origin.base

    // Character runs in the line with the stats, and by the same legacy.
    const own = innateHabits(origin.temper, content)
    const habits = action.legacy === 'offspring' ? inheritedHabits(state.creature.habits, own, content) : own

    const coaches =
        action.legacy === 'coach'
            ? withCoach(
                  state.coaches,
                  { breed: parent.breed, stats: { ...state.creature.stats } },
                  action.replace,
                  content.tuning,
              )
            : state.coaches

    return {
        ...state,
        arrival: state.month,
        money: content.tuning.money.initial,
        generation: state.generation + 1,
        creature: newborn(origin, content, stats, habits),
        coaches,
    }
}

/**
 * The month boundary, in the order the spec fixes: an unanswered moment
 * settles into silence, then meters drift, then the month is charged against
 * lifespan, then the calendar and the ledger turn over. The order matters --
 * mistreatment and overwork are both judged on the drifted meters.
 *
 * The purse moves by what the habits found or lost, and never below 0. A
 * month's find and its prize together stay under `money.boundPerMonth` by
 * content validation, which is what keeps invariant 4.
 */
function advanceMonth(state: State, content: Content): State {
    const { tuning } = content
    const settled = settleMoment(state.creature, state.ledger.moment, tuning)
    const drifted = applyFeelingsStep(applyPassiveStep(settled, content), tuning)
    const aged = applyAging(drifted, tuning)
    const found = habitBonus(settled.habits, 'coins', content)

    return {
        ...state,
        month: state.month + 1,
        money: Math.max(0, state.money + found),
        creature: aged,
        ledger: EMPTY_LEDGER,
    }
}

export function reduce(state: State, action: Action, content: Content): State {
    if (!isApplicable(state, action, content)) {
        return state
    }

    switch (action.type) {
        case 'train': {
            return train(state, action, content)
        }
        case 'rest': {
            return rest(state, content)
        }
        case 'play': {
            return play(state, action, content)
        }
        case 'respond': {
            return respond(state, action, content)
        }
        case 'feed': {
            return feed(state, action, content)
        }
        case 'enter_tournament': {
            return enterTournament(state, action, content)
        }
        case 'succeed': {
            return succeed(state, action, content)
        }
        case 'advance_month': {
            return advanceMonth(state, content)
        }
    }
}
