# tournament-ladder Specification

## Purpose
A fixed calendar of ranked tournaments that a creature enters for prize
money and promotion, so that rank is a reachable, observable outcome of the
raising loop and the harness has something better than a stat sum to score.

Every number below is a `tuning.json` key or a content field. Values are
guesses.

## Requirements

### Requirement: Ranks are an ordered ladder
Ranks SHALL be exactly `E`, `D`, `C`, `B`, `A`, in that order from lowest to
highest. A creature starts at `E`. Rank never decreases.

#### Scenario: Newborn is rank E
- **WHEN** `initialState` is called
- **THEN** `creature.rank` is `E`

#### Scenario: Rank is monotone
- **WHEN** an arbitrary action sequence is folded through `reduce`
- **THEN** the rank ordinal is non-decreasing across every consecutive pair of states (fast-check property)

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

### Requirement: Prize and promotion
When `won` is true, `money` SHALL increase by the tournament's `prize`. If
additionally the tournament's rank equals the creature's rank and the
creature is not already rank `A`, the creature's rank SHALL become the next
rank up. Winning a tournament below the creature's rank pays the prize and
does not promote.

#### Scenario: Promotion
- **WHEN** a rank `E` creature wins every round of a rank `E` tournament
- **THEN** rank is `D` and `money` has changed by `prize − entryFee`

#### Scenario: No promotion below rank
- **WHEN** a rank `C` creature wins a rank `E` tournament
- **THEN** rank is still `C` and `money` has changed by `prize − entryFee`

#### Scenario: Rank A is the ceiling
- **WHEN** a rank `A` creature wins a rank `A` tournament
- **THEN** rank is still `A` and `money` has increased by `prize − entryFee`

### Requirement: Money is bounded
`money` SHALL start at `money.initial`, never be negative, and for every
reachable state satisfy
`money ≤ money.initial + month × money.boundPerMonth`.

#### Scenario: Bounded over random action sequences
- **WHEN** an arbitrary action sequence is folded through `reduce` from any seed
- **THEN** every state satisfies the bound and `money ≥ 0` (fast-check property)

### Requirement: Ledger clears the tournament result
`advance_month` SHALL reset the ledger's `tournament` to `null` along with
regimen and `fed`.

#### Scenario: Result is transient
- **WHEN** the month advances after a tournament
- **THEN** the ledger's `tournament` is `null` and regimen is `none`, while `rank` and `money` keep their new values
