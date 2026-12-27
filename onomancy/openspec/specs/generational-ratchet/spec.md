# generational-ratchet Specification

## Purpose

The prestige ratchet: a dead creature becomes a coach or a parent, the farm
keeps its purse, its roster, and its clock, and the next creature starts
from a better place. This spec fixes how much better, and the bounds that
stop "better" from compounding without limit.

Every number named below is a `tuning.json` key or a content field, in
`scale` units where it is a multiplier. All arithmetic is integer. Shipped
values are guesses to be read against the harness, not designed values.

## Requirements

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
`succeed(legacy, keyword, replace?)` SHALL be applicable only when the
creature's lifespan is 0 and: if `legacy` is `coach`, either `replace` is
absent and `coaches` has fewer than `coach.slots` entries, or `replace` is
an index of an existing entry; if `legacy` is `offspring` or `none`,
`replace` is absent. `keyword` is any string and never makes the action
inapplicable. Otherwise it is the identity. An applicable `succeed` SHALL
replace `creature` with a newborn of `consultShrine(keyword, content)`, with
stats as described under each legacy, increment `generation`, set `arrival`
to `month`, reset `money` to `money.initial`, and leave `month`, the RNG
state, and the ledger unchanged. The successor SHALL have fatigue 0, stress
0, fullness `fullness.initial`, weight equal to its origin's breed's
`baseWeight`, lifespan equal to its `origin.lifespanMonths`, rank `E`, and
`techniques` equal to the innate techniques for its `origin.breed` in
content order, whatever the dead creature knew and whatever the legacy.
A succession SHALL consume no RNG draw.

#### Scenario: Living creature cannot be succeeded
- **WHEN** `succeed` is reduced against a creature with lifespan above 0
- **THEN** the returned state is the input state

#### Scenario: Full roster needs a replacement index
- **WHEN** `coaches` has `coach.slots` entries and `succeed(coach, keyword)` is reduced without `replace`
- **THEN** the returned state is the input state

#### Scenario: Replacement index must exist
- **WHEN** `succeed(coach, keyword, replace)` names an index at or beyond the roster length, or `replace` is given with legacy `offspring` or `none`
- **THEN** the returned state is the input state

#### Scenario: Unknown breed
- **WHEN** `succeed` is reduced with any keyword at all
- **THEN** the successor's `origin.breed` names a breed in content, because the shrine chooses from content and a caller can no longer name a breed; there is no identity case on the keyword

#### Scenario: Successor is a newborn of the named breed
- **WHEN** a dead creature is succeeded with legacy `none` and any keyword
- **THEN** the successor's `origin` deeply equals `consultShrine(keyword, content)`, it is a newborn of `origin.breed`, its stats equal `origin.base`, its meters and lifespan are those of `initialState` for that origin, its rank is `E`, `generation` is one higher, and `coaches` is unchanged

#### Scenario: A new name is a new creature
- **WHEN** a dead creature is succeeded with a keyword whose reading differs from its own
- **THEN** the successor's breed, base, affinity, or lifespan differ accordingly, and nothing about the dead creature's keyword survives except through `coaches` or inherited surplus

#### Scenario: Succession takes no time and no draw
- **WHEN** any applicable `succeed` is reduced
- **THEN** `month` and the RNG state equal their values before the action, and `arrival` equals `month`

#### Scenario: Techniques are not inherited
- **WHEN** a dead creature that learned a non-innate technique is succeeded with legacy `offspring` and its own keyword
- **THEN** the successor's stats carry the inherited surplus and its `techniques` are exactly the innate ones for its breed

### Requirement: Retiring as a coach
`succeed(coach, keyword, replace?)` SHALL append an entry
`{ breed: origin.breed, stats }` taken from the dead creature to `coaches`,
or overwrite the entry at `replace` when given, and seat the shrine's
reading of `keyword` exactly as legacy `none` does. The roster length SHALL
never exceed `coach.slots`.

#### Scenario: Coach joins a free slot
- **WHEN** `coaches` has fewer than `coach.slots` entries and a dead creature is succeeded with legacy `coach`
- **THEN** the last entry of `coaches` holds the dead creature's `origin.breed` and its stats at death, the roster is one longer, and the successor is the reading of `keyword`

