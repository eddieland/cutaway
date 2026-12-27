## ADDED Requirements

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
