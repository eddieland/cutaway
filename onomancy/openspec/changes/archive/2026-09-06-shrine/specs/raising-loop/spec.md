## MODIFIED Requirements

### Requirement: Single-creature state
`State` SHALL be plain, serializable data containing: `version`, `seed`,
the RNG state, `month` (months elapsed on the farm, never reset), `arrival`
(the farm month the current creature arrived in, 0 for the first), `money`,
`generation`, a `creature` slice (an `origin` holding the shrine version, the
keyword, the breed id, six base stats, six affinities, and the starting
lifespan; six stats; `fatigue`, `stress`, `fullness`, `weight`, `lifespan` in
remaining months, `rank`), a `coaches` roster (each entry a breed id and six
stats), and a per-month ledger (`regimen`: `none`, `train`, `rest`, or
`compete`; `fed`: boolean; `tournament`: `null` or `{ id, roundsWon, won }`).
There is always exactly one creature. Aliveness is derived: alive iff
`lifespan > 0`. The creature has no `breed` field of its own; its breed is
`origin.breed`.

#### Scenario: Initial state from a keyword
- **WHEN** `initialState(seed, keyword, content)` is called
- **THEN** `creature.origin` equals `consultShrine(keyword, content)`, stats equal `origin.base`, `lifespan` equals `origin.lifespanMonths`, `fatigue` and `stress` are 0, `fullness` equals `fullness.initial`, `weight` equals the origin's breed's `baseWeight`, `rank` is `E`, `money` equals `money.initial`, `month` is 0, `arrival` is 0, `generation` is 0, `coaches` is empty, `regimen` is `none`, `fed` is false, `tournament` is `null`, and the RNG state is derived from `seed` alone

#### Scenario: Initial state from a breed
- **WHEN** every `shrine.*.spread` is 0 and `initialState(seed, keyword, content)` is called for a keyword that reads to breed `b`
- **THEN** stats equal `b.baseStats`, `origin.affinity` equals `b.affinity`, `lifespan` equals `b.lifespanMonths`, and `weight` equals `b.baseWeight`: the shrine at zero bands is the breed, exactly as before it existed

#### Scenario: A creature's age is its own
- **WHEN** a creature arrives at farm month `m0` and `k` months pass
- **THEN** `arrival` is `m0`, `month` is `m0 + k`, and `creatureAge(state)` is `k`, whatever the generation

#### Scenario: State round-trips through JSON
- **WHEN** any reachable state, including one produced by `succeed` and one whose keyword contains non-ASCII code points, is serialized with `JSON.stringify` and parsed back
- **THEN** the result is deeply equal to the original and `reduce` on it yields identical results

### Requirement: Six actions
The `Action` union SHALL be exactly: `train(drill, intensity)`, `rest`,
`feed(food)`, `enter_tournament(tournament)`, `succeed(legacy, keyword, replace?)`,
`advance_month`. `drill`, `food`, and `tournament` are content ids;
`keyword` is any string, read by the shrine; `intensity` is one of the keys
of `tuning.intensity`; `legacy` is one of `coach`, `offspring`, `none`;
`replace` is an optional roster index.

#### Scenario: Action set is closed
- **WHEN** a value whose `type` is not one of the six is passed to `reduce`
- **THEN** the type checker rejects it (exhaustive switch)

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
which case the gain is `floor(N / scale^4)` exactly). The affinity is the
creature's own, from its origin, not its breed's. It SHALL then add
`floor(drill.fatigue × intensity.fatigue / scale)` to fatigue and
`floor(drill.stress × intensity.stress / scale)` to stress, set `regimen` to
`train`, and advance the RNG state. All results are clamped to
`[0, cap]` for their respective caps.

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
- **WHEN** a `train` action is reduced
- **THEN** the RNG state advances by exactly one draw; `rest`, `feed`, `succeed`, and `advance_month` do not advance it; `enter_tournament` advances it by the number of battle actions taken, per the battle-resolution spec

#### Scenario: Coach term is additive on the numerator
- **WHEN** a creature trains with a roster whose bonus on the drilled stat is `B`
- **THEN** the gain equals `floor((N + floor(N / scale) × B) / scale^4)` for the drawn jitter, and the RNG advances by exactly one draw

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
`stress`), `tournaments.json` (per the tournament-ladder spec), and
`tuning.json` (every constant named in any spec, including the `battle`,
`money`, `calendar`, `coach`, `combine`, and `shrine` blocks). All names are
original. Validation SHALL fail on an unknown key, a missing stat, an
unrecognized id, `combine.inheritance >= scale`, `coach.totalCap > scale`,
`coach.perStatCap > coach.totalCap`, `coach.slots < 1`, or a `shrine` band
that could read a base stat below 0 or above `stats.cap`, an affinity below
1, or a lifespan below 1 for any breed (per the shrine spec).

#### Scenario: Shipped content validates
- **WHEN** `loadContent()` is called on the committed data
- **THEN** it returns typed content with 3 breeds, 4 drills, 3 foods, at least one tournament per rank, a `coach` block, a `combine` block, a `shrine` block, and every tuning key the sim reads

#### Scenario: Bad content is rejected
- **WHEN** a breed omits one of the six stats, or tuning has an extra key, or an opponent omits a stat, or `combine.inheritance` equals `scale`, or `shrine.base.spread` exceeds a breed's lowest base stat
- **THEN** `loadContent()` throws
