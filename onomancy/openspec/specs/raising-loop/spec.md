# raising-loop Specification

## Purpose
The core monthly loop for a single creature: train, rest, feed, advance the
month. Owns the state shape, the four actions, and the systems that move
stats, meters, and lifespan. Every requirement here is a deterministic test
over `reduce(state, action)` with content and tuning as inputs.

Every number named below is a `tuning.json` key or a content field. The
shipped values are starting guesses to be tuned against the harness, not
designed values.

## Requirements

### Requirement: Single-creature state
`State` SHALL be plain, serializable data containing: `version`, `seed`,
the RNG state, `month` (months elapsed on the farm, never reset), `arrival`
(the farm month the current creature arrived in, 0 for the first), `money`,
`generation`, a `creature` slice (an `origin` holding the shrine version, the
keyword, the breed id, six base stats, six affinities, and the starting
lifespan; six stats; `fatigue`, `stress`, `fullness`, `weight`, `lifespan` in
remaining months, `rank`; and `techniques`, the ordered list of technique
ids it knows), a `coaches` roster (each entry a breed id and six stats), and
a per-month ledger (`regimen`: `none`, `train`, `rest`, or `compete`; `fed`:
boolean; `tournament`: `null` or `{ id, stance, roundsWon, won }`). There is
always exactly one creature. Aliveness is derived: alive iff `lifespan > 0`.
The creature has no `breed` field of its own; its breed is `origin.breed`.
No field of `State` holds a battle log or a battle event.

#### Scenario: Initial state from a keyword
- **WHEN** `initialState(seed, keyword, content)` is called
- **THEN** `creature.origin` equals `consultShrine(keyword, content)`, stats equal `origin.base`, `lifespan` equals `origin.lifespanMonths`, `fatigue` and `stress` are 0, `fullness` equals `fullness.initial`, `weight` equals the origin's breed's `baseWeight`, `rank` is `E`, `techniques` are the innate techniques for `origin.breed` in content order, `money` equals `money.initial`, `month` is 0, `arrival` is 0, `generation` is 0, `coaches` is empty, `regimen` is `none`, `fed` is false, `tournament` is `null`, and the RNG state is derived from `seed` alone

#### Scenario: Initial state from a breed
- **WHEN** every `shrine.*.spread` is 0 and `initialState(seed, keyword, content)` is called for a keyword that reads to breed `b`
- **THEN** stats equal `b.baseStats`, `origin.affinity` equals `b.affinity`, `lifespan` equals `b.lifespanMonths`, and `weight` equals `b.baseWeight`: the shrine at zero bands is the breed, exactly as before it existed

#### Scenario: A creature's age is its own
- **WHEN** a creature arrives at farm month `m0` and `k` months pass
- **THEN** `arrival` is `m0`, `month` is `m0 + k`, and `creatureAge(state)` is `k`, whatever the generation

#### Scenario: State round-trips through JSON
- **WHEN** any reachable state, including one produced by `succeed`, one whose keyword contains non-ASCII code points, and one whose creature has learned techniques, is serialized with `JSON.stringify` and parsed back
- **THEN** the result is deeply equal to the original and `reduce` on it yields identical results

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

### Requirement: The reducer is total and invalid actions are the identity
`reduce(state, action, content)` SHALL never throw. An action that is not
applicable in the current state SHALL return the same state (reference
equal). Not applicable means: any action other than `succeed` while dead;
`succeed` while alive; `train`, `rest`, or `enter_tournament` when
`regimen` is not `none`; `feed` when `fed` is true; `train`, `feed`, or
`enter_tournament` with an id not in content; `enter_tournament` outside the
tournament's month, below its rank, or without the entry fee; `succeed` with
a `replace` index that names no roster entry, with legacy `coach` and a full
roster and no `replace`, or with `replace` given alongside legacy
`offspring` or `none`. Every string is a valid keyword, so `succeed` is
never the identity on account of its keyword.

#### Scenario: Second regimen action in one month
- **WHEN** `regimen` is `train` and a `rest`, `train`, or `enter_tournament` action is reduced
- **THEN** the returned state is the input state

#### Scenario: Second feed in one month
- **WHEN** `fed` is true and a `feed` action is reduced
- **THEN** the returned state is the input state

#### Scenario: Unknown content id
- **WHEN** `train` names a drill id absent from content, or `enter_tournament` names an unknown tournament
- **THEN** the returned state is the input state

#### Scenario: Any keyword is admissible
- **WHEN** an otherwise applicable `succeed` names the empty string, a keyword of a thousand code points, or a keyword of only whitespace
- **THEN** the returned state is a new state whose creature is the shrine's reading of that keyword

#### Scenario: Succession while alive
- **WHEN** `succeed` is reduced against a creature whose lifespan is above 0
- **THEN** the returned state is the input state

