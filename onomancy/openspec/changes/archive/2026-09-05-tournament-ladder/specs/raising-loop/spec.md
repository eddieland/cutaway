## RENAMED Requirements

- FROM: `### Requirement: Four actions`
- TO: `### Requirement: Five actions`

## MODIFIED Requirements

### Requirement: Single-creature state
`State` SHALL be plain, serializable data containing: `version`, `seed`,
the RNG state, `month` (months elapsed), `money`, a `creature` slice (breed
id, six stats, `fatigue`, `stress`, `fullness`, `weight`, `lifespan` in
remaining months, `rank`), and a per-month ledger (`regimen`: `none`,
`train`, `rest`, or `compete`; `fed`: boolean; `tournament`: `null` or
`{ id, roundsWon, won }`). Aliveness is derived: alive iff `lifespan > 0`.

#### Scenario: Initial state from a breed
- **WHEN** `initialState(seed, breedId, content)` is called
- **THEN** stats equal the breed's `baseStats`, `lifespan` equals the breed's `lifespanMonths`, `fatigue` and `stress` are 0, `fullness` equals `fullness.initial`, `weight` equals the breed's `baseWeight`, `rank` is `E`, `money` equals `money.initial`, `month` is 0, `regimen` is `none`, `fed` is false, `tournament` is `null`, and the RNG state is derived from `seed` alone

#### Scenario: State round-trips through JSON
- **WHEN** any reachable state is serialized with `JSON.stringify` and parsed back
- **THEN** the result is deeply equal to the original and `reduce` on it yields identical results

### Requirement: Five actions
The `Action` union SHALL be exactly: `train(drill, intensity)`, `rest`,
`feed(food)`, `enter_tournament(tournament)`, `advance_month`. `drill`,
`food`, and `tournament` are content ids; `intensity` is one of the keys of
`tuning.intensity`.

#### Scenario: Action set is closed
- **WHEN** a value whose `type` is not one of the five is passed to `reduce`
- **THEN** the type checker rejects it (exhaustive switch)

### Requirement: The reducer is total and invalid actions are the identity
`reduce(state, action, content)` SHALL never throw. An action that is not
applicable in the current state SHALL return the same state (reference
equal). Not applicable means: any action while dead; `train`, `rest`, or
`enter_tournament` when `regimen` is not `none`; `feed` when `fed` is true;
`train`, `feed`, or `enter_tournament` with an id not in content;
`enter_tournament` outside the tournament's month, below its rank, or
without the entry fee.

#### Scenario: Second regimen action in one month
- **WHEN** `regimen` is `train` and a `rest`, `train`, or `enter_tournament` action is reduced
- **THEN** the returned state is the input state

#### Scenario: Second feed in one month
- **WHEN** `fed` is true and a `feed` action is reduced
- **THEN** the returned state is the input state

#### Scenario: Unknown content id
- **WHEN** `train` names a drill id absent from content, or `enter_tournament` names an unknown tournament
- **THEN** the returned state is the input state

### Requirement: Training raises stats
`train(drill, intensity)` SHALL, for each stat, add
`floor(drill.gains[stat] × intensity.gain × breed.affinity[stat] × penalty × jitter / scale^4)`
where `penalty` is `fatigue.trainingPenaltyMultiplier` when `fatigue ≥
fatigue.trainingPenaltyThreshold` and `scale` otherwise, and `jitter` is one
seeded uniform integer draw in `[scale − training.jitter, scale + training.jitter]`
made once per `train` action (not per stat). It SHALL then add
`floor(drill.fatigue × intensity.fatigue / scale)` to fatigue and
`floor(drill.stress × intensity.stress / scale)` to stress, set `regimen` to
`train`, and advance the RNG state. All results are clamped to
`[0, cap]` for their respective caps.

#### Scenario: Gain lands on the primary stat
- **WHEN** a fresh creature trains a drill at `normal` intensity
- **THEN** every stat with a non-zero drill gain increases, no other stat changes, fatigue and stress increase by the drill costs scaled by the intensity, and `regimen` is `train`

