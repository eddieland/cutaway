/**
 * Deterministic battle resolver, and the one place a battle is narrated.
 *
 * Six stats, one job each: `might` deals damage, `guard` subtracts it,
 * `pace` buys actions, `wit` lands them, `poise` dodges them, and `grit` is
 * how much you can take. A technique says what a side does with an action:
 * a strike or a feint is an attack with its own damage, accuracy, tempo cost,
 * and share of a brace it drives through; a ward is a brace that the next
 * landing hit spends, and that may answer.
 *
 * Three rules hold the determinism up. Effective stats, hit points, and every
 * per-technique damage and chance are computed once before the first action,
 * so a battle is a pure function of the two blocks it started from plus the
 * two lists and the two stances. An action is exactly one draw, wards
 * included, so the RNG advances by the action count and by nothing else. And
 * a held ward is the only thing about a side that changes between actions
 * besides its tempo and its hit points.
 *
 * The log below is emitted by this loop rather than re-derived from its
 * outcome, so the two cannot disagree: `resolveBattle` runs the loop with no
 * sink and `narrateBattle` runs it with a collecting one. A log is a sequence
 * of semantic beats in logical order with unitless magnitudes. A renderer
 * decides how long a `wind_up` takes to draw and where the creatures stand;
 * the sim only says that one happened, to whom, and with what. Keep it that
 * way -- the moment a number that answers "how long" or "where" lands in this
 * file, replay stops being renderer-independent (ADR 0001, ADR 0011).
 */
import type { StatId, Technique, TechniqueClass, Tuning } from '@content/schema/index.ts'
import { STAT_IDS } from '@content/schema/index.ts'

import { clamp, idiv } from '../math.ts'
import type { RngState } from '../rng.ts'
import { nextInt } from '../rng.ts'
import type { Stats } from '../state.ts'
import type { Corner, Edge } from './corner.ts'
import { drawLead, edgeOf, edgedDamage } from './corner.ts'
import { selectTechnique } from './techniques.ts'

/**
 * One corner of the ring: a stat block, how tired it arrived, what it knows,
 * and the class it leads with. The challenger's list is its creature's,
 * resolved against content; an opponent's is its own.
 */
export interface Combatant {
    readonly stats: Stats
    readonly fatigue: number
    readonly techniques: readonly Technique[]
    readonly stance: TechniqueClass
    /** Present on a challenger whose player calls. An opponent never has one. */
    readonly corner?: Corner
}

/** Which corner won. Nothing else about the battle is reported. */
export type BattleWinner = 'challenger' | 'opponent'

export interface BattleOutcome {
    readonly winner: BattleWinner
    /** The RNG state after exactly one draw per action taken. */
    readonly rng: RngState
}

/**
 * The stats a side actually fights with: its own, penalised across the board
 * once fatigue reaches the ring's threshold. The gym has its own threshold
 * and its own multiplier; these two tune apart.
 */
export function effectiveStats(side: Combatant, tuning: Tuning): Stats {
    const { fatiguePenalty } = tuning.battle
    if (side.fatigue < fatiguePenalty.threshold) {
        return side.stats
    }

    const worn: Record<StatId, number> = { ...side.stats }
    for (const stat of STAT_IDS) {
        worn[stat] = idiv(side.stats[stat] * fatiguePenalty.multiplier, tuning.scale)
    }
    return worn
}

/** Hit points: a flat base plus grit, weighted. */
export function hitPoints(stats: Stats, tuning: Tuning): number {
    return tuning.battle.hp.base + idiv(stats.grit * tuning.battle.hp.perGrit, tuning.scale)
}

/**
 * The blow before a technique multiplies it: linear in might, reduced by the
 * defender's guard, and 0 rather than negative when the guard swallows it.
 * The floor is applied after the technique, so a guard wall is beaten slowly
 * whatever is swung at it and never not at all.
 */
export function rawDamage(attacker: Stats, defender: Stats, tuning: Tuning): number {
    const { damage } = tuning.battle
    const weighted = attacker.might * damage.mightWeight - defender.guard * damage.guardWeight
    return weighted <= 0 ? 0 : idiv(weighted, tuning.scale)
}

