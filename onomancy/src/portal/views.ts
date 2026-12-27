/**
 * The views: what the sim knows, arranged for a screen.
 *
 * A view is plain data, a pure function of `(state, content)` -- or of
 * `(state, action, content)` for a meet -- and holds no value that is not the
 * sim's own or a rearrangement of one. Names are joined to ids here because
 * joining is arrangement; every number arrives from a sim query, because
 * numbers are facts and facts belong to the sim (ADR 0014).
 *
 * Nothing in a view says how long, how fast, where, or what colour. The sim
 * narrates and the renderer paces (ADR 0011), and the vocabulary ban that
 * covers the log's emitters covers this file too.
 */
import type { Content, RankId, StatId, TechniqueClass, TemperId } from '@content/schema/index.ts'
import { STAT_IDS, TEMPER_IDS } from '@content/schema/index.ts'
import type { BattleEvent, EnterTournamentAction, Habits, Legacy, Moment, Origin, State, Stats } from '@sim/index.ts'
import {
    calendar,
    coachBonus,
    consultShrine,
    contribution,
    creatureAge,
    effectAt,
    generations,
    heedChance,
    heldHabits,
    inheritedHabits,
    initialState,
    innateHabits,
    isPastimeOpen,
    knownTastes,
    narrateTournament,
    offspringStats,
    praiseWorth,
    rankIndex,
    restingSpirits,
    scoldingCost,
    spiritsBonus,
    techniqueProspects,
    TECHNIQUE_CLASSES,
} from '@sim/index.ts'

import type { Session } from './session.ts'

// ---------------------------------------------------------------------------
// The month
// ---------------------------------------------------------------------------

export interface StatView {
    readonly id: StatId
    readonly value: number
    readonly cap: number
    /** What the roster adds in the gym, in scale units. 0 with no coaches. */
    readonly bonus: number
}

export interface MeterView {
    readonly value: number
    readonly cap: number
}

export interface ResultView {
    readonly tournament: string
    readonly name: string
    readonly stance: TechniqueClass
    readonly roundsWon: number
    readonly won: boolean
}

/** Something the creature did this month, and what was said. */
export interface MomentView {
    readonly habit: string
    readonly name: string
    /** The habit's strength now, so after the answer when there is one. */
    readonly strength: number
    /** `none` while the moment is open to an answer. */
    readonly answer: Moment['answer']
}

export interface LedgerView {
    readonly regimen: string
    readonly fed: boolean
    readonly result: ResultView | null
    readonly moment: MomentView | null
}

export interface MonthView {
    /** The farm's clock. Never reset by a succession. */
    readonly month: number
    /** Where that falls in the calendar year. */
    readonly monthOfYear: number
    /** The creature's own months: `month - arrival`, never `month` (ADR 0009). */
    readonly age: number
    readonly generation: number
    readonly keyword: string
    readonly breed: string
    readonly breedName: string
    readonly lifespan: number
    readonly rank: RankId
    readonly money: number
    readonly alive: boolean
    readonly stats: readonly StatView[]
    readonly fatigue: MeterView
    readonly stress: MeterView
    readonly fullness: MeterView
    readonly weight: MeterView
    readonly spirits: MeterView
    readonly bond: MeterView
    readonly ledger: LedgerView
}

function momentView(state: State, content: Content): MomentView | null {
    const { moment } = state.ledger
    if (moment === null) {
        return null
    }
    const habit = content.habits.find((candidate) => candidate.id === moment.habit)
    return {
        habit: moment.habit,
        name: habit?.name ?? moment.habit,
        strength: state.creature.habits[moment.habit] ?? 0,
        answer: moment.answer,
    }
}

