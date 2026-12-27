/**
 * Public surface of the sim core. This is the only module in src/sim that
 * src/web is permitted to import (see .dependency-cruiser.cjs,
 * rule `web-no-sim-internals`). Re-export deliberately; keep it small.
 */
export { reduce } from './reduce.ts'
export { generations, replay, replayFrom } from './replay.ts'
// Applicability, explained. `isApplicable` is `applicability(...).ok`; the
// reason beside it is what lets a client say why a move is refused without
// restating a rule the reducer already owns (ADR 0014).
export { applicability, isApplicable } from './actions.ts'
export {
    ANSWERS,
    EMPTY_LEDGER,
    STATE_VERSION,
    creatureAge,
    initialState,
    isAlive,
    newborn,
    startingRank,
    statTotal,
} from './state.ts'
// The shrine. The frozen digest and the content-driven reading are both here
// so the harness, the CLI, and the tests read the same function the reducer
// does rather than reimplementing it.
export { LANE_MAX, SHRINE_VERSION, keywordDigest } from './hash.ts'
export { consultShrine, laneCount, lanes, readOrigin } from './systems/shrine.ts'
// The ratchet's derived numbers. Exported so a disposition policy and the CLI
// read the same coach bonus the trainer does, rather than reimplementing it.
export { coachBonus, contribution, contributionTotal } from './systems/coaching.ts'
export { offspringStats } from './systems/combine.ts'
export { narrateBattle, resolveBattle } from './systems/battle.ts'
export { edgeOf, heedChance } from './systems/corner.ts'
export { calendar, narrateTournament, runTournament } from './systems/tournament.ts'
// Character. What a creature is like, what it does of its own accord, and what
// an answer is worth, read from the functions the reducer reads.
export { effectAt, habitBonus, heldHabits, inheritedHabits, innateHabits, ringStats } from './systems/habits.ts'
export { momentWeights, praiseWorth, scoldingCost } from './systems/moments.ts'
export { isOpen as isPastimeOpen, openPastimes } from './systems/pastimes.ts'
export { knownTastes, restingSpirits, spiritsBonus } from './systems/temper.ts'
// Techniques: what a creature knows, what training taught it, and what comes
// out in the ring. Exported so the harness, the CLI, and the tests read the
// same three rules the reducer and the resolver do.
export { innateTechniques, learnTechniques, selectTechnique, techniqueProspects } from './systems/techniques.ts'

// The ladder and the technique classes are content, re-exported here so a
// caller that already has the sim does not need a second import to order two
// ranks or to name a stance.
export { RANK_IDS, TECHNIQUE_CLASSES, TEMPER_IDS, nextRank, rankIndex } from '@content/schema/index.ts'
export type { RankId, Technique, TechniqueClass } from '@content/schema/index.ts'

export type {
    Action,
    AdvanceMonthAction,
    Applicability,
    InapplicableReason,
    EnterTournamentAction,
    FeedAction,
    Legacy,
    PlayAction,
    RespondAction,
    RestAction,
    SucceedAction,
    TrainAction,
} from './actions.ts'
export type {
    Answer,
    Coach,
    Creature,
    Ledger,
    Moment,
    Origin,
    Regimen,
    State,
    Stats,
    TournamentResult,
} from './state.ts'
export type { HeldHabit, Habits } from './systems/habits.ts'
export type { Occasion } from './systems/moments.ts'
export type { Tastes } from './systems/temper.ts'
export type { Digest } from './hash.ts'
export type { RngState } from './rng.ts'
export type { BattleNarration, BattleOutcome, BattleWinner, Combatant } from './systems/battle.ts'
// The three derived values a screen needs and nothing else had a name for.
// Each is a pure function of (state, content) and none of them is a field
// (ADR 0011, ADR 0014).
export type { Learner, Prospect } from './systems/techniques.ts'
export type { CalendarEntry } from './systems/tournament.ts'
export type { Tournament, Drill, Food, Intensity, StatId, TemperId, Habit, Pastime } from '@content/schema/index.ts'
export { INTENSITIES, STAT_IDS } from '@content/schema/index.ts'

// The log. `narrateBattle` and `narrateTournament` above are its only
// producers; no field of `State` holds one (ADR 0011).
export type { Edge } from './systems/corner.ts'
export type {
    AnswerEvent,
    BattleEvent,
    BattleLog,
    BattleSide,
    BattleSink,
    CornerEvent,
    FatigueEvent,
    ImpactEvent,
    ImpactOutcome,
    ReactionEvent,
    ReactionOutcome,
    WindUpEvent,
} from './systems/battle.ts'