/**
 * Damage one plain hit deals: the `power = scale` case, which is what the
 * innate blow is and what the resolver dealt before techniques existed.
 */
export function damageAgainst(attacker: Stats, defender: Stats, tuning: Tuning): number {
    return Math.max(tuning.battle.damage.min, rawDamage(attacker, defender, tuning))
}

/** What a technique's `power` makes of the raw blow, before the floor. */
export function scaledDamage(raw: number, technique: Technique, tuning: Tuning): number {
    return idiv(raw * technique.power, tuning.scale)
}

/** Damage a technique deals: its scaled blow, floored. */
export function techniqueDamage(attacker: Stats, defender: Stats, technique: Technique, tuning: Tuning): number {
    const scaled = scaledDamage(rawDamage(attacker, defender, tuning), technique, tuning)
    return Math.max(tuning.battle.damage.min, scaled)
}

/** Chance to hit, in scale units: wit over the defender's poise, clamped. */
export function hitChance(attacker: Stats, defender: Stats, tuning: Tuning): number {
    const { hit } = tuning.battle
    const lead = attacker.wit - defender.poise
    return clamp(hit.base + lead * hit.perPointLead, hit.min, hit.max)
}

/** The same, offset by a technique's `accuracy` before the clamp. */
export function techniqueChance(attacker: Stats, defender: Stats, technique: Technique, tuning: Tuning): number {
    const { hit } = tuning.battle
    const lead = attacker.wit - defender.poise
    return clamp(hit.base + lead * hit.perPointLead + technique.accuracy, hit.min, hit.max)
}

/** Tempo one use of a technique spends: the ring's threshold, scaled by it. */
export function tempoCost(technique: Technique, tuning: Tuning): number {
    return idiv(tuning.battle.tempo.threshold * technique.tempo, tuning.scale)
}

/** What one technique is worth to one side against one defender, derived once. */
interface Move {
    /** The scaled blow before the floor. Below `damage.min` is a glancing hit. */
    readonly scaled: number
    readonly damage: number
    readonly chance: number
    readonly cost: number
}

/**
 * A side as the loop sees it: everything derived up front, and the three
 * things that move. `tempo` fills at `pace` per tick; `hp` runs down; `ward`
 * is raised by a ward technique and spent by the next hit that lands.
 */
interface Fighter {
    readonly side: BattleSide
    readonly winner: BattleWinner
    readonly pace: number
    /** The class it leads with. A corner can change it. */
    stance: TechniqueClass
    /** What its lead is worth against the other's. */
    edge: Edge
    readonly known: readonly Technique[]
    readonly moves: ReadonlyMap<string, Move>
    readonly maxHp: number
    hp: number
    tempo: number
    ward: Technique | null
}

function fighterFor(
    side: Combatant,
    own: Stats,
    theirs: Stats,
    place: BattleSide,
    winner: BattleWinner,
    tuning: Tuning,
): Fighter {
    const maxHp = hitPoints(own, tuning)
    const moves = new Map<string, Move>()
    for (const technique of side.techniques) {
        const scaled = scaledDamage(rawDamage(own, theirs, tuning), technique, tuning)
        moves.set(technique.id, {
            scaled,
            damage: Math.max(tuning.battle.damage.min, scaled),
            chance: techniqueChance(own, theirs, technique, tuning),
            cost: tempoCost(technique, tuning),
        })
    }
    return {
        side: place,
        winner,
        pace: own.pace,
        stance: side.stance,
        edge: 'even',
        known: side.techniques,
        moves,
        maxHp,
        hp: maxHp,
        tempo: 0,
        ward: null,
    }
}

/**
 * Ticks until this side is ready to act. Ticks on which nobody acts have no
 * observable effect, so the loop jumps straight to the next one that does.
 * A side with no pace, or one that knows nothing it could use, is never
 * ready; the stall rule covers both.
 */