export function monthView(state: State, content: Content): MonthView {
    const { tuning } = content
    const { creature } = state
    const { origin } = creature
    const bonus = coachBonus(state.coaches, tuning)
    const breed = content.breeds.find((candidate) => candidate.id === origin.breed)
    const result = state.ledger.tournament
    const meet = result === null ? undefined : content.tournaments.find((candidate) => candidate.id === result.id)

    return {
        month: state.month,
        monthOfYear: state.month % tuning.calendar.monthsPerYear,
        age: creatureAge(state),
        generation: state.generation,
        keyword: origin.keyword,
        breed: origin.breed,
        breedName: breed?.name ?? origin.breed,
        lifespan: creature.lifespan,
        rank: creature.rank,
        money: state.money,
        alive: creature.lifespan > 0,
        stats: STAT_IDS.map((stat) => ({
            id: stat,
            value: creature.stats[stat],
            cap: tuning.stats.cap,
            bonus: bonus[stat],
        })),
        fatigue: { value: creature.fatigue, cap: tuning.fatigue.cap },
        stress: { value: creature.stress, cap: tuning.stress.cap },
        fullness: { value: creature.fullness, cap: tuning.fullness.cap },
        weight: { value: creature.weight, cap: tuning.weight.cap },
        spirits: { value: creature.spirits, cap: tuning.spirits.cap },
        bond: { value: creature.bond, cap: tuning.bond.cap },
        ledger: {
            regimen: state.ledger.regimen,
            fed: state.ledger.fed,
            result:
                result === null
                    ? null
                    : {
                          tournament: result.id,
                          name: meet?.name ?? result.id,
                          stance: result.stance,
                          roundsWon: result.roundsWon,
                          won: result.won,
                      },
            moment: momentView(state, content),
        },
    }
}

// ---------------------------------------------------------------------------
// The character
// ---------------------------------------------------------------------------

export interface TemperView {
    readonly id: TemperId
    /** In `[-limit, +limit]`. 0 is the middle, and neither end is the good one. */
    readonly value: number
    readonly limit: number
}

export interface FoodView {
    readonly food: string
    readonly name: string
}

export interface EffectView {
    readonly kind: string
    /** The stat it moves, or `null` for a kind that has none. */
    readonly stat: StatId | null
    /** What it is worth at full strength, in the kind's own unit. */
    readonly full: number
    /** What it is worth at the strength the creature holds. */
    readonly now: number
}

export interface HabitView {
    readonly habit: string
    readonly name: string
    readonly strength: number
    readonly cap: number
    readonly effects: readonly EffectView[]
}

export interface CharacterView {
    readonly temper: readonly TemperView[]
    readonly spirits: {
        readonly value: number
        readonly cap: number
        /** Where its temper lets them settle. */
        readonly resting: number
        /** What they add to a month of training, in scale units. Below 0 is a loss. */
        readonly training: number
    }
    readonly bond: MeterView
    /** What the farm has found out about its tastes. `null` is "not yet". */
    readonly loves: FoodView | null
    readonly hates: FoodView | null
    /** What praise is worth now, in scale units, and what a scolding costs in bond. */
    readonly praiseWorth: number
    readonly scoldingCost: number
    /** Every habit in content order, the ones it does not have at strength 0. */
    readonly habits: readonly HabitView[]
}

function foodView(id: string | null, content: Content): FoodView | null {
    if (id === null) {
        return null
    }
    const food = content.foods.find((candidate) => candidate.id === id)
    return { food: id, name: food?.name ?? id }
}

/**
 * What the creature is like, and what that is worth.
 *
 * The tastes are the sim's `knownTastes` and never the origin's two fields. A
 * client that read the origin would tell the player what only a meal can.
 */
export function characterView(state: State, content: Content): CharacterView {
    const { tuning } = content
    const { creature } = state
    const known = knownTastes(creature)

    return {
        temper: TEMPER_IDS.map((axis) => ({
            id: axis,
            value: creature.origin.temper[axis],
            limit: tuning.shrine.temper.spread,
        })),
        spirits: {
            value: creature.spirits,
            cap: tuning.spirits.cap,
            resting: restingSpirits(creature.origin.temper, tuning),
            training: spiritsBonus(creature.spirits, tuning),
        },
        bond: { value: creature.bond, cap: tuning.bond.cap },
        loves: foodView(known.loves, content),
        hates: foodView(known.hates, content),
        praiseWorth: praiseWorth(creature, tuning),
        scoldingCost: scoldingCost(creature, tuning),
        habits: content.habits.map((habit) => {
            const strength = creature.habits[habit.id] ?? 0
            return {
                habit: habit.id,
                name: habit.name,
                strength,
                cap: tuning.habits.cap,
                effects: habit.effects.map((effect) => ({
                    kind: effect.kind,
                    stat: 'stat' in effect ? effect.stat : null,
                    full: effect.amount,
                    now: effectAt(effect.amount, strength, tuning),
                })),
            }
        }),
    }
}

