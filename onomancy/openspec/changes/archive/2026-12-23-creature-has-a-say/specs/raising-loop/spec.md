## MODIFIED Requirements

### Requirement: Six actions
The `Action` union SHALL be exactly: `train(drill, intensity)`, `rest`,
`play(pastime)`, `respond(answer)`, `feed(food)`, `enter_tournament(tournament, stance)`,
`succeed(legacy, keyword, replace?)`, `advance_month`. `drill`, `pastime`,
`food`, and `tournament` are content ids; `answer` is `praise` or `scold`; `keyword` is any string, read by the shrine;
`intensity` is one of the keys of `tuning.intensity`; `stance` is one of the
technique classes `strike`, `feint`, `ward`; `legacy` is one of `coach`,
`offspring`, `none`; `replace` is an optional roster index.

#### Scenario: Action set is closed
- **WHEN** a value whose `type` is not one of the eight is passed to `reduce`
- **THEN** the type checker rejects it (exhaustive switch)

#### Scenario: Stance set is closed
- **WHEN** an `enter_tournament` whose `stance` is not one of the three classes is passed to `reduce`
- **THEN** the type checker rejects it

### Requirement: Training raises stats
`train(drill, intensity)` SHALL, for each stat, add
`floor((N + floor(N / scale) × B[stat]) / scale^4)` where
`N = drill.gains[stat] × intensity.gain × creature.origin.affinity[stat] × penalty × jitter`,
`penalty` is `fatigue.trainingPenaltyMultiplier` when `fatigue ≥
fatigue.trainingPenaltyThreshold` and `scale` otherwise, `jitter` is one
seeded uniform integer draw in `[scale − training.jitter, scale + training.jitter]`
made once per `train` action (not per stat), and `B[stat]` is the farm's
coach bonus per the generational-ratchet spec (0 with an empty roster, in
which case the coached numerator is `N` exactly). Call that numerator `C[stat]`.
The gain SHALL be `floor((C + floor(C / scale) × M[stat]) / scale^4)`, where
`M[stat]` is the spirits term plus the creature's `training` habit effects on
that stat, and never below `−scale`. With neutral spirits and no habit it is 0. The affinity is the
creature's own, from its origin, not its breed's. It SHALL then add
`floor(drill.fatigue × intensity.fatigue / scale)` to fatigue and
`floor(drill.stress × intensity.stress / scale)` to stress, each multiplied by
its habit effects, subtract the intensity's `spirits` from spirits, set `regimen` to
`train`, advance the RNG state, and then append to `creature.techniques`
every technique the drill teaches whose thresholds the post-gain stats meet,
per the techniques spec. All results are clamped to `[0, cap]` for their
respective caps.

#### Scenario: Gain lands on the primary stat
- **WHEN** a fresh creature trains a drill at `normal` intensity
- **THEN** every stat with a non-zero drill gain increases, no other stat changes, fatigue and stress increase by the drill costs scaled by the intensity, and `regimen` is `train`

#### Scenario: Stat cap holds
- **WHEN** a stat is within one gain of `stats.cap` and the creature trains, with or without coaches
- **THEN** the stat equals `stats.cap` after the action

#### Scenario: Fatigue penalty
- **WHEN** two creatures are identical except one has `fatigue ≥ fatigue.trainingPenaltyThreshold`, and both train the same drill with the same RNG state
- **THEN** the fatigued creature gains no more on any stat than the fresh one

#### Scenario: Affinity is the creature's own
- **WHEN** two creatures of the same breed differ only in `origin.affinity` on the drilled stat and both train the same drill from the same RNG state
- **THEN** the one with the higher affinity gains at least as much on that stat, and their gains equal the formula evaluated on each creature's own affinity

#### Scenario: Zero bands reproduce the breed formula
- **WHEN** every `shrine.*.spread` is 0 and a creature with no coaches, neutral spirits, and no habit trains
- **THEN** every stat gain equals the pre-shrine formula evaluated on `breed.affinity[stat]`, bit for bit

#### Scenario: Training consumes exactly one RNG draw
- **WHEN** a `train` action is reduced, whether or not it teaches a technique
- **THEN** training itself draws once, for jitter, and the action advances the RNG state by exactly three draws, because its moment draws twice; `rest` and `play` advance it by two; `feed`, `respond`, `succeed`, and `advance_month` do not advance it; `enter_tournament` advances it by two more than the number of battle actions taken, wards included, per the battle-resolution spec

#### Scenario: Coach term is additive on the numerator
- **WHEN** a creature trains with a roster whose bonus on the drilled stat is `B`
- **THEN** at neutral spirits and with no habit the gain equals `floor((N + floor(N / scale) × B) / scale^4)` for the drawn jitter, and the RNG advances by exactly three draws

#### Scenario: Learning follows the gain
- **WHEN** a `train` action's post-gain stats meet a technique's thresholds on its teaching drill for a breed that may learn it
- **THEN** the technique's id is appended to `creature.techniques` in the same action, and every stat, meter, and the RNG state are exactly what they would be had the technique not existed

### Requirement: Rest recovers meters
`rest` SHALL subtract `fatigue.restRecovery` from fatigue and
`stress.restRecovery` from stress, each multiplied by the creature's `rest`
habit effects, clamped at 0, and set `regimen` to
`rest`. It SHALL NOT change stats, fullness, weight, or lifespan.

#### Scenario: Rest lowers fatigue and stress
- **WHEN** a creature with positive fatigue and stress rests
- **THEN** fatigue and stress each decrease by their rest recovery amount or reach 0, and every other field but the ledger and the RNG state is unchanged

### Requirement: Advancing the month applies passive systems in a fixed order
`advance_month` SHALL first lower the habit of an unanswered moment and lower
indulgence. It SHALL then, in this order: (1) subtract `fullness.decayPerMonth`,
multiplied by the creature's `appetite` habit effects, from fullness and `weight.burnPerMonth` from weight, clamped at 0;
(2) subtract `fatigue.passiveRecovery` from fatigue and
`stress.passiveRecovery` from stress, clamped at 0, and move spirits and bond
per the creature-character spec; (3) compute lifespan
decay as `aging.naturalDecayPerMonth` plus each mistreatment term that
applies, then subtract it from lifespan, clamped at 0; (4) increment
`month`; (5) reset `regimen` to `none`, `fed` to false, and `tournament` and `moment` to
`null`. Mistreatment terms, evaluated on the meters after steps 1 and 2:
`mistreatment.fatigue.decay` if `fatigue ≥ mistreatment.fatigue.threshold`;
`mistreatment.stress.decay` if `stress ≥ mistreatment.stress.threshold`;
`mistreatment.fullness.decay` if `fullness < mistreatment.fullness.threshold`.
An idle month (`regimen` still `none`) SHALL apply the same steps with no
extra effect. `rank` SHALL NOT change. `money` SHALL change
only by the creature's `coins` habit effects, and never below 0.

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