function ticksUntilReady(fighter: Fighter, threshold: number): number {
    if (fighter.known.length === 0) {
        return Number.POSITIVE_INFINITY
    }
    if (fighter.tempo >= threshold) {
        return 0
    }
    if (fighter.pace <= 0) {
        return Number.POSITIVE_INFINITY
    }
    return idiv(threshold - fighter.tempo + fighter.pace - 1, fighter.pace)
}

function isReady(fighter: Fighter, threshold: number): boolean {
    return fighter.known.length > 0 && fighter.tempo >= threshold
}

/** One action: who moves, who wears it. */
type Exchange = readonly [Fighter, Fighter]

/**
 * Who acts on this tick, in order. Both ready is the interesting case: the
 * faster side moves first, and the challenger takes an exact tie. Each side
 * acts at most once per tick however far past the threshold its tempo ran.
 */
function actionsThisTick(challenger: Fighter, opponent: Fighter, threshold: number): readonly Exchange[] {
    const byChallenger: Exchange = [challenger, opponent]
    const byOpponent: Exchange = [opponent, challenger]
    const challengerReady = isReady(challenger, threshold)
    const opponentReady = isReady(opponent, threshold)

    if (challengerReady && opponentReady) {
        return opponent.pace > challenger.pace ? [byOpponent, byChallenger] : [byChallenger, byOpponent]
    }
    if (challengerReady) {
        return [byChallenger]
    }
    if (opponentReady) {
        return [byOpponent]
    }
    return []
}

/** Whether either side is down to half its hit points: the second corner. */
function isHalfway(challenger: Fighter, opponent: Fighter): boolean {
    return challenger.hp * 2 <= challenger.maxHp || opponent.hp * 2 <= opponent.maxHp
}

/** Cross-multiplied hit-point fractions. An exact tie goes to the house. */
function winnerOnPoints(challenger: Fighter, opponent: Fighter): BattleWinner {
    return challenger.hp * opponent.maxHp > opponent.hp * challenger.maxHp ? 'challenger' : 'opponent'
}

/**
 * A magnitude: hit points as a share of a maximum, in scale units, truncated
 * and clamped. One meaning across every beat, so a renderer can scale a shake
 * off the number without knowing what a hit point is.
 */
function share(lost: number, maxHp: number, tuning: Tuning): number {
    if (maxHp <= 0) {
        return 0
    }
    return clamp(idiv(Math.max(0, lost) * tuning.scale, maxHp), 0, tuning.scale)
}

/**
 * The battle, once, with an optional sink. `resolveBattle` and
 * `narrateBattle` are this function with and without one; there is no second
 * walk that could drift from the first.
 *
 * The sink is called through `?.`, so with no sink no event object is ever
 * built: the harness's tens of millions of hit rolls allocate nothing for a
 * log nobody reads.
 */
