## MODIFIED Requirements

### Requirement: Policies are pure and deterministic
A policy SHALL be a pure function `(state, content) -> Action` that never
reads the RNG. Three policies SHALL exist: `train-heavy`, `rest-heavy`, and
`balanced`. Each month, while the regimen slot is free, a policy SHALL
enter the first tournament in content order whose rank equals the
creature's rank and which is applicable this month, in stance `strike`, the
innate class and the one a creature that learned nothing fights in anyway;
otherwise it emits its regimen action. It then emits one `feed`, then
`advance_month`, every month, until death. Policies differ only in the
train/rest cadence: `train-heavy` rests 1 month in 4, `rest-heavy` trains
1 month in 4, `balanced` alternates. The cadence counts only non-tournament
months. All train at `normal` intensity, rotate through drills in content
order, and feed the first food in content order. Policies never enter a
tournament below their rank.

#### Scenario: Policy output is a function of state
- **WHEN** a policy is called twice with deeply equal states
- **THEN** it returns deeply equal actions

#### Scenario: Policy never emits an invalid action
- **WHEN** a policy drives a lifecycle from any seed
- **THEN** no emitted action is the identity under `reduce` while the creature is alive

#### Scenario: Tournament month
- **WHEN** a tournament at the creature's rank falls on this month and the creature can pay
- **THEN** every policy emits `enter_tournament` for it in stance `strike` instead of `train` or `rest`

### Requirement: Snapshot format
The harness SHALL write `snapshots/raising-loop.json` containing: `version`,
`seed`, `runs`, `keyword`, `shrineVersion`, `tuningVersion`, and per policy
a summary (`count`, `min`, `p05`, `p25`, `p50`, `p75`, `p95`, `max`,
`meanMilli`, all integers) of `lifetimeMonths`, `peakRank`, `finalMoney`,
`finalStatTotal`, and `techniquesKnown` (the number of techniques known at
death), plus a `promotion` block with one entry per rank above `E` holding
the summary of first-reached months over the runs that reached it (`count`
is the number of such runs) or `null` if none did, plus a `learned` block
with one entry per technique in content order holding the share, in
thousandths, of runs that knew it at death. It SHALL also contain the
pairwise comparisons named in the design assertions and an `assertions`
array with `id`, `passed`, `observed`, and `threshold` for every assertion.
Keys SHALL be emitted in a stable order. The snapshot SHALL be written even
when an assertion fails.

#### Scenario: Snapshot written on assertion failure
- **WHEN** an assertion fails
- **THEN** the snapshot file is still written, the failing entry has `passed: false`, and the process exits non-zero

#### Scenario: Unreached rank is null
- **WHEN** no run under a policy reaches rank `A`
- **THEN** that policy's `promotion.A` is `null`

#### Scenario: Header names the creature
- **WHEN** the snapshot is written
- **THEN** its `keyword` is the reference keyword and its `shrineVersion` is `SHRINE_VERSION`

#### Scenario: Innate techniques are always known
- **WHEN** the snapshot is written
- **THEN** every innate technique listing the reference creature's breed has a `learned` share of exactly 1000 under every policy, and every technique that does not list that breed has 0

### Requirement: Chained snapshot format
Chained mode SHALL write `snapshots/generations/chained-runs.json`
containing: `version`, `seed`, `chainRuns`, `generations`, `raisingPolicy`,
`keyword`, `shrineVersion`, `tuningVersion`; per disposition a `generations`
array with one entry per generation index holding summaries (`count`, `min`,
`p05`, `p25`, `p50`, `p75`, `p95`, `max`, `meanMilli`, all integers) of
`lifetimeMonths`, `peakRank`, `monthsToPeak`, `finalStatTotal`, `finalMoney`,
`coachesAtArrival`, and `techniquesKnown` (at death), a `promotion` block of
per-rank age summaries or `null`, and the thousandths `offspring`, `capHit`,
and `perfectClimb`; per disposition an `increments` array with one entry per
generation above 0 holding the Cliff's delta of that generation against the
previous one on the climb order and on final stat total, and the difference
of `p50` final stat totals; a `comparisons` block holding, per generation,
the Cliff's delta and `p50` difference of `always-coach` against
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