// ---------------------------------------------------------------------------
// The pastimes
// ---------------------------------------------------------------------------

export interface PastimeView {
    readonly pastime: string
    readonly name: string
    /** The farm generation it opens at, and whether this farm has reached it. */
    readonly opensAt: number
    readonly open: boolean
    /** Signed changes to each meter. Below 0 on `fatigue` and `stress` is recovery. */
    readonly fatigue: number
    readonly stress: number
    readonly spirits: number
    readonly bond: number
    readonly weight: number
    readonly gain: { readonly id: StatId; readonly value: number } | null
}

export interface PastimesView {
    readonly pastimes: readonly PastimeView[]
}

/** Everything there is to do instead of work, the ones not open yet included. */
export function pastimesView(state: State, content: Content): PastimesView {
    return {
        pastimes: content.pastimes.map((pastime) => ({
            pastime: pastime.id,
            name: pastime.name,
            opensAt: pastime.opensAt,
            open: isPastimeOpen(state, pastime),
            fatigue: pastime.fatigue,
            stress: pastime.stress,
            spirits: pastime.spirits,
            bond: pastime.bond,
            weight: pastime.weight,
            gain: pastime.gain === undefined ? null : { id: pastime.gain.stat, value: pastime.gain.amount },
        })),
    }
}

// ---------------------------------------------------------------------------
// The kit
// ---------------------------------------------------------------------------

export interface KnownView {
    readonly technique: string
    readonly name: string
    readonly class: TechniqueClass
    readonly innate: boolean
}

export interface ProspectView {
    readonly technique: string
    readonly name: string
    readonly class: TechniqueClass
    readonly drill: string
    readonly drillName: string
    /** Points still wanted on each stat. All zeroes means "next month". */
    readonly shortfall: readonly { readonly id: StatId; readonly value: number }[]
}

export interface KitView {
    readonly known: readonly KnownView[]
    readonly prospects: readonly ProspectView[]
}

/**
 * What the creature knows and what its breed may still learn.
 *
 * The prospects are `techniqueProspects` with each drill's name joined on,
 * and nothing else: whether a drill is worth the month is the player's
 * judgment, and a "recommended" flag here would be the portal making it.
 */
export function kitView(state: State, content: Content): KitView {
    const { creature } = state

    const known = creature.techniques.flatMap((id): KnownView[] => {
        const technique = content.techniques.find((candidate) => candidate.id === id)
        // An id this content no longer has is skipped, the way the ring skips it.
        if (technique === undefined) {
            return []
        }
        return [{ technique: id, name: technique.name, class: technique.class, innate: technique.innate }]
    })

    const prospects = techniqueProspects(creature, content).map((prospect): ProspectView => {
        const drill = content.drills.find((candidate) => candidate.id === prospect.drill)
        return {
            technique: prospect.technique.id,
            name: prospect.technique.name,
            class: prospect.technique.class,
            drill: prospect.drill,
            drillName: drill?.name ?? prospect.drill,
            shortfall: STAT_IDS.map((stat) => ({ id: stat, value: prospect.shortfall[stat] })),
        }
    })

    return { known, prospects }
}

// ---------------------------------------------------------------------------
// The calendar
// ---------------------------------------------------------------------------

export interface MeetView {
    readonly tournament: string
    readonly name: string
    readonly rank: RankId
    readonly monthsUntil: number
    readonly fee: number
    readonly prize: number
    readonly rounds: number
    /** Whether the creature has climbed far enough to be let in. */
    readonly ranked: boolean
}

export interface CalendarView {
    readonly meets: readonly MeetView[]
}

/**
 * Every meet with the wait until it comes round.
 *
 * `ranked` is `rankIndex`, which is the sim's own ordering of the ladder and
 * not a second copy of the entry check: whether the creature may actually
 * enter *this* month is `applicability`'s answer, and a client reads it off
 * the move rather than off this row.
 */
export function calendarView(state: State, content: Content): CalendarView {
    const held = rankIndex(state.creature.rank)
    return {
        meets: calendar(state, content).map((entry) => ({
            tournament: entry.tournament.id,
            name: entry.tournament.name,
            rank: entry.tournament.rank,
            monthsUntil: entry.monthsUntil,
            fee: entry.tournament.entryFee,
            prize: entry.tournament.prize,
            rounds: entry.tournament.opponents.length,
            ranked: held >= rankIndex(entry.tournament.rank),
        })),
    }
}