#### Scenario: Coach replaces a named slot
- **WHEN** the roster is full and `succeed(coach, keyword, replace)` names slot `i`
- **THEN** entry `i` holds the dead creature's breed and stats, every other entry is unchanged, and the roster length is unchanged

#### Scenario: Roster is bounded
- **WHEN** an arbitrary action sequence is folded through `reduce` from any seed and keyword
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
lifespan, not money, and not which techniques a creature may learn or
knows, except through the stats the gain reaches.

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
- **WHEN** two farms are identical except for their rosters and the same tournament is entered from the same RNG state in the same stance
- **THEN** the tournament results, the RNG state, money, and every meter are identical

#### Scenario: Coaches teach nothing
- **WHEN** two farms are identical except for their rosters and both train the same drill from the same RNG state
- **THEN** the coached creature learns a technique in that action iff its post-gain stats meet the thresholds, exactly as the uncoached one would at the same stats; the roster's contents never appear in `creature.techniques`

### Requirement: Offspring inherit a fraction of surplus
`succeed(offspring, keyword)` SHALL seat a successor whose origin is
`consultShrine(keyword, content)` and whose stat `s` is
`clamp(origin.base[s] + floor(surplus[s] × combine.inheritance / scale), 0, stats.cap)`
where `surplus[s] = max(0, parent.stats[s] − parent.origin.base[s])` and
`parent` is the dead creature. The surplus is measured over the parent's
own base, the shrine's reading and not the breed's centre, and it lands on
the child's own base. Every other field of the successor is as for legacy
`none`. The dead creature SHALL NOT join the roster. The child's keyword MAY
read to any breed.

#### Scenario: Same-breed offspring
- **WHEN** a dead creature with stats above its `origin.base` is succeeded with `offspring` and its own keyword, so the child reads to the same breed and the same origin
- **THEN** the successor's origin equals the parent's and every successor stat equals `origin.base[s] + floor((parent.stats[s] − origin.base[s]) × combine.inheritance / scale)`, clamped to the cap, and `coaches` is unchanged

#### Scenario: Cross-breed offspring
- **WHEN** a dead creature is succeeded with `offspring` and a keyword whose reading is a different breed
- **THEN** the successor's breed, affinity, and lifespan are its own reading's, and its stats are its own reading's base plus the inherited fraction of the parent's surplus over the parent's own base

#### Scenario: Untrained parent yields a newborn
- **WHEN** the dead creature's stats equal its `origin.base`
- **THEN** the successor's stats equal its own `origin.base`: a newborn of its own reading, with nothing inherited

#### Scenario: Offspring never exceeds its parent's surplus
- **WHEN** any dead creature is succeeded with `offspring` and any keyword
- **THEN** for every stat, `successor.stats[s] − successor.origin.base[s] ≤ surplus[s]`, and strictly less whenever `surplus[s] > 0` (fast-check property over random parent stat blocks and keywords)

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
`replay(seed, keyword, actions, content)` SHALL be bit-identical across runs
for action logs that contain any number of `succeed` actions naming any
keywords, and the state after a succession SHALL round-trip through JSON.

#### Scenario: Determinism across a succession
- **WHEN** a log that drives a creature to death, succeeds it with each legacy in turn under randomly generated keywords, and continues is replayed twice
- **THEN** `JSON.stringify` of the two results are equal strings (fast-check property over random suffixes from a dead-farm state)

#### Scenario: Round-trip after succession
- **WHEN** a state produced by `succeed` is serialized and parsed
- **THEN** the result is deeply equal and `reduce` on it yields identical results

### Requirement: Offspring inherit habits
`succeed(offspring, keyword)` SHALL seat a successor whose strength in each
habit is the larger of its own innate strength and a share of its parent's. The
share SHALL be `floor(strength × combine.habits.inheritance / scale)` for the
parent's `combine.habits.count` strongest habits, and 0 for the others. A tie
SHALL be broken by content order. For the legacies `coach` and `none` the
successor SHALL hold its innate strengths only.

#### Scenario: A line keeps its character
- **WHEN** a parent with one habit at full strength is succeeded with `offspring`
- **THEN** the successor holds that habit at half strength, or at its own innate strength when that is larger

#### Scenario: Birth alone gains nothing
- **WHEN** a parent is succeeded with `offspring`
- **THEN** no habit of the successor is stronger than both its own innate strength and its parent's strength
