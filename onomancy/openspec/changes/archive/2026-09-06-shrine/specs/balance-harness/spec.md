## MODIFIED Requirements

### Requirement: Runs are seeded and paired
The harness SHALL run `runs` lifecycles per policy (default 5000) using
seeds `seed + i` for `i` in `[0, runs)`, the same seed set for every policy,
on the reference keyword. Per lifecycle it SHALL record: lifetime in months;
peak rank as an ordinal (`E` = 0 through `A` = 4); for each rank above `E`,
the month at which the creature first held it, or none; final money; and
the final stat total (sum of six stats at death) as a secondary measure.

#### Scenario: Snapshot is reproducible
- **WHEN** the harness is run twice with the same arguments, content, and tuning
- **THEN** the two snapshot files are byte-identical

#### Scenario: Promotion month matches the CLI
- **WHEN** seed 42 under `balanced` is promoted to `D` at month `m` in the CLI output with no `--keyword`
- **THEN** the harness records `m` as that run's first month at rank `D`

#### Scenario: Every single-mode run is the reference creature
- **WHEN** single mode runs
- **THEN** every lifecycle starts from `initialState(seed + i, REFERENCE_KEYWORD, content)` and its first state's `creature.origin` equals `consultShrine(REFERENCE_KEYWORD, content)`

### Requirement: Snapshot format
The harness SHALL write `snapshots/raising-loop.json` containing: `version`,
`seed`, `runs`, `keyword`, `shrineVersion`, `tuningVersion`, and per policy
a summary (`count`, `min`, `p05`, `p25`, `p50`, `p75`, `p95`, `max`,
`meanMilli`, all integers) of `lifetimeMonths`, `peakRank`, `finalMoney`,
and `finalStatTotal`, plus a `promotion` block with one entry per rank above
`E` holding the summary of first-reached months over the runs that reached it
(`count` is the number of such runs) or `null` if none did. It SHALL also
contain the pairwise comparisons named in the design assertions and an
`assertions` array with `id`, `passed`, `observed`, and `threshold` for every
assertion. Keys SHALL be emitted in a stable order. The snapshot SHALL be
written even when an assertion fails.

#### Scenario: Snapshot written on assertion failure
- **WHEN** an assertion fails
- **THEN** the snapshot file is still written, the failing entry has `passed: false`, and the process exits non-zero

#### Scenario: Unreached rank is null
- **WHEN** no run under a policy reaches rank `A`
- **THEN** that policy's `promotion.A` is `null`

#### Scenario: Header names the creature
- **WHEN** the snapshot is written
- **THEN** its `keyword` is the reference keyword and its `shrineVersion` is `SHRINE_VERSION`

### Requirement: Disposition policies and chained policies
A disposition policy SHALL be a pure function `(state, content) -> Action`
called only when the creature is dead, returning an applicable `succeed`.
Four SHALL exist:

- `no-ratchet`: legacy `none`.
- `always-coach`: legacy `coach`; when the roster is full, `replace` names
  the coach with the lowest summed contribution across the six stats
  (lowest index on a tie).
- `always-combine`: legacy `offspring`.
- `coach-then-combine`: legacy `coach` while the roster is empty, legacy
  `offspring` thereafter.

Every disposition names the dead creature's own keyword,
`state.creature.origin.keyword`, so a line keeps one name and every
generation is the same shrine creature plus whatever the ratchet added. A
chained policy SHALL be the composition of a raising policy (one of the
three existing ones, applied while the creature is alive) with a disposition
policy (applied when it is dead), and SHALL itself satisfy the `Policy`
type. Chained policies never read the RNG and never remember anything the
state does not already say.

#### Scenario: Disposition output is a function of state
- **WHEN** a disposition policy is called twice with deeply equal dead states
- **THEN** it returns deeply equal `succeed` actions

#### Scenario: The line keeps its name
- **WHEN** any disposition succeeds a dead creature
- **THEN** the successor's `origin` deeply equals the dead creature's `origin`

#### Scenario: Chained policy never stalls
- **WHEN** a chained policy drives a farm through `generations` creatures from any seed and keyword
- **THEN** no emitted action is the identity under `reduce`, and the raising policy is never consulted while the creature is dead

#### Scenario: Always-coach replaces the weakest
- **WHEN** the roster is full and `always-coach` is consulted
- **THEN** its `replace` index names the entry with the lowest summed contribution, lowest index on a tie

