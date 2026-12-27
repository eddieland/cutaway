## MODIFIED Requirements

### Requirement: Run one lifecycle under a policy
`pnpm sim --seed <n> --policy <name> [--until-death | --years <n>] [--json]`
SHALL drive the named policy from `initialState(seed)` and print one line
per month (month, regimen, tournament result as `won`/`lost`/`-` with rounds
won, food, six stats, fatigue, stress, fullness, weight, lifespan, rank,
money) followed by a summary (lifetime months, peak rank, month each rank
above `E` was first reached, final money, final stat total).
`--until-death` runs until `lifespan` is 0; `--years` caps the run at that
many years; `--until-death` wins if both are given. `--json` prints the same
data as a single JSON document. Exit code is 0 on success and non-zero on
an unknown policy or invalid argument.

#### Scenario: Balanced run to death
- **WHEN** `pnpm sim --seed 42 --policy balanced --until-death` runs
- **THEN** it exits 0, the last printed month has `lifespan` 0, and the summary matches the harness's per-run metrics for seed 42 under `balanced`, promotion months included

#### Scenario: Tournament month is visible
- **WHEN** a month's regimen is `compete`
- **THEN** that line shows the tournament result and rounds won, and the next line's rank and money reflect the outcome

#### Scenario: Unknown policy
- **WHEN** `--policy nope` is passed
- **THEN** it prints the available policies and exits non-zero

#### Scenario: Same seed, same output
- **WHEN** the same command runs twice
- **THEN** stdout is byte-identical