function fight(
    challenger: Combatant,
    opponent: Combatant,
    tuning: Tuning,
    rng: RngState,
    sink?: BattleSink,
): BattleOutcome {
    const { battle } = tuning
    const threshold = battle.tempo.threshold
    const ours = effectiveStats(challenger, tuning)
    const theirs = effectiveStats(opponent, tuning)

    const mine = fighterFor(challenger, ours, theirs, 'self', 'challenger', tuning)
    const yours = fighterFor(opponent, theirs, ours, 'opponent', 'opponent', tuning)

    // "Arrived tired": the one thing about a side's condition a renderer should
    // know before the first swing. Self first, then the opponent.
    const worn = tuning.scale - battle.fatiguePenalty.multiplier
    if (challenger.fatigue >= battle.fatiguePenalty.threshold) {
        sink?.({ beat: 'fatigue', side: 'self', magnitude: clamp(worn, 0, tuning.scale) })
    }
    if (opponent.fatigue >= battle.fatiguePenalty.threshold) {
        sink?.({ beat: 'fatigue', side: 'opponent', magnitude: clamp(worn, 0, tuning.scale) })
    }

    let winner: BattleWinner | null = null
    let actions = 0
    let state = rng

    let corners = 0

    while (winner === null && actions < battle.maxActions) {
        const { corner } = challenger
        if (corner !== undefined && (corners === 0 || (corners === 1 && isHalfway(mine, yours)))) {
            const [lead, drawn] = drawLead(opponent.stance, tuning, state)
            state = drawn
            yours.stance = lead
            mine.stance = challenger.stance
            mine.edge = 'even'
            yours.edge = 'even'
            sink?.({ beat: 'corner', side: 'opponent', lead })
            const call = corner.calls[corners]
            if (call !== undefined) {
                const [roll, next] = nextInt(state, 0, tuning.scale - 1)
                state = next
                const heeded = roll < corner.heed
                mine.stance = heeded ? call : challenger.stance
                mine.edge = edgeOf(mine.stance, lead)
                yours.edge = edgeOf(lead, mine.stance)
                sink?.({ beat: 'answer', side: 'self', lead: mine.stance, heeded, edge: mine.edge })
            }
            corners += 1
        }

        const skip = Math.min(ticksUntilReady(mine, threshold), ticksUntilReady(yours, threshold))
        if (!Number.isFinite(skip)) {
            break
        }
        mine.tempo += skip * mine.pace
        yours.tempo += skip * yours.pace

        const exchanges = actionsThisTick(mine, yours, threshold)
        if (exchanges.length === 0) {
            break
        }

        // A side that is ready but has nothing it could use -- warded with only
        // wards to its name -- takes no action. If neither side manages one, the
        // battle has stalled and the hit-point fractions decide it, exactly as a
        // ring of statues does.
        let acted = false

        for (const [attacker, defender] of exchanges) {
            if (winner !== null || actions >= battle.maxActions) {
                break
            }

            const technique = selectTechnique(attacker.known, attacker.stance, attacker.ward !== null)
            const move = technique === undefined ? undefined : attacker.moves.get(technique.id)
            if (technique === undefined || move === undefined) {
                continue
            }

            acted = true
            attacker.tempo -= move.cost
            sink?.({ beat: 'wind_up', side: attacker.side, technique: technique.id })

            // Every action is one draw, a ward's included, so the draw count still
            // equals the action count and no property test needs a carve-out.
            const [draw, next] = nextInt(state, 0, tuning.scale - 1)
            state = next
            actions += 1

            if (technique.class === 'ward') {
                attacker.ward = technique
                continue
            }

            if (draw >= move.chance) {
                sink?.({
                    beat: 'impact',
                    side: attacker.side,
                    technique: technique.id,
                    outcome: 'evaded',
                    magnitude: 0,
                })
                continue
            }

            const damage = edgedDamage(move.damage, attacker.edge, tuning)
            const carried = share(damage, defender.maxHp, tuning)
            const ward = defender.ward

            if (ward === null) {
                defender.hp -= damage
                sink?.({
                    beat: 'impact',
                    side: attacker.side,
                    technique: technique.id,
                    outcome: move.scaled < battle.damage.min ? 'glancing' : 'clean',
                    magnitude: carried,
                })
                sink?.({ beat: 'reaction', side: defender.side, outcome: 'staggered', magnitude: carried })
                if (defender.hp <= 0) {
                    winner = attacker.winner
                }
                continue
            }

            // What the brace stops, less what the blow drives through it. A `bypass`
            // of 0 is the plain case and leaves `prevented` exactly `power`'s share,
            // so a content file with no bypass in it resolves as it always did.
            const stopped = idiv(damage * ward.power, tuning.scale)
            const prevented = stopped - idiv(stopped * technique.bypass, tuning.scale)
            const through = damage - prevented
            defender.hp -= through
            defender.ward = null
            sink?.({
                beat: 'impact',
                side: attacker.side,
                technique: technique.id,
                outcome: 'blocked',
                magnitude: carried,
            })
            sink?.({
                beat: 'reaction',
                side: defender.side,
                outcome: 'held',
                magnitude: share(through, defender.maxHp, tuning),
            })

            // A knockout resolves before the counter: a hit that finishes the
            // holder is never answered.
            if (defender.hp <= 0) {
                winner = attacker.winner
                continue
            }
            if (ward.counter <= 0) {
                continue
            }

            const answered = idiv(prevented * ward.counter, tuning.scale)
            attacker.hp -= answered
            sink?.({
                beat: 'reaction',
                side: defender.side,
                outcome: 'countered',
                magnitude: share(answered, attacker.maxHp, tuning),
            })
            if (attacker.hp <= 0) {
                winner = defender.winner
            }
        }

        if (!acted) {
            break
        }
    }

    return { winner: winner ?? winnerOnPoints(mine, yours), rng: state }
}