### Requirement: Chained runs are seeded and paired
In chained mode the harness SHALL run `chainRuns` farms (default 2000)
per disposition policy, each farm driving `generations` creatures (default
9) under the `balanced` raising policy, using seeds `seed + i` for `i` in
`[0, chainRuns)`, the same seed set for every disposition, on the reference
keyword. A farm stops after the death of its last creature; the last creature
is not succeeded. Per creature it SHALL record, with ages measured in
months from its own arrival: lifetime; peak rank as an ordinal; for each
rank above `E`, the age at which it was first held, or none; the age at
which the peak rank was first held (0 if the creature never promoted);
final stat total; the months by which its peak rank fell short of that rank's
perfect-climb age; the farm's money at its death; whether any stat equalled
`stats.cap` at death; whether it was an offspring; the roster length at its
arrival; and whether it held rank `A` at its perfect-climb age.

The perfect-climb age for a rank and a creature arriving at farm month `m0`
SHALL be computed from the calendar alone: the age at which it would first
hold that rank if it won the first meet at its own rank in every month from
`m0` on, at most one meet per month. It is the calendar's floor on the climb,
not a tuning value, and it is 0 for the rank every creature starts at.

The floor is **not** the same number for every creature. A creature arriving
on a year boundary may reach rank `A` by age 4 where one arriving three months
out of phase cannot before age 7, and a creature whose parent died early
arrives out of phase precisely because it was strong enough to compete more.
Ages are therefore compared against each creature's own floor and never
against each other's raw values (ADR 0009).

#### Scenario: Chained snapshot is reproducible
- **WHEN** chained mode is run twice with the same arguments, content, and tuning
- **THEN** the two snapshot files are byte-identical

#### Scenario: Ages are per creature
- **WHEN** a creature arriving at farm month 72 is promoted to `D` at farm month 73
- **THEN** its recorded first age at rank `D` is 1

#### Scenario: Perfect climb follows the calendar
- **WHEN** the committed calendar has an `E` meet in month-of-year 1, a `D` meet in 2, a `C` meet in 3, and a `B` meet in 4, and a creature arrives at a farm month that is 0 modulo `calendar.monthsPerYear`
- **THEN** its perfect-climb age is 4

#### Scenario: Chained metrics match the CLI
- **WHEN** `pnpm sim --seed 42 --policy balanced --disposition coach-then-combine --generations 3` reports a peak rank and its age for generation 2
- **THEN** the harness records the same values for seed 42, generation 2, under `coach-then-combine`

#### Scenario: Every generation is the reference creature
- **WHEN** chained mode runs
- **THEN** every creature in every farm has an `origin` equal to `consultShrine(REFERENCE_KEYWORD, content)`, whatever its generation

### Requirement: Chained snapshot format
Chained mode SHALL write `snapshots/generations/chained-runs.json`
containing: `version`, `seed`, `chainRuns`, `generations`, `raisingPolicy`,
`keyword`, `shrineVersion`, `tuningVersion`; per disposition a `generations`
array with one entry per generation index holding summaries (`count`, `min`,
`p05`, `p25`, `p50`, `p75`, `p95`, `max`, `meanMilli`, all integers) of
`lifetimeMonths`, `peakRank`, `monthsToPeak`, `finalStatTotal`, `finalMoney`,
and `coachesAtArrival`, a `promotion` block of per-rank age summaries or
`null`, and the thousandths `offspring`, `capHit`, and `perfectClimb`; per
disposition an `increments` array with one entry per generation above 0
holding the Cliff's delta of that generation against the previous one on
the climb order and on final stat total, and the difference of `p50`
final stat totals; a `comparisons` block holding, per generation, the
Cliff's delta and `p50` difference of `always-coach` against
`always-combine`, of `coach-then-combine` against each of those, and of
each ratcheting disposition against `no-ratchet`, on both orders; and an
`assertions` array with `id`, `passed`, `observed`, and `threshold` for
every assertion below. Keys SHALL be emitted in a stable order. The file
SHALL be written even when an assertion fails.

The climb order ranks a creature first by peak rank, higher first, then by how
far past that rank's perfect-climb age it was first held, closer to the floor
first. It SHALL be `rank × (L + 1) − excess` with `L` the longest lifespan in
content plus `shrine.lifespan.spread`, so no excess can reach across a rank
boundary for any reading. Cliff's delta on the climb order is
`P(a climbs better than b) − P(a climbs worse than b)` over all pairs, in
thousandths.

