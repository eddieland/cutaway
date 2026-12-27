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
