## REMOVED Requirements

### Requirement: Battle events are semantic beats
**Reason**: The stub's contract was that nothing emits or consumes the log.
This change gives the log its emitter, so the "exported and unused" clause
ends here; the vocabulary it fixed is carried forward unchanged, with a
winner and a closed field set, by the requirement below.
**Migration**: Read "Battle events are emitted semantic beats". The four
beats, the two sides, the outcome sets, and the ban on presentation fields
are the same; `BattleLog` gains `winner`.

## ADDED Requirements

### Requirement: Battle events are emitted semantic beats
`BattleEvent` SHALL be a discriminated union on `beat` with exactly the
members `wind_up`, `impact`, `reaction`, and `fatigue`. A `wind_up` carries
`side` and `technique`; an `impact` carries `side`, `technique`, `outcome`
(exactly one of `clean`, `glancing`, `blocked`, `evaded`), and `magnitude`;
a `reaction` carries `side`, `outcome` (exactly one of `staggered`, `held`,
`countered`), and `magnitude`; a `fatigue` carries `side` and `magnitude`.
`side` is `self` (the challenger) or `opponent`; `technique` is a technique
id from content; `magnitude` is an integer in `[0, scale]`. No event SHALL
carry any other field. `BattleLog` SHALL be
`{ version, winner, events: readonly BattleEvent[] }` with `winner` a side.
No member SHALL carry timing, tick or tempo values, hit-point totals, frame
counts, durations, positions, or visual instructions: the order of the
events is the only temporal information in a log.

#### Scenario: Type is exported and emitted
- **WHEN** `src/sim/index.ts` is inspected
- **THEN** `BattleEvent` and `BattleLog` are exported as types, `narrateBattle` and `narrateTournament` are exported as the only producers of them, and `pnpm typecheck` passes

#### Scenario: No presentation fields
- **WHEN** the module declaring the log types and every module emitting an event are reviewed with their comments stripped
- **THEN** no identifier refers to time, timing, frames, duration, seconds, milliseconds, position, coordinates, animation, sprites, pixels, or colour

#### Scenario: The field set is closed
- **WHEN** any battle is narrated from arbitrary combatants and seeds
- **THEN** every event's keys are exactly those its beat allows above, `side` is `self` or `opponent`, every `outcome` is in its closed set, and every `magnitude` is an integer in `[0, scale]` (fast-check property)



### Requirement: The log is derived, never stored
A battle log SHALL be a pure function of the state before an action and the
action, produced on demand by `narrateBattle(challenger, opponent, tuning, rng)`
and `narrateTournament(state, action, content)`. No field of `State` SHALL
hold a log or an event. `resolveBattle` and `runTournament` SHALL return
exactly what they returned without narration, and narrating SHALL NOT change
any outcome, RNG state, or reachable state.

#### Scenario: Narration agrees with resolution
- **WHEN** `narrateBattle` and `resolveBattle` are called with deeply equal inputs
- **THEN** the log's `winner` equals the outcome's winner and the RNG state returned alongside the log equals the outcome's RNG state (fast-check property)

#### Scenario: Narrating a meet is reading the ledger
- **WHEN** an applicable `enter_tournament` is narrated from a state and then reduced from the same state
- **THEN** the narration holds one log per battle fought, its logs' winners agree with `roundsWon` and `won` in the resulting ledger, and the reduced state is deeply equal to the one produced without narrating

#### Scenario: An inapplicable entry narrates nothing
- **WHEN** `narrateTournament` is called with an action `reduce` would treat as the identity
- **THEN** it returns an empty list

### Requirement: Beats follow a fixed grammar
A log's events SHALL match, in order: zero or more `fatigue` beats, then for
each action taken one `wind_up`, followed for an attack by one `impact` and
then zero, one, or two `reaction` beats, and for a ward by nothing. A
`fatigue` beat SHALL appear before any `wind_up`, once per side whose fatigue
is at or above `battle.fatiguePenalty.threshold`, `self` before `opponent`,
with magnitude `scale − battle.fatiguePenalty.multiplier`. An `impact`'s
`outcome` SHALL be `evaded` on a miss, `blocked` on a hit against a held
ward, `glancing` on an unblocked hit at the damage floor, and `clean`
otherwise. An `evaded` impact SHALL have no reaction; a `clean` or
`glancing` impact SHALL be followed by one `reaction` by the defender with
outcome `staggered`; a `blocked` impact SHALL be followed by one `reaction`
by the defender with outcome `held` and then, iff a counter was dealt, one
with outcome `countered`. The number of `wind_up` beats SHALL equal the
number of RNG draws the battle consumed.

#### Scenario: Grammar holds over arbitrary battles
- **WHEN** any battle is narrated from arbitrary combatants, techniques, stances, and seeds
- **THEN** its events match the grammar above and its `wind_up` count equals the draws between the input and output RNG states (fast-check property)

#### Scenario: A ward is a wind-up alone
- **WHEN** a side raises a ward
- **THEN** the log holds a `wind_up` naming the ward and no `impact` until the next action

#### Scenario: A block that counters is two reactions
- **WHEN** a hit lands on a held ward whose `counter` is positive and the defender survives
- **THEN** the `impact` is `blocked` and is followed by `held` and then `countered`, both by the defender's side

### Requirement: Magnitudes are shares
Every `magnitude` SHALL be hit points as a share of a maximum, in `scale`
units, truncated and clamped to `[0, scale]`: an `impact`'s is the damage the
blow carries before any block over the defender's maximum hit points (0 when
`evaded`); a `staggered` or `held` reaction's is the hit points the reacting
side actually lost over its own maximum; a `countered` reaction's is the hit
points the attacker lost to the counter over the attacker's maximum; a
`fatigue` beat's is the penalty in `scale` units. A renderer SHALL be able to
read severity from the magnitude alone, with no hit-point totals.

#### Scenario: A clean hit's reaction repeats its impact
- **WHEN** an unblocked hit lands
- **THEN** the `staggered` reaction's magnitude equals the impact's magnitude

#### Scenario: A held hit's reaction is what got through
- **WHEN** a hit is blocked by a ward with `power` `p`
- **THEN** the `held` reaction's magnitude is `(damage − floor(damage × p / scale))` over the defender's maximum, in `scale` units, and is 0 when `p` equals `scale`

### Requirement: The golden log
`test/fixtures/battle-log-golden.json` SHALL hold one fixed battle: two
combatants given as stat blocks, fatigue, technique ids, and stances, a
seed, and the log `narrateBattle` produced for them at implementation, with
one event per line. A test SHALL fail if the narrated log differs from the
fixture in any event, order, or winner. The fixture SHALL be regenerated
only by a commit that changes battle resolution, technique content the
fixture names, or `battle.*` tuning, and says in its message that it moves
the golden log.

#### Scenario: The golden log holds
- **WHEN** the fixture's battle is narrated on the committed sim, content, and tuning
- **THEN** the log is deeply equal to the fixture's

#### Scenario: A combat change is a readable diff
- **WHEN** a technique's `power` named by the fixture, or any `battle.*` key, is changed and the fixture is not
- **THEN** the golden test fails and the diff of the regenerated fixture shows which beats moved
