## MODIFIED Requirements

### Requirement: Run one lifecycle under a policy
`pnpm sim --seed <n> --policy <name> [--keyword <s>] [--until-death | --years <n>] [--generations <n>] [--disposition <name>] [--json]`
SHALL drive the named raising policy from `initialState(seed, keyword)`,
where `keyword` defaults to the harness's reference keyword when `--keyword`
is absent. Before the first month line it SHALL print one `origin:` line
naming the keyword, the shrine version, the breed, the six base stats, the
six affinities, and the starting lifespan. It SHALL then print one line per
month (month, regimen, tournament result as `won`/`lost`/`-` with rounds won,
food, six stats, fatigue, stress, fullness, weight, lifespan, rank, money)
followed by a summary (lifetime months, peak rank, month each rank above `E`
was first reached, final money, final stat total). `--until-death` runs until
`lifespan` is 0; `--years` caps the run at that many years; `--until-death`
wins if both are given.

With `--generations <n>` (n at least 1) the CLI SHALL run `n` creatures on
one farm: each creature runs to death, and every creature but the last is
succeeded by the named disposition policy (default `coach-then-combine`),
which names the line's own keyword. `--years` and `--until-death` are
ignored in that case. At each succession it SHALL print one line naming the
new generation index, the legacy chosen, the successor's keyword and breed,
whether it is an offspring, its starting stat total, and the roster length.
The summary SHALL then be printed once per generation, with ages measured
from that creature's arrival, and be followed by one line per generation
listing generation index, peak rank, age of peak rank, and final stat total.
`--json` prints the same data as a single JSON document, with an `origin`
object, and a `generations` array (each entry carrying its own `origin`)
when `--generations` is given. Exit code is 0 on success and non-zero on an
unknown policy, an unknown disposition, or an invalid argument. `--keyword`
accepts any string, the empty string included.

#### Scenario: Balanced run to death
- **WHEN** `pnpm sim --seed 42 --policy balanced --until-death` runs
- **THEN** it exits 0, the origin line names the reference keyword, the last printed month has `lifespan` 0, and the summary matches the harness's per-run metrics for seed 42 under `balanced`, promotion months included

#### Scenario: The keyword is the creature
- **WHEN** `pnpm sim --seed 42 --policy balanced --keyword <s> --until-death` runs for two keywords whose readings differ
- **THEN** each origin line equals `consultShrine` of its keyword, the two origin lines differ, and every later line follows from its own origin under the same seed

#### Scenario: Tournament month is visible
- **WHEN** a month's regimen is `compete`
- **THEN** that line shows the tournament result and rounds won, and the next line's rank and money reflect the outcome

#### Scenario: Three generations
- **WHEN** `pnpm sim --seed 42 --policy balanced --disposition coach-then-combine --generations 3` runs
- **THEN** it exits 0, prints exactly two succession lines, the first naming legacy `coach` and the second legacy `offspring`, both naming the reference keyword, prints three per-generation summaries, and the generation 2 peak rank and its age match the harness's chained record for seed 42

#### Scenario: Unknown policy
- **WHEN** `--policy nope` is passed
- **THEN** it prints the available policies and exits non-zero

#### Scenario: Unknown disposition
- **WHEN** `--disposition nope` is passed
- **THEN** it prints the available dispositions and exits non-zero

#### Scenario: Same seed, same output
- **WHEN** the same command runs twice, with or without `--generations` or `--keyword`
- **THEN** stdout is byte-identical
