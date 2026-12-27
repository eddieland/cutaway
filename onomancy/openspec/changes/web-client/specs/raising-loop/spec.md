## ADDED Requirements

### Requirement: Applicability is explained
`applicability(state, action, content)` SHALL return `{ ok: true }` when
`reduce` would produce a new state and otherwise `{ ok: false, reason }` with
`reason` exactly one of: `dead` (any action but `succeed` on a dead
creature), `alive` (`succeed` on a living one), `regimen_spent`,
`already_fed`, `unknown_drill`, `unknown_food`, `unknown_tournament`,
`wrong_month`, `rank_too_low`, `cannot_pay`, `roster_full` (legacy `coach`
with a full roster and no `replace`), `bad_replace` (a `replace` that names
no roster entry, or one given with legacy `offspring` or `none`), and
`no_breeds`. The reason SHALL be the first failing clause in the order the
predicate checks them, and `isApplicable(state, action, content)` SHALL
equal `applicability(state, action, content).ok` for every input. The
reason set is closed and is not a tuning value.

#### Scenario: The boolean is the explanation's
- **WHEN** arbitrary reachable states and arbitrary actions are checked
- **THEN** `isApplicable` equals `applicability(...).ok`, and `reduce` returns its input by reference exactly when `ok` is false (fast-check property)

#### Scenario: The first clause names the reason
- **WHEN** a rank `E` creature with no money enters a rank `D` meet in the wrong month
- **THEN** the reason is `wrong_month`, and in the right month it is `rank_too_low`

#### Scenario: Death explains everything
- **WHEN** the creature's lifespan is 0 and any action other than `succeed` is checked
- **THEN** the reason is `dead`, whatever else is true of the state

### Requirement: A life has an account of its months
`lifespanAccount(state)` SHALL return `{ born, lived, lost, left }` for the
current creature. `born` SHALL be the `lifespanMonths` of the creature's
origin. `lived` SHALL be the creature's age, `month - arrival`. `left` SHALL
be the creature's lifespan. `lost` SHALL be `born - lived - left`. The
account is a pure function of the state and is never a field of `State`.

#### Scenario: The account balances
- **WHEN** the account is taken of any reachable state
- **THEN** `born` equals `lived + lost + left` (fast-check property, 1000 runs), and on the shipped content `lost` is never below 0

#### Scenario: A death shows what mistreatment cost
- **WHEN** the account is taken of the death scene's state
- **THEN** it is born 64, lived 62, lost 2, left 0

### Requirement: The cost of the month's end is explained
`advanceCost(state, content)` SHALL return `{ natural, fatigue, stress, fullness }`,
the months of lifespan that `advance_month` removes from that state, one
field for each term of the monthly decay. It SHALL judge the meters as they
stand after the passive step, as the month boundary does. The month boundary
clamps the lifespan at 0, so `advanceCost` SHALL charge the terms in the
order natural, fatigue, stress, fullness, and each term SHALL take the
smaller of its decay and the lifespan that the earlier terms left. The cost
is a pure function and is never a field of `State`.

#### Scenario: The sum is what the month removes
- **WHEN** the cost is taken of any reachable state
- **THEN** the sum of its four fields equals the creature's lifespan minus its lifespan after `reduce` of `advance_month` (fast-check property, 1000 runs)

#### Scenario: The last month cannot cost more than is left
- **WHEN** a creature has lifespan 1 and its fatigue and stress are at their thresholds after the passive step
- **THEN** the cost is natural 1, fatigue 0, stress 0, fullness 0, when the natural decay is 1

#### Scenario: A dead creature costs nothing
- **WHEN** the creature's lifespan is 0
- **THEN** every field of the cost is 0

### Requirement: A log folds into its generations
`generations(start, actions, content)` SHALL fold the log once from `start`
and return a list of states: the state in which each creature ended, oldest
first, and then the current state. The fold SHALL be `reduce` and nothing
else, so the list is as deterministic as `replay`.

#### Scenario: One entry for each creature
- **WHEN** `generations` is applied to any start state and any action log
- **THEN** its length equals the generation of the last entry minus the generation of `start`, plus one, the last entry is deeply equal to `replayFrom(start, actions, content)`, and every earlier entry has lifespan 0 (fast-check properties, 1000 runs)

#### Scenario: A log with no succession has one entry
- **WHEN** `generations` is applied to a log that holds no applicable `succeed`
- **THEN** the list holds one entry, which is the replayed state
