## MODIFIED Requirements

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
`feed(food)`, `enter_tournament(tournament, stance)`,
`succeed(legacy, keyword, replace?)`, `advance_month`. `drill`, `food`, and
`tournament` are content ids; `keyword` is any string, read by the shrine;
`intensity` is one of the keys of `tuning.intensity`; `stance` is one of the
technique classes `strike`, `feint`, `ward`; `legacy` is one of `coach`,
`offspring`, `none`; `replace` is an optional roster index.

#### Scenario: Action set is closed
- **WHEN** a value whose `type` is not one of the six is passed to `reduce`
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
which case the gain is `floor(N / scale^4)` exactly). The affinity is the
creature's own, from its origin, not its breed's. It SHALL then add
`floor(drill.fatigue × intensity.fatigue / scale)` to fatigue and
`floor(drill.stress × intensity.stress / scale)` to stress, set `regimen` to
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
- **WHEN** every `shrine.*.spread` is 0 and a creature with no coaches trains
- **THEN** every stat gain equals the pre-shrine formula evaluated on `breed.affinity[stat]`, bit for bit

#### Scenario: Training consumes exactly one RNG draw
- **WHEN** a `train` action is reduced, whether or not it teaches a technique
- **THEN** the RNG state advances by exactly one draw; `rest`, `feed`, `succeed`, and `advance_month` do not advance it; `enter_tournament` advances it by the number of battle actions taken, wards included, per the battle-resolution spec

#### Scenario: Coach term is additive on the numerator
- **WHEN** a creature trains with a roster whose bonus on the drilled stat is `B`
- **THEN** the gain equals `floor((N + floor(N / scale) × B) / scale^4)` for the drawn jitter, and the RNG advances by exactly one draw

#### Scenario: Learning follows the gain
- **WHEN** a `train` action's post-gain stats meet a technique's thresholds on its teaching drill for a breed that may learn it
- **THEN** the technique's id is appended to `creature.techniques` in the same action, and every stat, meter, and the RNG state are exactly what they would be had the technique not existed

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