Excess rather than raw age, because raw age scores a creature against a floor
its arrival month moved, which reads a calendar phase shift as a ratchet
regression (ADR 0009).

#### Scenario: Snapshot written on assertion failure
- **WHEN** a chained assertion fails
- **THEN** the file is still written, the failing entry has `passed: false`, and the process exits non-zero

#### Scenario: Climb order is lexicographic
- **WHEN** creature `a` peaked at `B` on its floor and creature `b` peaked at `A` twenty months past its own
- **THEN** `b` climbs better than `a`; and when both peaked at `A`, the one closer to its own floor climbs better

#### Scenario: The floor moves with the arrival month
- **WHEN** two creatures both reach rank `A` exactly at their own perfect-climb age, one arriving on a year boundary and one arriving out of phase
- **THEN** their climb orders are equal, though their raw ages differ

#### Scenario: Header names the creature
- **WHEN** the chained snapshot is written
- **THEN** its `keyword` is the reference keyword and its `shrineVersion` is `SHRINE_VERSION`

### Requirement: Harness modes
`pnpm harness` SHALL accept `--mode single | chained | sweep | all` (default
`all`), `--runs` for single mode (default 5000), `--chain-runs` (default
2000), `--generations` (default 9), `--keywords` (default 100),
`--keyword-runs` (default 40), and `--hash-samples` (default 100000). Mode
`all` SHALL write all three snapshot files and exit non-zero if any assertion
in any of them fails. `--keyword <s>` SHALL override the reference keyword
for single and chained modes and, like `--policy <name>`, SHALL make the run
a subset run that prints its summaries and writes no snapshot, so a committed
snapshot is always the reference keyword's.

#### Scenario: Both snapshots in one run
- **WHEN** `pnpm harness` runs with no arguments
- **THEN** `snapshots/raising-loop.json` and `snapshots/generations/chained-runs.json` are both written, as before, and the exit code reflects their assertions together with the sweep's

#### Scenario: All three snapshots in one run
- **WHEN** `pnpm harness` runs with no arguments
- **THEN** `snapshots/shrine/keyword-sweep.json` is written alongside the other two and the exit code is 0 iff every assertion in all three passed

#### Scenario: Single mode leaves the chained snapshot alone
- **WHEN** `pnpm harness --mode single` runs
- **THEN** neither `snapshots/generations/chained-runs.json` nor `snapshots/shrine/keyword-sweep.json` is written

#### Scenario: A different keyword writes nothing
- **WHEN** `pnpm harness --mode single --keyword <s>` runs
- **THEN** summaries for that keyword are printed and no file under `snapshots/` changes

## ADDED Requirements

### Requirement: The reference keyword
`REFERENCE_KEYWORD` SHALL be the string `reference`, defined once in
`src/harness/reference.ts` and used by single mode, chained mode, and the
CLI when `--keyword` is absent. It was fixed before the hash was written and
SHALL NOT be changed on account of what it reads to: a fixture chosen by its
outcome is a curated result, which this capability forbids.

#### Scenario: One fixture everywhere
- **WHEN** the CLI runs without `--keyword` and the harness runs single or chained mode
- **THEN** every creature they seat has `origin.keyword` equal to `reference`

### Requirement: Focus policies
`focus(drillIndex)` SHALL be a raising policy with the `balanced` cadence
(alternate train and rest over non-tournament months) that trains only the
drill at `drillIndex` in content order, at `normal` intensity, enters the
first applicable meet at its own rank as every policy does, feeds the first
food, and never remembers anything the state does not say. The sweep SHALL
build one per drill in content and name it `focus:<drillId>`. Focus policies
SHALL NOT be registered in the `policies` map, so single mode and the CLI's
policy list are unchanged.

#### Scenario: Focus trains one drill
- **WHEN** a focus policy drives a lifecycle from any seed and keyword
- **THEN** every `train` it emits names its drill, its training months alternate with rest months over the non-tournament months, and no emitted action is the identity while the creature is alive

#### Scenario: Focus is not a registered policy
- **WHEN** the policy names are listed
- **THEN** no name begins with `focus:`

### Requirement: Keyword sweep is seeded and paired
In sweep mode the harness SHALL derive three keyword samples from `seed`
with a seeded generator and no word list:

