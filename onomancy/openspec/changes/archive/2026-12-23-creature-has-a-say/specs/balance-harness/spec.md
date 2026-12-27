## MODIFIED Requirements

### Requirement: Harness modes
`pnpm harness` SHALL accept `--mode single | chained | sweep | character | all` (default
`all`), `--runs` for single mode (default 5000), `--chain-runs` (default
2000), `--generations` (default 9), `--keywords` (default 100),
`--keyword-runs` (default 40), `--habit-runs` (default 100), and `--hash-samples` (default 100000). Mode
`all` SHALL write all four snapshot files and exit non-zero if any assertion
in any of them fails. `--keyword <s>` SHALL override the reference keyword
for single and chained modes and, like `--policy <name>`, SHALL make the run
a subset run that prints its summaries and writes no snapshot, so a committed
snapshot is always the reference keyword's.

#### Scenario: Both snapshots in one run
- **WHEN** `pnpm harness` runs with no arguments
- **THEN** `snapshots/raising-loop.json` and `snapshots/generations/chained-runs.json` are both written, as before, and the exit code reflects their assertions together with the sweep's

#### Scenario: All three snapshots in one run
- **WHEN** `pnpm harness` runs with no arguments
- **THEN** `snapshots/shrine/keyword-sweep.json` is written alongside the others and the exit code is 0 iff every assertion in all four passed

#### Scenario: Single mode leaves the chained snapshot alone
- **WHEN** `pnpm harness --mode single` runs
- **THEN** neither `snapshots/generations/chained-runs.json` nor `snapshots/shrine/keyword-sweep.json` is written

#### Scenario: The character mode writes its own file
- **WHEN** `pnpm harness --mode character` runs
- **THEN** `snapshots/character/character.json` is written and no other snapshot changes

#### Scenario: A different keyword writes nothing
- **WHEN** `pnpm harness --mode single --keyword <s>` runs
- **THEN** summaries for that keyword are printed and no file under `snapshots/` changes

### Requirement: Design assertion, technique access differentiates breeds
For each stats breed `b` and access breed `a`, let `C_{b,a}` be the
climb-order distribution of the access cell `(b, a)` under its best stance:
the decided best stance when one exists, otherwise the first stance in the
tie-broken order of the previous requirement. Let
`s_b = max_{a ≠ b} |δ(C_{b,b}, C_{b,a})|` in thousandths. Each access cell SHALL run on five times the
keyword seeds, because a minimum over three breeds has no population to average
over. The harness SHALL
assert `min_b s_b ≥ τ_a`, where `τ_a` is the "Technique access effect size"
row in the AGENTS.md balance targets table (0.33), mirrored in
`src/harness/targets.ts`. `observed` is the minimum and the snapshot names
the breed that produced it. The claim is that no breed's technique list is a
costume: for every breed, holding its stats still and handing it another
breed's list changes how far it climbs.

#### Scenario: Every list matters
- **WHEN** for every breed some other breed's access moves the climb order of its centre reading at `τ_a`
- **THEN** the assertion passes

#### Scenario: A list that changes nothing fails
- **WHEN** some breed's centre reading climbs the same, at `τ_a`, under every other breed's access as under its own
- **THEN** the assertion fails, `observed` is that breed's `s_b`, and the harness exits non-zero

#### Scenario: Stats are held still
- **WHEN** the cells `(b, b)` and `(b, a)` are compared
- **THEN** every state they were seated from differs only in `origin.breed`, `weight`, and `techniques`

## ADDED Requirements

### Requirement: Design assertions, character
The character mode SHALL read every row as Cliff's delta on the climb order,
over the sweep's sampled keywords and paired seeds. It SHALL choose each
keyword's best drill on seeds that no comparison uses. It SHALL assert that:

- each blanket answer (silence, praise, scolding) beats each other one for at
  least the asserted share of keywords;
- a player who answers toward a training plan beats one who answers at random
  for at least the asserted share, and loses for at most the asserted share;
- a player who gives half of the rests to pastimes beats `balanced` for at least
  the asserted share, and its median delta is at most the effect size;
- a player who gives all training to pastimes loses to `balanced` by the effect
  size at the median;
- every habit at full strength helps and harms by the effect size in at least
  one cell each, over every breed's centre and six training plans.

The thresholds SHALL be rows of the AGENTS.md balance targets table, mirrored
in `src/harness/targets.ts`.

#### Scenario: One answer for everybody fails
- **WHEN** praise is never worse than silence for any sampled keyword
- **THEN** the first assertion fails with `observed` 0, and the harness exits non-zero

#### Scenario: A habit with one side fails
- **WHEN** some habit's worst cell is above the negative effect size
- **THEN** the last assertion fails
