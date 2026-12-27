/**
 * The shared skeleton of every policy in this directory: a fixed train/rest
 * cadence, one feed, one month, repeat.
 *
 * Cadences are policy definitions, not balance constants, so the numbers live
 * here as literals rather than in `tuning.json` (design.md D7).
 *
 * Drills are chosen by how many training months have already happened, not by
 * the month number. Indexing by month would alias: `train-heavy` rests every
 * fourth month, so `month % 4` would hand it the same three drills forever and
 * never the fourth.
 *
 * A tournament month is not a cadence month. Competing spends the regimen
 * slot, so the cadence is run over the months the ladder leaves alone at the
 * creature's own rank -- otherwise a meet would silently eat a rest and the
 * two policies would stop differing only in cadence.
 *
 * "Already happened" means to *this creature*, not on this farm. Every phase
 * here is measured from `state.arrival`, so a generation-3 creature starts its
 * rotation on the same drill the first one did. Phasing off the farm clock is
 * what made the chained control drift 17 points and cost the ratchet its climb
 * assertion (ADR 0009); with the farm's first creature arriving in month 0 the
 * two readings coincide, which is why the single-lifecycle snapshot did not
 * move when this was fixed.
 */
import type { Content, Intensity, TechniqueClass, Tournament } from '@content/schema/index.ts'
import { rankIndex } from '@content/schema/index.ts'
import type { Action, State } from '@sim/index.ts'
import { creatureAge, isApplicable, knownTastes, openPastimes } from '@sim/index.ts'

export interface Cadence {
    /** Length of the repeating pattern, in months. */
    readonly period: number
    /** Phases within the period spent resting. Everything else is training. */
    readonly restPhases: readonly number[]
    /**
     * Phases within the period spent on a pastime: every open one in turn.
     * Absent means none, which is what the reference policies do. Disjoint from
     * `restPhases`.
     */
    readonly playPhases?: readonly number[]
    /**
     * Index in content order of the one drill to train. Absent means the
     * rotation: every drill in turn, which is what the three cadence policies
     * do. Present makes the policy a focus policy, which is how the sweep asks
     * whether two keywords want to be trained differently.
     */
    readonly drill?: number
    /**
     * The class every meet is entered in. Absent means `strike`, the innate
     * class and the one a creature that learned nothing fights in whatever it
     * names -- so `strike` is the closest thing to neutral a required payload
     * has, and it is what the reference policies use. Present makes the policy
     * a stance policy, which is how the sweep asks whether every class is live
     * (design D6, D13).
     */
    readonly stance?: TechniqueClass
}

const TRAINING_INTENSITY: Intensity = 'normal'

/** The stance a policy enters in when its cadence names none. */
export const REFERENCE_STANCE: TechniqueClass = 'strike'

/**
 * Whether `tournament` is one `reduce` would accept from `state` this month.
 */
function enterable(state: State, tournament: Tournament, content: Content, stance: TechniqueClass): boolean {
    return isApplicable(state, { type: 'enter_tournament', tournament: tournament.id, stance }, content)
}

/**
 * The cheapest entry fee the ladder charges at this creature's own rank. What
 * "broke" is measured against: a purse below it cannot buy a promotion this
 * year or any later one, because the fee does not move.
 */
function ownRankFloorFee(state: State, content: Content): number {
    let cheapest = Number.POSITIVE_INFINITY
    for (const tournament of content.tournaments) {
        if (tournament.rank !== state.creature.rank) {
            continue
        }
        if (tournament.entryFee < cheapest) {
            cheapest = tournament.entryFee
        }
    }
    return cheapest
}

/**
 * The meet this month, if this creature has one: the first tournament in
 * content order at its own rank that `reduce` would actually accept, and
 * otherwise -- and only when the purse cannot reach its own rank at all -- the
 * highest meet below its rank that it can.
 *
 * The fallback is what keeps a creature in the game. Winning below your rank
 * pays but does not promote, so entering down is never the better move for a
 * player who can afford their own rank, and the unguarded version is worse
 * than the bug it fixes: a creature with a D meet every month farms it forever
 * and never trains. Guarded on `money < ownRankFloorFee` it fires only when
 * the alternative is sitting the rest of a life out, which on the committed
 * ladder is what a broke creature otherwise does for forty-five months
 * (ADR 0013).
 *
 * Cheapest fee at the rank rather than this month's fee: the question is
 * whether the purse can ever buy an entry at this rank again, and a creature
 * that can afford next quarter's meet should train for it rather than spend
 * the stake down the ladder.
 */
