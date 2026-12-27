/**
 * Scripted players for the balance harness and the CLI. A policy is a pure
 * function from state to the next action; it never reads the RNG and never
 * remembers anything the state does not already say.
 */
import { balanced } from './balanced.ts'
import { alwaysCoach } from './dispositions/always-coach.ts'
import { alwaysCombine } from './dispositions/always-combine.ts'
import { coachThenCombine } from './dispositions/coach-then-combine.ts'
import { noRatchet } from './dispositions/no-ratchet.ts'
import { restHeavy } from './rest-heavy.ts'
import { trainHeavy } from './train-heavy.ts'
import type { Disposition, Policy } from './types.ts'

export type { Disposition, Policy } from './types.ts'

/** Insertion order is the order the harness reports and the CLI lists. */
export const policies = {
    balanced,
    'rest-heavy': restHeavy,
    'train-heavy': trainHeavy,
} as const satisfies Record<string, Policy>

export type PolicyName = keyof typeof policies

export const policyNames = Object.keys(policies) as readonly PolicyName[]

export function isPolicyName(name: string): name is PolicyName {
    return Object.hasOwn(policies, name)
}

/**
 * What a policy does with a creature that has died. Insertion order is the
 * order the chained harness reports and the CLI lists; `no-ratchet` is first
 * because it is the control every other row is read against.
 */
export const dispositions = {
    'no-ratchet': noRatchet,
    'always-coach': alwaysCoach,
    'always-combine': alwaysCombine,
    'coach-then-combine': coachThenCombine,
} as const satisfies Record<string, Disposition>

export type DispositionName = keyof typeof dispositions

export const dispositionNames = Object.keys(dispositions) as readonly DispositionName[]

export function isDispositionName(name: string): name is DispositionName {
    return Object.hasOwn(dispositions, name)
}

export { balanced, restHeavy, trainHeavy }
// Built per drill by the sweep, deliberately absent from `policies`: they are
// a measurement instrument, not a way to play (design D13).
export { focus, focusName } from './focus.ts'
// Built per technique class by the sweep, and absent from `policies` for the
// same reason: an instrument, not a way to play (design D13).
export { stance, stanceName } from './stance.ts'
// What a player says to a moment, and the two players who use pastimes. The
// character mode's instruments, and absent from `policies` like the others.
export type { AnswerRule, TrainingPlan } from './answers.ts'
export {
    alwaysPraise,
    alwaysScold,
    answering,
    buildOf,
    fickle,
    habitWorth,
    planFor,
    silent,
    towardPlan,
} from './answers.ts'
export { idler, playful } from './pastimes.ts'
export type { Cadence } from './cadence.ts'
export { cadencePolicy, REFERENCE_STANCE } from './cadence.ts'
export { alwaysCoach, alwaysCombine, coachThenCombine, noRatchet }
export { weakestCoach } from './dispositions/always-coach.ts'
export { chain } from './chain.ts'
