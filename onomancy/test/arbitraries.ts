/**
 * fast-check generators shared by the property tests. Actions are drawn from
 * the ids the committed content actually has, so a generated sequence
 * exercises the systems rather than the unknown-id branch.
 */
import * as fc from 'fast-check'

import type { Content } from '@content/schema/index'
import { INTENSITIES, TECHNIQUE_CLASSES } from '@content/schema/index'
import { balanced } from '@policies/index'
import type { Action, State, SucceedAction } from '@sim/index'
import { ANSWERS, initialState, reduce } from '@sim/index'

/**
 * Any string is a keyword: the sim hashes exactly the code points it is
 * given, imposes no length limit and no character rule, and has no
 * canonicalisation to route around. So the arbitrary is deliberately hostile
 * -- the empty string, whitespace, astral code points, long strings -- because
 * every one of those is a creature somebody could ask for.
 */
export const keywordArbitrary: fc.Arbitrary<string> = fc.oneof(
    fc.constant(''),
    fc.constantFrom('reference', 'fable', 'Fable', 'fable ', ' ', '\u{1F300}', 'gänseblümchen'),
    fc.string(),
    fc.string({ unit: 'binary' }),
    fc.string({ unit: 'grapheme' }),
    fc.string({ minLength: 0, maxLength: 64, unit: 'grapheme-composite' }),
)

/**
 * `succeed` over random keywords, the three legacies, and small replacement
 * indices. `replace` is drawn as "absent or a small integer" rather than as a
 * nullable field: `exactOptionalPropertyTypes` means an explicit `undefined`
 * is not the same thing as an omitted key, and the reducer distinguishes them.
 */
function succeedArbitrary(content: Content): fc.Arbitrary<SucceedAction> {
    const slots = content.tuning.coach.slots
    return fc
        .record({
            legacy: fc.constantFrom('coach' as const, 'offspring' as const, 'none' as const),
            keyword: keywordArbitrary,
            replace: fc.option(fc.integer({ min: 0, max: slots }), { nil: undefined }),
        })
        .map(({ legacy, keyword, replace }): SucceedAction =>
            replace === undefined
                ? { type: 'succeed', legacy, keyword }
                : { type: 'succeed', legacy, keyword, replace },
        )
}

export function actionArbitrary(content: Content): fc.Arbitrary<Action> {
    const drillIds = content.drills.map((drill) => drill.id)
    const foodIds = content.foods.map((food) => food.id)
    const pastimeIds = content.pastimes.map((pastime) => pastime.id)
    const tournamentIds = content.tournaments.map((tournament) => tournament.id)

    return fc.oneof(
        fc.record({
            type: fc.constant('train' as const),
            drill: fc.constantFrom(...drillIds),
            intensity: fc.constantFrom(...INTENSITIES),
        }),
        fc.constant({ type: 'rest' as const }),
        fc.record({ type: fc.constant('play' as const), pastime: fc.constantFrom(...pastimeIds) }),
        fc.record({ type: fc.constant('respond' as const), answer: fc.constantFrom(...ANSWERS) }),
        fc.record({ type: fc.constant('feed' as const), food: fc.constantFrom(...foodIds) }),
        fc.record({
            type: fc.constant('enter_tournament' as const),
            tournament: fc.constantFrom(...tournamentIds),
            // Every stance is admissible, including one the creature knows no
            // technique of: selection falls through to what it does know.
            stance: fc.constantFrom(...TECHNIQUE_CLASSES),
        }),
        succeedArbitrary(content),
        fc.constant({ type: 'advance_month' as const }),
    )
}

export function actionSequenceArbitrary(content: Content): fc.Arbitrary<Action[]> {
    return fc.array(actionArbitrary(content), { minLength: 1, maxLength: 200 })
}

/** Seeds fast-check draws from. Kept small and integral; the RNG is seeded, not random. */
export const seedArbitrary = fc.integer({ min: -100_000, max: 100_000 })

/** `start` played by the balanced policy until its creature dies. */
function liveOut(start: State, content: Content): State {
    let state = start
    while (state.creature.lifespan > 0) {
        state = reduce(state, balanced(state, content), content)
    }
    return state
}

/**
 * A farm at its creature's death, optionally after a succession or two.
 *
 * Random sequences never reach one on their own: a fresh creature needs
 * hundreds of actions to die and the action arbitrary emits at most 200. The
 * properties that have to see a succession start here and append a random
 * suffix instead.
 */
export function deadFarmArbitrary(content: Content): fc.Arbitrary<State> {
    return fc
        .tuple(
            seedArbitrary,
            fc.integer({ min: 0, max: 2 }),
            fc.constantFrom('coach' as const, 'offspring' as const, 'none' as const),
            keywordArbitrary,
            keywordArbitrary,
        )
        .map(([seed, successions, legacy, first, successor]) => {
            let state = liveOut(initialState(seed, first, content), content)
            for (let done = 0; done < successions; done += 1) {
                const full = legacy === 'coach' && state.coaches.length >= content.tuning.coach.slots
                state = reduce(
                    state,
                    full
                        ? { type: 'succeed', legacy: 'coach', keyword: successor, replace: 0 }
                        : { type: 'succeed', legacy, keyword: successor },
                    content,
                )
                state = liveOut(state, content)
            }
            return state
        })
}
