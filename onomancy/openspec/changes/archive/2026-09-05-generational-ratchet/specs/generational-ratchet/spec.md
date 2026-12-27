## Purpose

The prestige ratchet: a dead creature becomes a coach or a parent, the farm
keeps its purse, its roster, and its clock, and the next creature starts
from a better place. This spec fixes how much better, and the bounds that
stop "better" from compounding without limit.

Every number named below is a `tuning.json` key or a content field, in
`scale` units where it is a multiplier. All arithmetic is integer. Shipped
values are guesses to be read against the harness, not designed values.

## ADDED Requirements

### Requirement: The farm persists across creatures
`State` SHALL carry `generation` (0 for the first creature, incremented by
each `succeed`), `arrival` (the farm month the current creature arrived in),
and `coaches`, an ordered list of at most `coach.slots` entries, each holding
the breed id and the six stats a retired creature had at death. `month`, the
RNG state, and `coaches` SHALL survive a succession unchanged except where
`succeed` says otherwise below. A coach entry, once written, SHALL never
change.

The purse SHALL NOT survive a succession: `money` resets to `money.initial`,
so each creature's economy is its own and the ratchet is coaches and offspring
alone. Carrying the purse over made it both a hidden ratchet and a poverty
trap, since a creature that spent its winnings left its successor below the
entry fees (ADR 0009).

#### Scenario: Newborn farm
- **WHEN** `initialState(seed, breedId, content)` is called
- **THEN** `generation` is 0 and `coaches` is empty

#### Scenario: Farm state survives succession
- **WHEN** a dead creature is succeeded with any legacy
- **THEN** `month` and the RNG state are unchanged, `generation` has increased by exactly 1, `arrival` equals `month`, `money` equals `money.initial`, and every coach entry present before is present and deeply equal after, except the one named by `replace`

#### Scenario: Every creature gets the same stake
- **WHEN** a dead creature whose farm holds any amount of money, rich or broke, is succeeded
- **THEN** the successor's farm holds exactly `money.initial`

#### Scenario: Coaches are immutable
- **WHEN** an arbitrary action sequence is folded through `reduce` from any seed
- **THEN** every coach entry, once it appears, is deeply equal in every later state until a `succeed` with `replace` names its slot (fast-check property)

### Requirement: Succession is one action on a dead creature
`succeed(legacy, breed, replace?)` SHALL be applicable only when the
creature's lifespan is 0, `breed` names a breed in content, and: if `legacy`
is `coach`, either `replace` is absent and `coaches` has fewer than
`coach.slots` entries, or `replace` is an index of an existing entry; if
`legacy` is `offspring` or `none`, `replace` is absent. Otherwise it is the
identity. An applicable `succeed` SHALL replace `creature` with a successor
of `breed` as described under each legacy, increment `generation`, and leave
`month`, `money`, the RNG state, and the ledger unchanged. The successor
SHALL have fatigue 0, stress 0, fullness `fullness.initial`, weight equal to
the breed's `baseWeight`, lifespan equal to the breed's `lifespanMonths`,
and rank `E`. A succession SHALL consume no RNG draw.

#### Scenario: Living creature cannot be succeeded
- **WHEN** `succeed` is reduced against a creature with lifespan above 0
- **THEN** the returned state is the input state

#### Scenario: Unknown breed
- **WHEN** `succeed` names a breed id absent from content
- **THEN** the returned state is the input state

#### Scenario: Full roster needs a replacement index
- **WHEN** `coaches` has `coach.slots` entries and `succeed(coach, breed)` is reduced without `replace`
- **THEN** the returned state is the input state

#### Scenario: Replacement index must exist
- **WHEN** `succeed(coach, breed, replace)` names an index at or beyond the roster length, or `replace` is given with legacy `offspring` or `none`
- **THEN** the returned state is the input state

#### Scenario: Successor is a newborn of the named breed
- **WHEN** a dead creature is succeeded with legacy `none`
- **THEN** the successor's stats equal the breed's `baseStats`, its meters and lifespan are those of `initialState` for that breed, its rank is `E`, `generation` is one higher, and `coaches` is unchanged

#### Scenario: Succession takes no time and no draw
- **WHEN** any applicable `succeed` is reduced
- **THEN** `month` and the RNG state equal their values before the action, and `arrival` equals `month`

### Requirement: Retiring as a coach
`succeed(coach, breed, replace?)` SHALL append an entry `{ breed, stats }`
taken from the dead creature to `coaches`, or overwrite the entry at
`replace` when given, and seat a newborn of `breed` exactly as legacy `none`
does. The roster length SHALL never exceed `coach.slots`.

#### Scenario: Coach joins a free slot
- **WHEN** `coaches` has fewer than `coach.slots` entries and a dead creature is succeeded with legacy `coach`
- **THEN** the last entry of `coaches` holds the dead creature's breed and stats, the roster is one longer, and the successor is a newborn of `breed`

#### Scenario: Coach replaces a named slot
- **WHEN** the roster is full and `succeed(coach, breed, replace)` names slot `i`
- **THEN** entry `i` holds the dead creature's breed and stats, every other entry is unchanged, and the roster length is unchanged

#### Scenario: Roster is bounded
- **WHEN** an arbitrary action sequence is folded through `reduce` from any seed
- **THEN** `coaches.length` is at most `coach.slots` in every state (fast-check property)