- the **sweep sample**: `keywords` distinct keywords (default 100), length
  uniform in `[1, 12]`, characters uniform over the 26 lowercase ASCII
  letters and the space, duplicates redrawn;
- the **hash sample**: `hashSamples` keywords (default 100000), length
  uniform in `[1, 16]`, characters uniform over an alphabet containing at
  least the ASCII letters of both cases, the digits, space, hyphen,
  apostrophe, a fixed set of non-ASCII letters, and at least one code point
  above U+FFFF; hashed only, never simulated;
- the **short sample**: every string of one or two lowercase ASCII letters,
  702 in all, enumerated.

For each keyword in the sweep sample and each of the seven sweep policies
(`balanced`, `train-heavy`, `rest-heavy`, and one focus policy per drill) it
SHALL run `keywordRuns` lifecycles (default 40) on seeds `seed + i` for `i`
in `[0, keywordRuns)`, the same seed set for every keyword and policy, and
record per lifecycle the peak rank and the climb order (per the chained
snapshot format, with the calendar's floor computed for arrival month 0).
For each breed it SHALL also run the **floor corner** and the **ceiling
corner**: `readOrigin` with every offset lane at 0 (floor) or at `LANE_MAX`
(ceiling) and the breed lane set to that breed, under `balanced`, on the
same seeds.

#### Scenario: Sweep snapshot is reproducible
- **WHEN** sweep mode is run twice with the same arguments, content, and tuning
- **THEN** the two snapshot files are byte-identical, keyword samples included

#### Scenario: Samples are what they say
- **WHEN** the samples are generated
- **THEN** the sweep sample has `keywords` distinct entries within its alphabet and length range, the short sample has exactly 702 entries, and the hash sample contains at least one keyword with a code point above U+FFFF

#### Scenario: Seeds are paired
- **WHEN** two keywords or two policies are compared
- **THEN** the compared distributions were produced on identical seed sets

#### Scenario: The floor corner is the weakest reading
- **WHEN** a breed's floor corner is read
- **THEN** every base stat is `breed.baseStats[s] − shrine.base.spread`, every affinity is `breed.affinity[s] − shrine.affinity.spread`, and its lifespan is `breed.lifespanMonths − shrine.lifespan.spread`

### Requirement: Keyword-sweep snapshot format
Sweep mode SHALL write `snapshots/shrine/keyword-sweep.json` containing:
`version`, `seed`, `keywords`, `keywordRuns`, `hashSamples`,
`shrineVersion`, `tuningVersion`; a `uniformity` block with, for the hash
sample and the short sample, the sample size, the count per breed, and
`chiSquareMilli`; an `origins` block with summaries over the sweep sample of
base total, affinity total, and lifespan, and the count per breed; a
`keywords` array with one entry per sampled keyword, in sample order,
holding the keyword, its breed, lifespan, base total, affinity total, its
floor share under `balanced`, the `p50` climb order and `p50` peak rank under
`balanced`, its best cadence or `null`, and its best drill or `null`; a
`corners` block with, per breed, the floor and ceiling origins and their
floor share and `p50` climb order; a `spread` block with the pair share, the
noise floor, and a summary of `p50` climb order across keywords; a `play`
block with the decided share, the histogram of best drill, the modal drill,
and the contrarian share, and the same four for cadence; and an `assertions`
array with `id`, `passed`, `observed`, and `threshold` for every assertion
below. Keys SHALL be emitted in a stable order. The file SHALL be written
even when an assertion fails.

#### Scenario: Snapshot written on assertion failure
- **WHEN** a sweep assertion fails
- **THEN** the file is still written, the failing entry has `passed: false`, and the process exits non-zero

#### Scenario: Keyword rows are stable
- **WHEN** only tuning changes between two sweeps
- **THEN** the `keywords` array has the same keywords in the same order and only their numbers differ

### Requirement: Design assertion, breeds are uniform
For `k` breeds and breed counts `O_i` over a sample of `N` keywords, let
`X = Σ_i (k × O_i − N)² / (k × N)`, the chi-square statistic, reported as
`floor(1000 × X)`. The harness SHALL assert `X ≤ χ²_{k−1}(1 − α)` for the
hash sample and for the short sample, where `α` is the "Shrine breed
uniformity" row in the AGENTS.md balance targets table (0.01), mirrored in
`src/harness/targets.ts` alongside a table of critical values for 1 to 8
degrees of freedom. `observed` is `floor(1000 × X)` and `threshold` the
critical value in thousandths.

#### Scenario: Uniform hash passes
- **WHEN** breed counts are within chance of `N / k` on both samples
- **THEN** both uniformity assertions pass

#### Scenario: Biased hash fails
- **WHEN** one breed is drawn a tenth more often than its share on the hash sample
- **THEN** the hash-sample assertion fails and the harness exits non-zero

#### Scenario: Short keywords are tested on their own
- **WHEN** the hash is uniform on random keywords and clusters one- and two-letter keywords onto one breed
- **THEN** the short-sample assertion fails and the harness exits non-zero

### Requirement: Design assertion, no dead draws
Let `f_w` be the share, in thousandths, of keyword `w`'s `balanced` runs
whose peak rank is at least the "Shrine floor rank" row (`C`), and `f_b` the
same share for breed `b`'s floor corner. The harness SHALL assert
`min_w f_w ≥ φ` over the sweep sample and `min_b f_b ≥ φ` over the breeds,
where `φ` is the "Shrine floor share" row (0.5), both mirrored in
`src/harness/targets.ts`. `observed` is the minimum share and the snapshot
names the keyword or breed that produced it.

#### Scenario: Every draw is alive
- **WHEN** every sampled keyword and every floor corner reaches the floor rank in at least `φ` of its runs
- **THEN** both assertions pass

#### Scenario: A dead draw fails
- **WHEN** some sampled keyword's creature reaches the floor rank in fewer than `φ` of its runs
- **THEN** the sample assertion fails, `observed` is that keyword's share, and the harness exits non-zero

#### Scenario: A dead corner fails
- **WHEN** some breed's floor corner reaches the floor rank in fewer than `φ` of its runs
- **THEN** the corner assertion fails and the harness exits non-zero, whatever the sample says

### Requirement: Design assertion, ceilings differ
Let `C_w` be keyword `w`'s climb-order distribution under `balanced` over
its seeds, `τ` the "Shrine effect size" row (0.33), and `δ` Cliff's delta in
thousandths. The pair share is the fraction of unordered pairs `(w1, w2)` of
sampled keywords with `|δ(C_w1, C_w2)| ≥ τ`. The harness SHALL assert
`pair share ≥ σ`, where `σ` is the "Shrine ceiling spread" row (0.25),
mirrored in `src/harness/targets.ts`. It SHALL also report, not assert, the
noise floor: the fraction of keywords whose even-seed and odd-seed halves
differ at `τ`.

#### Scenario: Ceilings differ
- **WHEN** at least `σ` of keyword pairs differ on the climb order at `τ`
- **THEN** the assertion passes

#### Scenario: Every creature climbs the same
- **WHEN** fewer than `σ` of keyword pairs differ at `τ`
- **THEN** the assertion fails, `observed` is the pair share, and the harness exits non-zero

### Requirement: Design assertion, play differs
For each sampled keyword, the focus policies are compared on the climb order
over paired seeds. The keyword's best drill is *decided* when the best
policy beats the runner-up at `δ ≥ τ`; ties on the climb order break on
final stat total, then on drill order in content. The modal drill is the
most common decided best drill (first in content order on a tie). The
contrarian share is the fraction of *all* sampled keywords whose decided best
drill exists and differs from the modal drill. The harness SHALL assert
`contrarian share ≥ κ`, where `κ` is the "Shrine contrarian share" row
(0.2), mirrored in `src/harness/targets.ts`. The same statistics over the
three cadence policies (best cadence, decided share, contrarian share) SHALL
be reported and not asserted.

#### Scenario: Play differs
- **WHEN** at least `κ` of sampled keywords have a decided best drill that is not the modal drill
- **THEN** the assertion passes

#### Scenario: One drill for everyone
- **WHEN** every decided keyword prefers the same drill
- **THEN** the assertion fails with `observed` 0 and the harness exits non-zero

#### Scenario: Noise is not diversity
- **WHEN** no keyword's best drill is decided at `τ`
- **THEN** the contrarian share is 0 and the assertion fails, however the undecided argmaxes are distributed

#### Scenario: Cadence is reported only
- **WHEN** every keyword's decided best cadence is `balanced`
- **THEN** no sweep assertion fails on that account and the `play.cadence` block records it