// ---------------------------------------------------------------------------
// The roster
// ---------------------------------------------------------------------------

export interface CoachView {
    readonly slot: number
    readonly breed: string
    readonly breedName: string
    readonly stats: readonly { readonly id: StatId; readonly value: number }[]
    /** What this coach is worth per stat, in scale units. */
    readonly contribution: readonly { readonly id: StatId; readonly value: number }[]
}

export interface RosterView {
    readonly slots: number
    readonly free: number
    readonly coaches: readonly CoachView[]
}

export function rosterView(state: State, content: Content): RosterView {
    const { tuning } = content
    const coaches = state.coaches.map((coach, slot): CoachView => {
        const per = contribution(coach, tuning)
        const breed = content.breeds.find((candidate) => candidate.id === coach.breed)
        return {
            slot,
            breed: coach.breed,
            breedName: breed?.name ?? coach.breed,
            stats: STAT_IDS.map((stat) => ({ id: stat, value: coach.stats[stat] })),
            contribution: STAT_IDS.map((stat) => ({ id: stat, value: per[stat] })),
        }
    })

    return { slots: tuning.coach.slots, free: tuning.coach.slots - coaches.length, coaches }
}

// ---------------------------------------------------------------------------
// The meet
// ---------------------------------------------------------------------------

export interface BattleView {
    readonly round: number
    readonly opponent: string
    readonly opponentName: string
    readonly winner: string
    readonly beats: readonly BattleEvent[]
}

export interface MeetDayView {
    readonly tournament: string
    readonly name: string
    readonly stance: TechniqueClass
    readonly battles: readonly BattleView[]
}

/**
 * The meet this entry would be, told: one battle per round actually fought,
 * each with its opponent, its beats in order, and its winner.
 *
 * `narrateTournament` is the only source of beats and the order of the events
 * is the only temporal information in them. Taking this view leaves the state
 * alone -- it is a pure function of the state before the action and the
 * action, like every other log (ADR 0011). An entry the sim would refuse
 * narrates nothing, and this returns no battles.
 */
export function meetView(state: State, action: EnterTournamentAction, content: Content): MeetDayView {
    const tournament = content.tournaments.find((candidate) => candidate.id === action.tournament)
    const logs = narrateTournament(state, action, content)

    return {
        tournament: action.tournament,
        name: tournament?.name ?? action.tournament,
        stance: action.stance,
        battles: logs.map((log, round): BattleView => {
            const opponent = tournament?.opponents[round]
            return {
                round,
                opponent: opponent?.id ?? '',
                opponentName: opponent?.name ?? '',
                winner: log.winner,
                beats: log.events,
            }
        }),
    }
}

/** What a player needs in a corner: how likely the creature is to listen, and what each class is worth to it. */
export interface CornerView {
    /** In scale units, out of `scale`. */
    readonly heed: number
    readonly scale: number
    /** The class it leads with when nobody calls: the one it knows most of, and its innate one before that. */
    readonly lead: TechniqueClass
}

export function cornerView(state: State, content: Content): CornerView {
    const { creature } = state
    const count = (wanted: TechniqueClass): number =>
        content.techniques.filter(
            (technique) => technique.class === wanted && creature.techniques.includes(technique.id),
        ).length
    let lead: TechniqueClass = TECHNIQUE_CLASSES[0]
    for (const candidate of TECHNIQUE_CLASSES) {
        if (count(candidate) > count(lead)) {
            lead = candidate
        }
    }
    return { heed: heedChance(creature, content), scale: content.tuning.scale, lead }
}

// ---------------------------------------------------------------------------
// The succession
// ---------------------------------------------------------------------------

export interface HeldHabitView {
    readonly habit: string
    readonly name: string
    readonly strength: number
}

function heldHabitViews(habits: Habits, content: Content): readonly HeldHabitView[] {
    return heldHabits(habits, content).map((held) => ({
        habit: held.habit.id,
        name: held.habit.name,
        strength: held.strength,
    }))
}

