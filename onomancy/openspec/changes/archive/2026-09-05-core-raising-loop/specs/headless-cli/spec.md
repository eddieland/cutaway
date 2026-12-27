## Purpose

Run one lifecycle from the command line so an agent or a human can inspect
the loop month by month without a UI. The CLI dispatches actions and prints
state; it contains no game logic.

## ADDED Requirements

### Requirement: Run one lifecycle under a policy
`pnpm sim --seed <n> --policy <name> [--until-death | --years <n>] [--json]`
SHALL drive the named policy from `initialState(seed)` and print one line
per month (month, regimen, food, six stats, fatigue, stress, fullness,
weight, lifespan) followed by a summary (lifetime months, final stat
total). `--until-death` runs until `lifespan` is 0; `--years` caps the run
at that many years; `--until-death` wins if both are given. `--json` prints
the same data as a single JSON document. Exit code is 0 on success and
non-zero on an unknown policy or invalid argument.

#### Scenario: Balanced run to death
- **WHEN** `pnpm sim --seed 42 --policy balanced --until-death` runs
- **THEN** it exits 0, the last printed month has `lifespan` 0, and the summary matches the harness's per-run metrics for seed 42 under `balanced`

#### Scenario: Unknown policy
- **WHEN** `--policy nope` is passed
- **THEN** it prints the available policies and exits non-zero

#### Scenario: Same seed, same output
- **WHEN** the same command runs twice
- **THEN** stdout is byte-identical
