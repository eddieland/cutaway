## ADDED Requirements

### Requirement: The calendar ahead
`calendar(state, content)` SHALL list every tournament in content with
`monthsUntil`, the number of months from `state.month` until that meet's
`monthOfYear` next falls, in `[0, calendar.monthsPerYear)`, with 0 meaning
this month; ordered by `monthsUntil` ascending and content order within a
month. It SHALL be a pure function of `(state, content)` and SHALL agree
with entry: a meet with `monthsUntil` 0 is one `applicability` never refuses
for `wrong_month`, and any other is one it always does.

#### Scenario: The calendar agrees with entry
- **WHEN** an arbitrary reachable state is inspected
- **THEN** for every entry, `monthsUntil` is 0 iff `applicability` of entering that meet in any stance is not refused for `wrong_month` (fast-check property)

#### Scenario: The year wraps
- **WHEN** `state.month mod monthsPerYear` is the last month of the year and a meet falls on month 0
- **THEN** that meet's `monthsUntil` is 1