### Requirement: Coaches raise training gains
For each stat `s`, each coach `c` SHALL contribute
`min(coach.perStatCap, floor(c.stats[s] × coach.perPoint / scale))`, and
the farm's coach bonus SHALL be
`B[s] = min(coach.totalCap, Σ_c contribution_c[s])`, in `scale` units. The
training gain for stat `s` SHALL be
`floor((N + floor(N / scale) × B[s]) / scale^4)` where `N` is the existing
numerator `drill.gains[s] × intensity.gain × breed.affinity[s] × penalty × jitter`.
With an empty roster this equals the existing formula exactly. Coaches
SHALL affect nothing but training gains: not battle, not meters, not
lifespan, not money.

#### Scenario: Empty roster is the old formula
- **WHEN** a creature with no coaches trains
- **THEN** every stat gain equals `floor(N / scale^4)` for that stat, bit for bit

#### Scenario: A coach raises the gain
- **WHEN** two farms are identical except one has a coach whose stats give a positive contribution on the drilled stat, and both train the same drill from the same RNG state
- **THEN** the coached creature's gain on that stat is at least the uncoached creature's, and strictly greater whenever `floor(N / scale) × B[s] ≥ scale^4`

#### Scenario: Per-coach cap
- **WHEN** a coach's stat times `coach.perPoint / scale` exceeds `coach.perStatCap`
- **THEN** that coach's contribution on that stat equals `coach.perStatCap`

#### Scenario: Total cap
- **WHEN** the summed contributions on a stat exceed `coach.totalCap`
- **THEN** `B[s]` equals `coach.totalCap`

#### Scenario: Coach bonus is bounded
- **WHEN** an arbitrary action sequence is folded through `reduce` from any seed
- **THEN** `B[s] ≤ coach.totalCap` for every stat in every state (fast-check property)

#### Scenario: Coaches stay out of the ring
- **WHEN** two farms are identical except for their rosters and the same tournament is entered from the same RNG state
- **THEN** the tournament results, the RNG state, money, and every meter are identical

### Requirement: Offspring inherit a fraction of surplus
`succeed(offspring, breed)` SHALL seat a successor of `breed` whose stat `s`
is `clamp(breed.baseStats[s] + floor(surplus[s] × combine.inheritance / scale), 0, stats.cap)`
where `surplus[s] = max(0, parent.stats[s] − parentBreed.baseStats[s])`,
`parent` is the dead creature, and `parentBreed` is the dead creature's own
breed. Every other field of the successor is as for legacy `none`. The dead
creature SHALL NOT join the roster. `breed` MAY differ from the parent's
breed.

#### Scenario: Same-breed offspring
- **WHEN** a dead creature of breed `b` with stats above `b`'s base is succeeded with `offspring` and breed `b`
- **THEN** every successor stat equals `b.baseStats[s] + floor((parent[s] − b.baseStats[s]) × combine.inheritance / scale)`, clamped to the cap, and `coaches` is unchanged

#### Scenario: Cross-breed offspring
- **WHEN** a dead creature of breed `b1` is succeeded with `offspring` and a different breed `b2`
- **THEN** the successor's breed is `b2`, its lifespan and weight are `b2`'s, and its stats are `b2`'s base plus the inherited fraction of the parent's surplus over `b1`'s base

#### Scenario: Untrained parent yields a newborn
- **WHEN** the dead creature's stats equal its breed's base
- **THEN** the successor's stats equal `breed.baseStats`

#### Scenario: Offspring never exceeds its parent's surplus
- **WHEN** any dead creature is succeeded with `offspring` and any breed
- **THEN** for every stat, `successor[s] − breed.baseStats[s] ≤ surplus[s]`, and strictly less whenever `surplus[s] > 0` (fast-check property over random parent stat blocks)

### Requirement: Tuning for the ratchet
`tuning.json` SHALL carry a `coach` block (`slots`, `perPoint`,
`perStatCap`, `totalCap`) and a `combine` block (`inheritance`). Content
validation SHALL reject `coach.slots < 1`, `coach.totalCap > scale`,
`coach.perStatCap > coach.totalCap`, and `combine.inheritance >= scale`.

#### Scenario: Compounding fraction is rejected
- **WHEN** `combine.inheritance` equals or exceeds `scale`
- **THEN** `loadContent()` throws

#### Scenario: Oversized coach cap is rejected
- **WHEN** `coach.totalCap` exceeds `scale`
- **THEN** `loadContent()` throws

#### Scenario: Shipped tuning validates
- **WHEN** `loadContent()` runs on the committed data
- **THEN** it returns a `coach` block and a `combine` block with `inheritance` strictly below `scale`

### Requirement: Replay crosses generations
`replay(seed, actions, content)` SHALL be bit-identical across runs for
action logs that contain any number of `succeed` actions, and the state
after a succession SHALL round-trip through JSON.

#### Scenario: Determinism across a succession
- **WHEN** a log that drives a creature to death, succeeds it with each legacy in turn, and continues is replayed twice
- **THEN** `JSON.stringify` of the two results are equal strings (fast-check property over random suffixes from a dead-farm state)

#### Scenario: Round-trip after succession
- **WHEN** a state produced by `succeed` is serialized and parsed
- **THEN** the result is deeply equal and `reduce` on it yields identical results