export interface SuccessionView {
    readonly keyword: string
    /** What the shrine reads `keyword` to: the successor, whichever legacy is taken. */
    readonly origin: {
        readonly shrine: number
        readonly breed: string
        readonly breedName: string
        readonly lifespan: number
        readonly base: readonly { readonly id: StatId; readonly value: number }[]
        readonly affinity: readonly { readonly id: StatId; readonly value: number }[]
    }
    /**
     * What the successor is like. Its tastes are left out: nobody knows them
     * until it has eaten.
     */
    readonly temper: readonly TemperView[]
    /** The habits it arrives with on its own, and as an offspring. Strongest first. */
    readonly habits: readonly HeldHabitView[]
    readonly inherited: readonly HeldHabitView[]
    /** What the dead creature would be worth in the gym, if it were seated. */
    readonly asCoach: readonly { readonly id: StatId; readonly value: number }[]
    /** What an offspring would arrive with: its own base plus its share of the surplus. */
    readonly offspring: readonly { readonly id: StatId; readonly value: number }[]
}

/** A per-stat block as a list, so a renderer walks it the way it walks any other. */
function block(stats: Stats): readonly { readonly id: StatId; readonly value: number }[] {
    return STAT_IDS.map((stat) => ({ id: stat, value: stats[stat] }))
}

/**
 * The three futures a succession chooses between, for one keyword.
 *
 * Every number here comes from the sim: `consultShrine` for the successor,
 * `contribution` for the coach, `offspringStats` for the heir. The portal
 * arranges the comparison; it does not compute any side of it, and it does
 * not say which is better.
 */
export function successionView(state: State, content: Content, keyword: string): SuccessionView {
    const successor: Origin = consultShrine(keyword, content)
    const breed = content.breeds.find((candidate) => candidate.id === successor.breed)
    const parent = state.creature.origin
    const own = innateHabits(successor.temper, content)

    return {
        keyword,
        origin: {
            shrine: successor.version,
            breed: successor.breed,
            breedName: breed?.name ?? successor.breed,
            lifespan: successor.lifespanMonths,
            base: block(successor.base),
            affinity: block(successor.affinity),
        },
        temper: TEMPER_IDS.map((axis) => ({
            id: axis,
            value: successor.temper[axis],
            limit: content.tuning.shrine.temper.spread,
        })),
        habits: heldHabitViews(own, content),
        inherited: heldHabitViews(inheritedHabits(state.creature.habits, own, content), content),
        asCoach: block(contribution({ breed: parent.breed, stats: state.creature.stats }, content.tuning)),
        offspring: block(offspringStats(state.creature.stats, parent, successor, content.tuning)),
    }
}

// ---------------------------------------------------------------------------
// The lineage
// ---------------------------------------------------------------------------

/** One creature the farm has buried. */
export interface PastCreatureView {
    readonly generation: number
    readonly keyword: string
    readonly breed: string
    readonly breedName: string
    /** Months it lived on the farm. */
    readonly months: number
    /** The rank it died at, which is the highest it held. */
    readonly rank: RankId
    /** What became of it. */
    readonly legacy: Legacy
    /** Its strongest habit at the end, or `null` when it had none. */
    readonly habit: HeldHabitView | null
}

export interface LineageView {
    readonly past: readonly PastCreatureView[]
}

/**
 * The farm's past creatures, oldest first.
 *
 * The one view that takes a session. A succession replaces a creature and
 * keeps nothing of its life, so the log is the only place that life still is
 * (ADR 0008). The sim folds the log and this arranges the result. The legacies
 * are the log's own `succeed` actions: `dispatch` keeps only what applied, so
 * there is exactly one for every creature that has ended.
 */
export function lineageView(session: Session): LineageView {
    const { content } = session
    const start = initialState(session.seed, session.keyword, content)
    const legacies = session.actions.flatMap((action) => (action.type === 'succeed' ? [action.legacy] : []))

    return {
        past: generations(start, session.actions, content).flatMap((ended, index) => {
            const legacy = legacies[index]
            // The last entry is the creature the farm has now, and nothing took it.
            if (legacy === undefined) {
                return []
            }
            const { origin, habits, rank } = ended.creature
            const breed = content.breeds.find((candidate) => candidate.id === origin.breed)
            return [
                {
                    generation: ended.generation,
                    keyword: origin.keyword,
                    breed: origin.breed,
                    breedName: breed?.name ?? origin.breed,
                    months: creatureAge(ended),
                    rank,
                    legacy,
                    habit: heldHabitViews(habits, content)[0] ?? null,
                },
            ]
        }),
    }
}
