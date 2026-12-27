# creature-character Specification

## Purpose
The character of a creature: its temper and tastes, its spirits and bond, its
habits, and the moments when it acts and the player answers. This spec also
covers pastimes and what the portal says about all of these.

Every number named below is a `tuning.json` key or a content field, in
`scale` units where it is a multiplier. All arithmetic is integer.

## Requirements

### Requirement: Spirits drift to a resting point and change training
`creature.spirits` SHALL stay in `[0, spirits.cap]`. The resting point SHALL be
`clamp(spirits.restingBase + trunc(Σ temper[a] × spirits.restingPerTemper[a] / scale), 0, cap)`.
A newborn SHALL start at it. Each month's end SHALL move spirits toward it by
at most `spirits.driftPerMonth`. Spirits SHALL add
`(spirits − spirits.neutral) × spirits.trainingPerPoint` to the training
multiplier, in scale units.

#### Scenario: Left alone, spirits settle
- **WHEN** months pass with no action
- **THEN** spirits move by at most the drift each month, and stop at the resting point

#### Scenario: Low spirits cost, high spirits pay
- **WHEN** two creatures differ only in spirits, and both train the same drill from the same RNG state
- **THEN** the one with higher spirits gains at least as much on every stat

### Requirement: Bond grows slowly and is lost by unkindness
`creature.bond` SHALL stay in `[0, bond.cap]` and start at `bond.initial`. A
month's end SHALL add `bond.growthPerMonth`, or subtract `bond.overwork` when
fatigue or stress is at its mistreatment threshold after the passive step. A
scolding and a hated meal SHALL also lower it. Bond SHALL change nothing else.

#### Scenario: A kind month and a hard one
- **WHEN** a month ends with both meters below their thresholds, and another with one at its threshold
- **THEN** bond rises by the growth in the first and falls by the overwork cost in the second

### Requirement: Tastes are found out by feeding
A meal of the loved food SHALL raise spirits and bond, and a meal of the hated
food SHALL lower both. `creature.tasted` SHALL list the foods it has eaten.
`knownTastes(creature)` SHALL return the loved and the hated food, each `null`
until it is in that list. A portal view SHALL NOT show a taste that
`knownTastes` does not.

#### Scenario: Nobody knows until it eats
- **WHEN** a creature has not eaten the food it loves
- **THEN** `knownTastes(creature).loves` is `null`, and the character view shows `null`

### Requirement: Pastimes spend a month and open by generation
Content SHALL hold a list of pastimes, each with `opensAt`, a signed change to
fatigue, stress, spirits, bond, and weight, and at most one flat stat gain.
`play(pastime)` SHALL spend the regimen and apply those changes, clamped. It
SHALL be refused with `not_open_yet` while `generation < opensAt`.

#### Scenario: A later generation has more to do
- **WHEN** a first-generation farm plays a pastime whose `opensAt` is 1
- **THEN** the reason is `not_open_yet`, and the same action applies once `generation` is 1

### Requirement: Habits have two sides
Content SHALL hold a list of habits, each with a leaning per temper axis, a
weight per kind of month, and at least two effects. An effect SHALL be one of
the closed kinds `training`, `ring`, `rest`, `fatigue_cost`, `stress_cost`,
`appetite`, and `coins`. Content SHALL fail to load unless every habit has an
effect that helps and one that harms. It SHALL also fail when all habits at
full strength bring a multiplier to 0, or when their coins and the best prize
exceed `money.boundPerMonth`. A creature SHALL hold a strength in
`[0, habits.cap]` for each habit, and an effect SHALL be worth
`trunc(amount × strength / habits.cap)`.

#### Scenario: No strength, no effect
- **WHEN** a creature holds a habit at strength 0
- **THEN** every number in the game is what it would be without that habit

#### Scenario: Money stays bounded
- **WHEN** any action sequence is reduced
- **THEN** `0 ≤ money ≤ money.initial + month × money.boundPerMonth`

### Requirement: A moment may open after a regimen action
`train`, `rest`, `play`, and `enter_tournament` SHALL end with exactly two
draws from `[0, scale)`. The first SHALL decide whether a moment opens. The
second SHALL choose the habit, weighted by the kind of month, the temper's
leaning, and the strength held. An open moment SHALL be on the ledger as
`{ habit, answer: 'none' }`, and SHALL end with the month.

#### Scenario: The draws do not depend on the outcome
- **WHEN** `rest` or `play` is reduced from any state
- **THEN** the RNG state advances by exactly two draws, whether or not a moment opened

### Requirement: What is praised, it becomes
`respond(answer)` SHALL apply once to an open moment. It SHALL be refused with
`no_moment` when there is none and with `already_answered` after an answer.
Praise SHALL raise the habit, spirits, and bond, each multiplied by
`1 − indulgence / cap`, and SHALL raise indulgence. A scolding SHALL lower the
habit and spirits, and SHALL lower bond by an amount that falls as the creature
is bolder or more stubborn. A moment that nobody answers SHALL lower the habit
a little when the month ends. A stubborn creature's habits SHALL move less in
every case.

#### Scenario: Praise handed out every time loses its weight
- **WHEN** indulgence is at its cap and the player praises
- **THEN** the habit, spirits, and bond do not change

#### Scenario: One answer each
- **WHEN** a moment has been answered and the player answers again
- **THEN** the reason is `already_answered` and `reduce` returns the same reference

### Requirement: The portal shows the character
The portal SHALL provide `characterView(state, content)`,
`pastimesView(state, content)`, the moment in the month view's ledger, and
`lineageView(session)`. The lineage view SHALL list each creature the farm has
replaced, oldest first. Each entry SHALL hold its generation, keyword, breed,
months lived, rank, legacy, and strongest habit. `moves` SHALL list every
pastime and both answers with the sim's verdict.

#### Scenario: The lineage is read from the log
- **WHEN** a session holds two applied `succeed` actions
- **THEN** the lineage view holds two entries, and their months add up to the farm month the current creature arrived in

### Requirement: An older save is refused
`SAVE_VERSION` SHALL be 2. `parseSave` SHALL return a refusal for any other
version.

#### Scenario: A version 1 save
- **WHEN** a save with `version` 1 is parsed
- **THEN** the result is a refusal that names the version, and no session starts
