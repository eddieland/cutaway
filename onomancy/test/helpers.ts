import type { Breed, Technique, TechniqueClass } from '@content/schema/index'
import { STAT_IDS } from '@content/schema/index'
/** Shared fixtures. The committed content is the fixture; there is no mock sim. */
import { loadContent } from '@content/validate'
import { balanced } from '@policies/index'
import type { Coach, Combatant, Creature, Origin, Stats, State } from '@sim/index'
import { consultShrine, initialState, reduce, SHRINE_VERSION } from '@sim/index'
import type { RngState } from '@sim/rng'
import { nextInt } from '@sim/rng'

export const content = loadContent()
export const { tuning } = content

function required<T>(value: T | undefined, what: string): T {
    if (value === undefined) {
        throw new Error(`test fixture: content has no ${what}`)
    }
    return value
}

export const firstDrill = required(content.drills[0], 'drills')
export const firstFood = required(content.foods[0], 'foods')
export const defaultBreed = required(content.breeds[0], 'breeds')

/** The innate blow every breed knows: `power` scale, `accuracy` 0, `tempo` scale. */
export const PLAIN_BLOW = 'plain-blow'

/**
 * The keyword the fixtures are seated from. The harness's reference keyword,
 * so a test and a snapshot row describe the same creature. Fixed blind, and
 * not to be changed on account of what it reads to (design D8).
 */
export const FIXTURE_KEYWORD = 'reference'

/** What `FIXTURE_KEYWORD` reads to under the committed content and tuning. */
export const fixtureOrigin = consultShrine(FIXTURE_KEYWORD, content)

export function freshState(seed = 1, keyword = FIXTURE_KEYWORD): State {
    return initialState(seed, keyword, content)
}

/** The stream after the two draws every regimen action ends with. */
export function afterMoment(rng: RngState): RngState {
    return nextInt(nextInt(rng, 0, tuning.scale - 1)[1], 0, tuning.scale - 1)[1]
}

/** A state with some creature fields overridden. Handy for edge conditions. */
export function withCreature(state: State, patch: Partial<Creature>): State {
    return { ...state, creature: { ...state.creature, ...patch } }
}

/**
 * The same farm with a creature that brings nothing of its own: no temper, no
 * taste, neutral spirits, no habit. A test of one system's formula starts
 * here, so that what it measures is the formula.
 */
export function evenState(seed = 1, keyword = FIXTURE_KEYWORD): State {
    const state = freshState(seed, keyword)
    const temper = { bold: 0, warm: 0, lively: 0, stubborn: 0 }
    return withCreature(state, {
        origin: { ...state.creature.origin, temper, loves: '', hates: '' },
        spirits: tuning.spirits.neutral,
        habits: {},
    })
}

/** A state with the farm-level fields overridden: roster, generation, purse. */
export function withFarm(state: State, patch: Partial<Pick<State, 'coaches' | 'generation' | 'money'>>): State {
    return { ...state, ...patch }
}

/**
 * The origin a breed's centre is: what every reading of that breed reduces to
 * when the shrine's bands are 0. No keyword produces it under the committed
 * bands, which is the point -- a test that wants to reason about a breed
 * rather than about a reading says so here.
 */
export function centreOrigin(breed: Breed, keyword = breed.id): Origin {
    return {
        version: SHRINE_VERSION,
        keyword,
        breed: breed.id,
        base: { ...breed.baseStats },
        affinity: { ...breed.affinity },
        lifespanMonths: breed.lifespanMonths,
        temper: { bold: 0, warm: 0, lively: 0, stubborn: 0 },
        loves: '',
        hates: '',
    }
}

/** Content with every shrine band at 0: the shrine reduced to the breed. */
export const zeroBandContent = {
    ...content,
    tuning: {
        ...tuning,
        shrine: { base: { spread: 0 }, affinity: { spread: 0 }, lifespan: { spread: 0 }, temper: { spread: 0 } },
    },
}

/** The shipped technique with this id, or a failure that names the id. */
export function technique(id: string): Technique {
    return required(
        content.techniques.find((candidate) => candidate.id === id),
        `technique '${id}'`,
    )
}

/**
 * A combatant from ids: the ring's view of a side. Defaults to the innate
 * blow in the innate class, which is the pre-technique fighter exactly.
 */
export function combatant(
    stats: Stats,
    options: {
        readonly fatigue?: number
        readonly techniques?: readonly string[]
        readonly stance?: TechniqueClass
    } = {},
): Combatant {
    return {
        stats,
        fatigue: options.fatigue ?? 0,
        techniques: (options.techniques ?? [PLAIN_BLOW]).map((id) => technique(id)),
        stance: options.stance ?? 'strike',
    }
}

/** A stat block with every stat at `value`. The simplest coach to reason about. */
export function flatStats(value: number): Stats {
    return Object.fromEntries(STAT_IDS.map((stat) => [stat, value])) as unknown as Stats
}

/** A coach of the first breed in content whose six stats are all `value`. */
export function flatCoach(value: number, breed = defaultBreed.id): Coach {
    return { breed, stats: flatStats(value) }
}

/**
 * A farm at its creature's death, reached the way the harness reaches one:
 * by driving the reference policy from a seed. `successions` runs that many
 * `succeed` actions along the way, so a caller can ask for a dead farm that
 * already has a roster or an inherited creature.
 */
export function deadFarm(
    seed: number,
    successions = 0,
    legacy: 'coach' | 'offspring' | 'none' = 'coach',
    keyword = FIXTURE_KEYWORD,
): State {
    let state = freshState(seed, keyword)
    for (let done = 0; ;) {
        while (state.creature.lifespan > 0) {
            state = reduce(state, balanced(state, content), content)
        }
        if (done >= successions) {
            return state
        }
        const full = legacy === 'coach' && state.coaches.length >= tuning.coach.slots
        state = reduce(
            state,
            full
                ? { type: 'succeed', legacy: 'coach', keyword: state.creature.origin.keyword, replace: 0 }
                : { type: 'succeed', legacy, keyword: state.creature.origin.keyword },
            content,
        )
        done += 1
    }
}