/**
 * One battle, start to finish. Pure in its four arguments: two combatants,
 * the tuning, and the RNG state. Reads nothing else and writes nothing.
 */
export function resolveBattle(
    challenger: Combatant,
    opponent: Combatant,
    tuning: Tuning,
    rng: RngState,
): BattleOutcome {
    return fight(challenger, opponent, tuning, rng)
}

/**
 * The same battle, told. Same winner, same RNG state, plus the beats -- one
 * loop produced all three, so a property test that compares them is checking
 * arithmetic and not two implementations.
 */
export function narrateBattle(
    challenger: Combatant,
    opponent: Combatant,
    tuning: Tuning,
    rng: RngState,
): BattleNarration {
    const events: BattleEvent[] = []
    const outcome = fight(challenger, opponent, tuning, rng, (event) => {
        events.push(event)
    })
    return {
        winner: outcome.winner,
        rng: outcome.rng,
        log: { version: LOG_VERSION, winner: sideOf(outcome.winner), events },
    }
}

/** Whose action a beat describes. Battles in this game are always two-sided. */
export type BattleSide = 'self' | 'opponent'

/** How an attempted technique landed. */
export type ImpactOutcome = 'clean' | 'glancing' | 'blocked' | 'evaded'

/** How the receiving side answered it. */
export type ReactionOutcome = 'staggered' | 'held' | 'countered'

export interface WindUpEvent {
    readonly beat: 'wind_up'
    readonly side: BattleSide
    readonly technique: string
}

export interface ImpactEvent {
    readonly beat: 'impact'
    readonly side: BattleSide
    readonly technique: string
    readonly outcome: ImpactOutcome
    /** Unitless severity in tuning scale units. Not pixels, not seconds. */
    readonly magnitude: number
}

export interface ReactionEvent {
    readonly beat: 'reaction'
    readonly side: BattleSide
    readonly outcome: ReactionOutcome
    readonly magnitude: number
}

export interface FatigueEvent {
    readonly beat: 'fatigue'
    readonly side: BattleSide
    readonly magnitude: number
}

/** A corner of a called bout: the opponent settles on what it will lead with. */
export interface CornerEvent {
    readonly beat: 'corner'
    readonly side: BattleSide
    readonly lead: TechniqueClass
}

/** What the creature made of the call: whether it listened, what it leads with, and how that compares. */
export interface AnswerEvent {
    readonly beat: 'answer'
    readonly side: BattleSide
    readonly lead: TechniqueClass
    readonly heeded: boolean
    readonly edge: Edge
}

export type BattleEvent = WindUpEvent | ImpactEvent | ReactionEvent | FatigueEvent | CornerEvent | AnswerEvent

export interface BattleLog {
    readonly version: number
    /** Which corner won. The events say so only by arithmetic; this says it. */
    readonly winner: BattleSide
    readonly events: readonly BattleEvent[]
}

/** What `narrateBattle` returns: the outcome, and the same battle told. */
export interface BattleNarration {
    readonly winner: BattleWinner
    readonly rng: RngState
    readonly log: BattleLog
}

/** Where the beats go. A function argument, so the sim stays pure. */
export type BattleSink = (event: BattleEvent) => void

/**
 * The log shape's version. Stays 1: no version-1 log was ever emitted, so
 * this is the first one (design D11).
 */
const LOG_VERSION = 1

/** The corner a winner stands in, in the log's vocabulary. */
function sideOf(winner: BattleWinner): BattleSide {
    return winner === 'challenger' ? 'self' : 'opponent'
}
