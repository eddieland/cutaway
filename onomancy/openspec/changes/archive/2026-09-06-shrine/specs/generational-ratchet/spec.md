## MODIFIED Requirements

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
`baseWeight`, lifespan equal to its `origin.lifespanMonths`, and rank `E`.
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