### Requirement: Death is absorbing
Once `lifespan` is 0, every action other than `succeed` SHALL be the
identity, `advance_month` included. `succeed` SHALL replace the dead
creature with a new one and SHALL NOT revive it: no reachable state holds
a creature whose lifespan rose from 0, and the dead creature persists only
as an immutable coach entry or as the surplus its offspring inherited.

#### Scenario: Actions after death
- **WHEN** `lifespan` is 0 and any action other than `succeed` is reduced
- **THEN** the returned state is the input state and `month` does not advance

#### Scenario: Succession does not revive
- **WHEN** `lifespan` is 0 and an applicable `succeed` is reduced
- **THEN** `generation` has increased by 1, the new creature's lifespan equals its own origin's `lifespanMonths`, and no field of the dead creature is reachable except through `coaches` or the successor's inherited stats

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

### Requirement: Feeding raises fullness and weight
`feed(food)` SHALL add `food.fullness` to fullness and `food.weight` to
weight, add `food.stress` (which may be negative) to stress, clamp each to
`[0, cap]`, and set `fed` to true. It SHALL NOT change stats, fatigue, or
lifespan.

#### Scenario: Feed once per month
- **WHEN** a creature is fed a food
- **THEN** fullness and weight rise by the food's values (clamped), stress moves by the food's stress delta (clamped), and `fed` is true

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

### Requirement: Lifespan never increases
Within a generation, no action SHALL produce a state whose `lifespan`
exceeds the input state's `lifespan`. Across a succession the successor's
lifespan is its own origin's `lifespanMonths` (its breed's plus the shrine's
offset), and the dead creature's lifespan is never observed again.

#### Scenario: Monotone over random action sequences
- **WHEN** an arbitrary action sequence is folded through `reduce` from any seed and keyword, including sequences that cross a succession
- **THEN** `lifespan` is non-increasing across every consecutive pair of states whose `generation` is equal (fast-check property)

#### Scenario: Successor starts at its origin's lifespan
- **WHEN** a succession occurs
- **THEN** the successor's lifespan equals its `origin.lifespanMonths` and every later month within that generation only lowers it

#### Scenario: Successor starts at its breed's lifespan
- **WHEN** every `shrine.*.spread` is 0 and a succession occurs
- **THEN** the successor's lifespan equals its breed's `lifespanMonths`, which is what `origin.lifespanMonths` reduces to at zero bands

### Requirement: Stats and meters stay within bounds
After any action, every stat SHALL be in `[0, stats.cap]`, and fatigue,
stress, fullness, and weight SHALL each be in `[0, <meter>.cap]`.

#### Scenario: Bounded over random action sequences
- **WHEN** an arbitrary action sequence is folded through `reduce` from any seed
- **THEN** every state satisfies the bounds (fast-check property)

### Requirement: Replay is bit-identical
`replay(seed, keyword, actions, content)` SHALL fold `reduce` from
`initialState(seed, keyword, content)` and produce a state whose JSON
serialization is byte-identical across runs.

#### Scenario: Determinism over 1000 random sequences
- **WHEN** `replay` is run twice on the same seed, the same randomly generated keyword, and the same randomly generated action sequence, for 1000 generated sequences
- **THEN** `JSON.stringify` of the two results are equal strings

### Requirement: Content shape
Content SHALL be JSON under `src/content/data` validated by zod:
`breeds.json` (3 breeds: `id`, `name`, `baseStats` for six stats,
`affinity` per stat in scale units, `lifespanMonths`, `baseWeight`),
`training.json` (4 drills: `id`, `name`, `gains` per stat, `fatigue`,
`stress`), `foods.json` (3 foods: `id`, `name`, `fullness`, `weight`,
`stress`), `tournaments.json` (per the tournament-ladder spec, opponents
carrying `techniques` and `stance`), `techniques.json` (per the techniques
spec), and `tuning.json` (every constant named in any spec, including the
`battle`, `money`, `calendar`, `coach`, `combine`, and `shrine` blocks). All
names are original. Validation SHALL fail on an unknown key, a missing stat,
an unrecognized id, `combine.inheritance >= scale`, `coach.totalCap > scale`,
`coach.perStatCap > coach.totalCap`, `coach.slots < 1`, a `shrine` band
that could read a base stat below 0 or above `stats.cap`, an affinity below
1, or a lifespan below 1 for any breed (per the shrine spec), or any
technique or opponent rule of the techniques spec.

#### Scenario: Shipped content validates
- **WHEN** `loadContent()` is called on the committed data
- **THEN** it returns typed content with 3 breeds, 4 drills, 3 foods, at least one tournament per rank, at least one technique per class, a `coach` block, a `combine` block, a `shrine` block, and every tuning key the sim reads

#### Scenario: Bad content is rejected
- **WHEN** a breed omits one of the six stats, or tuning has an extra key, or an opponent omits a stat, or `combine.inheritance` equals `scale`, or `shrine.base.spread` exceeds a breed's lowest base stat, or a technique names an unknown drill
- **THEN** `loadContent()` throws
