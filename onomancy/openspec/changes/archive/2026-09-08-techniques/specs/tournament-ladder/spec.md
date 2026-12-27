## MODIFIED Requirements

### Requirement: Tournament content
`tournaments.json` SHALL list tournaments, each with `id`, `name`, `rank`,
`monthOfYear` in `[0, calendar.monthsPerYear)`, `entryFee`, `prize`, and an
ordered non-empty list of `opponents`, each an `id`, `name`, a full six-stat
block, a non-empty `techniques` list of technique ids with at least one of
class `strike` or `feint`, and a `stance` that is a technique class.
Validation SHALL reject a duplicate tournament or opponent id, a
`monthOfYear` outside the calendar, a rank with no tournament, an opponent
with `pace` 0, an opponent naming an unknown technique or listing no attack,
or a prize above `money.boundPerMonth`.

#### Scenario: Shipped calendar validates
- **WHEN** `loadContent()` runs on the committed data
- **THEN** every rank has at least one tournament, every prize is at most `money.boundPerMonth`, and every opponent's techniques resolve to content

#### Scenario: Unreachable rank is rejected
- **WHEN** no tournament in content has rank `B`
- **THEN** `loadContent()` throws

#### Scenario: Opponent with no attack is rejected
- **WHEN** an opponent's `techniques` hold only wards
- **THEN** `loadContent()` throws

### Requirement: Entry requirements
`enter_tournament(tournament, stance)` SHALL be applicable only when the
creature is alive, the ledger's regimen is `none`, the tournament id exists,
`month mod calendar.monthsPerYear` equals the tournament's `monthOfYear`,
the creature's rank is at or above the tournament's rank, and `money` is at
least the tournament's `entryFee`. `stance` is a technique class and never
makes the action inapplicable. Otherwise it is the identity.

#### Scenario: Wrong month
- **WHEN** the tournament's `monthOfYear` is not this month's
- **THEN** the returned state is the input state

#### Scenario: Rank too low
- **WHEN** a rank `E` creature enters a rank `D` tournament in the right month
- **THEN** the returned state is the input state

#### Scenario: Cannot pay
- **WHEN** `money` is less than the tournament's `entryFee`
- **THEN** the returned state is the input state

#### Scenario: Slot already spent
- **WHEN** the ledger's regimen is `train` or `rest`
- **THEN** the returned state is the input state

#### Scenario: Any stance is admissible
- **WHEN** an otherwise applicable entry names any of the three classes, including one the creature knows no technique of
- **THEN** the returned state is a new state and the meet was fought

### Requirement: Running a tournament
An applicable `enter_tournament` SHALL: subtract `entryFee` from `money`;
compute the creature's effective stats once and resolve its known technique
ids once; fight the opponents in content order, each as a combatant of its
own stats, techniques, and stance, threading the RNG state through each
battle, stopping at the first loss; set the ledger's regimen to `compete`
and its `tournament` to `{ id, stance, roundsWon, won }` where `won` is true
iff every opponent was beaten; and add `battle.cost.fatigue` to fatigue and
`battle.cost.stress` to stress for each battle fought, clamped to their
caps. It SHALL NOT change stats, techniques, fullness, weight, lifespan, or
the month.

#### Scenario: Loss in the first round
- **WHEN** the creature loses to the first opponent
- **THEN** `money` has decreased by exactly `entryFee`, `roundsWon` is 0, `won` is false, the ledger's `stance` is the entered one, fatigue and stress have risen by one battle's cost, and rank is unchanged

#### Scenario: Costs scale with rounds fought
- **WHEN** the creature wins two rounds and loses the third
- **THEN** fatigue has risen by three times `battle.cost.fatigue` (clamped) and `roundsWon` is 2

#### Scenario: Meters only, never lifespan
- **WHEN** any tournament is entered
- **THEN** `lifespan`, every stat, `techniques`, fullness, and weight equal their values before the action

#### Scenario: The stance decides the fight
- **WHEN** a creature knowing a feint enters the same meet from the same state in stance `strike` and in stance `feint`
- **THEN** the two results MAY differ, and each equals `narrateTournament` of its own entry