#### Scenario: Techniques are read per generation
- **WHEN** the chained snapshot is written
- **THEN** every generation entry carries a `techniquesKnown` summary whose `min` is at least the number of innate techniques for the reference creature's breed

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

For each keyword in the sweep sample and each of the ten sweep policies
(`balanced`, `train-heavy`, `rest-heavy`, one focus policy per drill, and
one stance policy per technique class) it SHALL run `keywordRuns`
lifecycles (default 40) on seeds `seed + i` for `i` in `[0, keywordRuns)`,
the same seed set for every keyword and policy, and record per lifecycle the
peak rank, the climb order (per the chained snapshot format, with the
calendar's floor computed for arrival month 0), the final stat total, and
the number of techniques known at death. For each breed it SHALL also run
the **floor corner** and the **ceiling corner**: `readOrigin` with every
offset lane at 0 (floor) or at `LANE_MAX` (ceiling) and the breed lane set to
that breed, under `balanced`, on the same seeds.

It SHALL also run the **access experiment**: for each ordered pair of breeds
`(b, a)`, the **centre reading** of `b` (`readOrigin` with every offset lane
at the midpoint `(LANE_MAX + 1) / 2`, which maps to offset 0 on every axis,
and the breed lane set to `b`) with its `breed` replaced by `a`, so that the
creature has `b`'s stats, affinities, and lifespan and `a`'s technique
access, under each stance policy, on the same seeds. The harness assembles
these states from plain data as it does the corners; no sim entry point
seats one.

#### Scenario: Sweep snapshot is reproducible
- **WHEN** sweep mode is run twice with the same arguments, content, and tuning
- **THEN** the two snapshot files are byte-identical, keyword samples included

#### Scenario: Samples are what they say
- **WHEN** the samples are generated
- **THEN** the sweep sample has `keywords` distinct entries within its alphabet and length range, the short sample has exactly 702 entries, and the hash sample contains at least one keyword with a code point above U+FFFF

#### Scenario: Seeds are paired
- **WHEN** two keywords, two policies, or two access cells are compared
- **THEN** the compared distributions were produced on identical seed sets

#### Scenario: The floor corner is the weakest reading
- **WHEN** a breed's floor corner is read
- **THEN** every base stat is `breed.baseStats[s] − shrine.base.spread`, every affinity is `breed.affinity[s] − shrine.affinity.spread`, and its lifespan is `breed.lifespanMonths − shrine.lifespan.spread`

#### Scenario: The centre reading is the breed
- **WHEN** a breed's centre reading is read
- **THEN** its base equals `breed.baseStats`, its affinity equals `breed.affinity`, and its lifespan equals `breed.lifespanMonths`, for any positive spreads

#### Scenario: An access cell swaps only the list
- **WHEN** the cell `(b, a)` is seated
- **THEN** its creature's stats, affinity, and lifespan are `b`'s centre reading's, its `origin.breed` is `a`, and its `techniques` are the innate techniques listing `a`

### Requirement: Keyword-sweep snapshot format
Sweep mode SHALL write `snapshots/shrine/keyword-sweep.json` containing:
`version`, `seed`, `keywords`, `keywordRuns`, `hashSamples`,
`shrineVersion`, `tuningVersion`; a `uniformity` block with, for the hash
sample and the short sample, the sample size, the count per breed, and
`chiSquareMilli`; an `origins` block with summaries over the sweep sample of
base total, affinity total, and lifespan, and the count per breed; a
`keywordRows` array with one entry per sampled keyword, in sample order,
holding the keyword, its breed, lifespan, base total, affinity total, its
floor share under `balanced`, the `p50` climb order and `p50` peak rank under
`balanced`, the `p50` techniques known at death under `balanced`, its best
cadence or `null`, its best drill or `null`, and its best stance or `null`;
a `corners` block with, per breed, the floor and ceiling origins and their
floor share and `p50` climb order; a `spread` block with the pair share, the
noise floor, and a summary of `p50` climb order across keywords; a `play`
block with the decided share, the histogram of best, the modal best, and the
contrarian share, once each for drill, for cadence, and for stance; an
`access` block with, per stats breed `b` and per access breed `a`, the cell's
best stance or `null`, its `p50` climb order, and the share of its runs that
knew a non-innate technique at death, and per stats breed the largest
absolute Cliff's delta of any other breed's access against its own; and an
`assertions` array with `id`, `passed`, `observed`, and `threshold` for
every assertion below. Keys SHALL be emitted in a stable order. The file
SHALL be written even when an assertion fails.

#### Scenario: Snapshot written on assertion failure
- **WHEN** a sweep assertion fails
- **THEN** the file is still written, the failing entry has `passed: false`, and the process exits non-zero

#### Scenario: Keyword rows are stable
- **WHEN** only tuning or technique content changes between two sweeps
- **THEN** the `keywordRows` array has the same keywords in the same order and only their numbers differ

#### Scenario: Access cells cover every pair
- **WHEN** the sweep snapshot is written for `k` breeds
- **THEN** the `access` block holds exactly `k × k` cells, and the diagonal cell of each breed is the breed's own centre reading under its own access

## ADDED Requirements

### Requirement: Design assertion, no dominant technique class
For each sampled keyword, the stance policies are compared on the climb order
over paired seeds. The keyword's best stance is *decided* when the best
stance policy beats the runner-up at `δ ≥ τ`, with `τ` the "Shrine effect
size" row (0.33); ties on the climb order break on final stat total, then
on canonical class order. For each class `c`, let `l_c` be the share, in
thousandths, of *all* sampled keywords whose decided best stance is `c`. The
harness SHALL assert `min_c l_c ≥ λ`, where `λ` is the "Technique class
liveness" row in the AGENTS.md balance targets table (0.1), mirrored in
`src/harness/targets.ts`. `observed` is the minimum share and the snapshot
names the class that produced it. Undecided keywords count against every
class and for none.

#### Scenario: Every class is live
- **WHEN** each of the three classes is the decided best stance for at least `λ` of sampled keywords
- **THEN** the assertion passes

#### Scenario: One class sweeps
- **WHEN** some class is the decided best stance for fewer than `λ` of sampled keywords, including when a single class is best for every decided keyword
- **THEN** the assertion fails, `observed` is that class's share, and the harness exits non-zero

#### Scenario: Noise is not liveness
- **WHEN** no keyword's best stance is decided at `τ`
- **THEN** every `l_c` is 0 and the assertion fails, however the undecided argmaxes are distributed

### Requirement: Design assertion, technique access differentiates breeds
For each stats breed `b` and access breed `a`, let `C_{b,a}` be the
climb-order distribution of the access cell `(b, a)` under its best stance:
the decided best stance when one exists, otherwise the first stance in the
tie-broken order of the previous requirement. Let
`s_b = max_{a ≠ b} |δ(C_{b,b}, C_{b,a})|` in thousandths. The harness SHALL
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

### Requirement: Technique-free content is the old game
With `techniques.json` reduced to a single innate technique of `power`
`scale`, `accuracy` 0, and `tempo` `scale` listing every breed, and every
opponent's `techniques` reduced to that one id, every block of every
snapshot that existed before this change SHALL be identical to the file
committed before it, apart from the header versions and the blocks this
change adds. This is the proof that techniques changed nothing about the
game a creature that learned nothing plays.

#### Scenario: Snapshots do not move without techniques
- **WHEN** `pnpm harness` runs on that reduced content, before the shipped techniques are committed
- **THEN** every pre-existing summary, comparison, promotion block, and assertion result in `raising-loop.json`, `generations/chained-runs.json`, and `shrine/keyword-sweep.json` equals the committed one number for number