#### Scenario: Stat cap holds
- **WHEN** a stat is within one gain of `stats.cap` and the creature trains
- **THEN** the stat equals `stats.cap` after the action

#### Scenario: Fatigue penalty
- **WHEN** two creatures are identical except one has `fatigue ≥ fatigue.trainingPenaltyThreshold`, and both train the same drill with the same RNG state
- **THEN** the fatigued creature gains no more on any stat than the fresh one

#### Scenario: Training consumes exactly one RNG draw
- **WHEN** a `train` action is reduced
- **THEN** the RNG state advances by exactly one draw; `rest`, `feed`, and `advance_month` do not advance it; `enter_tournament` advances it by the number of battle actions taken, per the battle-resolution spec

### Requirement: Advancing the month applies passive systems in a fixed order
`advance_month` SHALL, in this order: (1) subtract `fullness.decayPerMonth`
from fullness and `weight.burnPerMonth` from weight, clamped at 0;
(2) subtract `fatigue.passiveRecovery` from fatigue and
`stress.passiveRecovery` from stress, clamped at 0; (3) compute lifespan
decay as `aging.naturalDecayPerMonth` plus each mistreatment term that
applies, then subtract it from lifespan, clamped at 0; (4) increment
`month`; (5) reset `regimen` to `none`, `fed` to false, and `tournament` to
`null`. Mistreatment terms, evaluated on the meters after steps 1 and 2:
`mistreatment.fatigue.decay` if `fatigue ≥ mistreatment.fatigue.threshold`;
`mistreatment.stress.decay` if `stress ≥ mistreatment.stress.threshold`;
`mistreatment.fullness.decay` if `fullness < mistreatment.fullness.threshold`.
An idle month (`regimen` still `none`) SHALL apply the same steps with no
extra effect. `money` and `rank` SHALL NOT change.

#### Scenario: Well-kept creature ages naturally
- **WHEN** every meter is inside its comfortable band and the month advances
- **THEN** lifespan decreases by exactly `aging.naturalDecayPerMonth` and `month` increases by 1

#### Scenario: Mistreatment stacks
- **WHEN** fatigue, stress, and fullness are all past their mistreatment thresholds and the month advances
- **THEN** lifespan decreases by the natural decay plus all three mistreatment decays

#### Scenario: Ledger resets
- **WHEN** the month advances with `regimen` set, `fed` true, and a tournament result recorded
- **THEN** `regimen` is `none`, `fed` is false, and `tournament` is `null` in the new state

#### Scenario: Lifespan clamps at zero
- **WHEN** the total decay this month exceeds remaining lifespan
- **THEN** lifespan is 0, not negative, and the creature is dead

### Requirement: Content shape
Content SHALL be JSON under `src/content/data` validated by zod:
`breeds.json` (3 breeds: `id`, `name`, `baseStats` for six stats,
`affinity` per stat in scale units, `lifespanMonths`, `baseWeight`),
`training.json` (4 drills: `id`, `name`, `gains` per stat, `fatigue`,
`stress`), `foods.json` (3 foods: `id`, `name`, `fullness`, `weight`,
`stress`), `tournaments.json` (per the tournament-ladder spec), and
`tuning.json` (every constant named in any spec, including the `battle`,
`money`, and `calendar` blocks). All names are original. Validation SHALL
fail on an unknown key, a missing stat, or an unrecognized id.

#### Scenario: Shipped content validates
- **WHEN** `loadContent()` is called on the committed data
- **THEN** it returns typed content with 3 breeds, 4 drills, 3 foods, at least one tournament per rank, and every tuning key the sim reads

#### Scenario: Bad content is rejected
- **WHEN** a breed omits one of the six stats, or tuning has an extra key, or an opponent omits a stat
- **THEN** `loadContent()` throws