function meetThisMonth(state: State, content: Content, stance: TechniqueClass): Tournament | undefined {
    const own = content.tournaments.find(
        (tournament) => tournament.rank === state.creature.rank && enterable(state, tournament, content, stance),
    )
    if (own !== undefined) {
        return own
    }
    if (state.money >= ownRankFloorFee(state, content)) {
        return undefined
    }

    // Below its rank, highest first: the deepest bracket the purse can still
    // reach is the one that pays best and teaches most.
    let best: Tournament | undefined
    for (const tournament of content.tournaments) {
        if (rankIndex(tournament.rank) >= rankIndex(state.creature.rank)) {
            continue
        }
        if (!enterable(state, tournament, content, stance)) {
            continue
        }
        if (best === undefined || rankIndex(tournament.rank) > rankIndex(best.rank)) {
            best = tournament
        }
    }
    return best
}

/**
 * Months of *this creature's* life that the ladder claimed at this rank. The
 * calendar repeats every year, so the whole years are arithmetic; only the
 * part-year tail needs walking, and it is shorter than a year.
 *
 * Counting from the creature's arrival rather than from farm month 0 is what
 * keeps the phase per creature. A creature arriving mid-year is not credited
 * with the meets its predecessors sat.
 *
 * Own-rank meets only. A month spent on a meet *below* its rank also spent the
 * regimen slot, but whether the fallback fired in a given past month depended
 * on the purse at the time and a policy has no memory, so it cannot be
 * reconstructed. It is therefore not subtracted, and a dropped-rank meet
 * advances the phase by one where an own-rank meet would not. The phase is
 * still non-decreasing, so that is a shift in which months rest and never an
 * alias on the drill rotation (ADR 0013).
 */
function meetsBefore(state: State, content: Content): number {
    const monthsPerYear = content.tuning.calendar.monthsPerYear
    const own = content.tournaments.filter((t) => t.rank === state.creature.rank)
    const months = new Set(own.map((t) => t.monthOfYear))

    const age = creatureAge(state)
    const wholeYears = Math.floor(age / monthsPerYear)

    let tail = 0
    for (let month = state.arrival + wholeYears * monthsPerYear; month < state.month; month += 1) {
        if (months.has(month % monthsPerYear)) {
            tail += 1
        }
    }
    return wholeYears * months.size + tail
}

/** What a cadence does with one of its months. */
type MonthKind = 'train' | 'rest' | 'play'

function kindOf(cadence: Cadence, phase: number): MonthKind {
    const step = phase % cadence.period
    if (cadence.restPhases.includes(step)) {
        return 'rest'
    }
    return cadence.playPhases?.includes(step) === true ? 'play' : 'train'
}

/** How many months of one kind happened strictly before cadence position `phase`. */
function countBefore(cadence: Cadence, kind: MonthKind, phase: number): number {
    const completed = Math.floor(phase / cadence.period)
    let perPeriod = 0
    let withinCurrent = 0
    for (let step = 0; step < cadence.period; step += 1) {
        if (kindOf(cadence, step) !== kind) {
            continue
        }
        perPeriod += 1
        if (step < phase % cadence.period) {
            withinCurrent += 1
        }
    }
    return completed * perPeriod + withinCurrent
}

/**
 * The month's meal: the first food in content order that the creature is not
 * known to hate. Every policy feeds a hated food at most once, because the
 * first bite is how it finds out.
 */
function meal(state: State, content: Content) {
    const { hates } = knownTastes(state.creature)
    return content.foods.find((food) => food.id !== hates)
}

/**
 * Builds a policy: spend the regimen slot, then the feed slot, then end the
 * month. The state's own ledger says which of the three is next, so a policy
 * needs no memory and never emits an action `reduce` would ignore.
 */
export function cadencePolicy(cadence: Cadence) {
    const stance = cadence.stance ?? REFERENCE_STANCE
    return (state: State, content: Content): Action => {
        if (state.ledger.regimen === 'none') {
            const meet = meetThisMonth(state, content, stance)
            if (meet !== undefined) {
                return { type: 'enter_tournament', tournament: meet.id, stance }
            }

            const phase = creatureAge(state) - meetsBefore(state, content)
            const kind = kindOf(cadence, phase)
            if (kind === 'play') {
                const open = openPastimes(state, content)
                const pastime = open[countBefore(cadence, 'play', phase) % open.length]
                if (pastime !== undefined) {
                    return { type: 'play', pastime: pastime.id }
                }
            }
            if (kind === 'rest') {
                return { type: 'rest' }
            }
            const index = cadence.drill ?? countBefore(cadence, 'train', phase) % content.drills.length
            const drill = content.drills[index]
            // Content guarantees at least one drill; resting is the honest fallback.
            if (drill === undefined) {
                return { type: 'rest' }
            }
            return { type: 'train', drill: drill.id, intensity: TRAINING_INTENSITY }
        }

        if (!state.ledger.fed) {
            const food = meal(state, content)
            if (food !== undefined) {
                return { type: 'feed', food: food.id }
            }
        }

        return { type: 'advance_month' }
    }
}
