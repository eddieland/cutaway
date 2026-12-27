# balance-harness Specification

## Purpose
Monte Carlo over scripted policies, producing a committed snapshot and
asserting on distributions. This is the scoreboard every later tuning
change is judged against, and the home of the design assertion that
training and resting are a real trade-off.

## Requirements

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

### Requirement: Design assertion, train-heavy vs rest-heavy
Let `L_p` be the lifetime distribution, `R_p` the peak-rank distribution,
and `S_p` the final-stat-total distribution under policy `p`. Let `δ(A, B)`
be Cliff's delta, `P(a > b) − P(a < b)` over all pairs, in thousandths. The
harness SHALL assert all of:

- `δ(L_train-heavy, L_rest-heavy) ≤ −τ`: train-heavy lives meaningfully shorter.
- `δ(R_train-heavy, R_rest-heavy) ≥ +τ`: train-heavy climbs meaningfully higher. This is the primary measure.
- `δ(S_train-heavy, S_rest-heavy) ≥ +τ`: train-heavy ends meaningfully stronger. Secondary.

`τ` is the "Train/rest trade-off effect size" row in the docs/balance.md balance
targets table, mirrored in `src/harness/targets.ts`; the value is 0.33.
Together these assert that the two policies differ on both axes and that
neither dominates when scored on rank. If rest-heavy both lives longer and
climbs higher, or train-heavy does, the harness exits non-zero.

#### Scenario: Rest-heavy dominates
- **WHEN** rest-heavy has both a longer lifetime and a higher peak rank than train-heavy at effect size τ
- **THEN** the peak-rank assertion fails and the harness exits non-zero, whatever the stat-total delta says

#### Scenario: Policies are indistinguishable
- **WHEN** the peak-rank delta is inside `(−τ, +τ)`
- **THEN** the peak-rank assertion fails and the harness exits non-zero

#### Scenario: Trade-off holds
- **WHEN** train-heavy is shorter-lived and climbs higher, each at effect size τ or more
- **THEN** the lifetime and peak-rank assertions pass

### Requirement: Harness runs in CI
`pnpm harness` SHALL run in CI after `pnpm test`, and CI SHALL fail if
`snapshots/` differs from the committed tree afterward.

#### Scenario: Stale snapshot
- **WHEN** a tuning change is pushed without a regenerated snapshot
- **THEN** the CI harness step fails on a dirty working tree

### Requirement: Design assertion, rank progression under balanced
Let `a` be the fraction of `balanced` runs whose peak rank is `A`, in
thousandths. The harness SHALL assert `RANK_A_MIN ≤ a ≤ RANK_A_MAX`, where
both bounds are the "Fraction of balanced runs reaching rank A" row in the
docs/balance.md balance targets table, mirrored in `src/harness/targets.ts`. The
proposed range is 0.05 to 0.40.

#### Scenario: Ladder is unreachable
- **WHEN** fewer than `RANK_A_MIN` of balanced runs reach rank `A`
- **THEN** the assertion fails and the harness exits non-zero

#### Scenario: Ladder is guaranteed
- **WHEN** more than `RANK_A_MAX` of balanced runs reach rank `A`
- **THEN** the assertion fails and the harness exits non-zero

### Requirement: Invariant assertion, money is bounded
For every run under every policy, the harness SHALL assert
`finalMoney ≤ money.initial + lifetimeMonths × money.boundPerMonth`. This
is AGENTS.md invariant 4 and its curve; the assertion reports the largest
observed `finalMoney − lifetimeMonths × money.boundPerMonth` against
`money.initial`.

#### Scenario: Bound holds
- **WHEN** the harness runs the committed content
- **THEN** the money-bound assertion passes for every policy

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

### Requirement: Harness modes
`pnpm harness` SHALL accept `--mode single | chained | sweep | character | breeds | all` (default
`all`), `--runs` for single mode (default 5000), `--chain-runs` (default
2000), `--generations` (default 9), `--keywords` (default 100),
`--keyword-runs` (default 40), `--habit-runs` (default 100), and `--hash-samples` (default 100000). Mode
`all` SHALL run each mode in a process of its own, at the same time. It SHALL write all five snapshot files and exit non-zero if any assertion
in any of them fails. `--keyword <s>` SHALL override the reference keyword
for single and chained modes and, like `--policy <name>`, SHALL make the run
a subset run that prints its summaries and writes no snapshot, so a committed
snapshot is always the reference keyword's.

#### Scenario: Both snapshots in one run
- **WHEN** `pnpm harness` runs with no arguments
- **THEN** `snapshots/raising-loop.json` and `snapshots/generations/chained-runs.json` are both written, as before, and the exit code reflects their assertions together with the sweep's

#### Scenario: All snapshots in one run
- **WHEN** `pnpm harness` runs with no arguments
- **THEN** `snapshots/shrine/keyword-sweep.json` is written alongside the others and the exit code is 0 iff every assertion in all five passed

#### Scenario: Single mode leaves the chained snapshot alone
- **WHEN** `pnpm harness --mode single` runs
- **THEN** neither `snapshots/generations/chained-runs.json` nor `snapshots/shrine/keyword-sweep.json` is written

#### Scenario: The character mode writes its own file
- **WHEN** `pnpm harness --mode character` runs
- **THEN** `snapshots/character/character.json` is written and no other snapshot changes

#### Scenario: A different keyword writes nothing
- **WHEN** `pnpm harness --mode single --keyword <s>` runs
- **THEN** summaries for that keyword are printed and no file under `snapshots/` changes

### Requirement: Design assertion, the ratchet climbs
Let `C_g` be the climb-order distribution and `S_g` the final-stat-total
distribution of generation `g` under `coach-then-combine`. Let `τ` be the
"Run N+1 speedup over run N" effect size in the docs/balance.md balance targets
table (0.33) and `λ` the "Ratchet minimum lead" (25 stat points), both
mirrored in `src/harness/targets.ts`. For every `g` in `[1, G)` where `G`
is the "Ratchet generations" row (6), the harness SHALL assert:

- primary: `δ(C_g, C_{g−1}) ≥ +τ`, unless the share of generation `g−1`
  creatures that held rank `A` at their perfect-climb age is at least the
  "Ratchet ceiling share" row (0.67, which is 1 less the effect size), in which case `δ(C_g, C_{g−1}) ≥ 0`
  suffices (the climb has hit the calendar's floor and can only hold);
- secondary: `δ(S_g, S_{g−1}) ≥ +τ` and `p50(S_g) − p50(S_{g−1}) ≥ λ`.

`observed` for each is the worst generation's value.

#### Scenario: Ratchet climbs
- **WHEN** every generation from 1 to `G − 1` out-climbs the one before at effect size `τ`, or holds at the calendar floor
- **THEN** the primary assertion passes

#### Scenario: A flat generation fails
- **WHEN** some generation `g < G` climbs no better than `g − 1` (delta inside `(−τ, +τ)`) and generation `g − 1` is below the ceiling share
- **THEN** the primary assertion fails, reports `g`'s delta as `observed`, and the harness exits non-zero

#### Scenario: Ceiling clause
- **WHEN** at least the ceiling share of generation `g − 1` held rank `A` at the perfect-climb age and generation `g` neither improves nor regresses
- **THEN** the primary assertion passes for `g`

#### Scenario: Consistent but tiny gains fail the secondary
- **WHEN** `δ(S_g, S_{g−1}) ≥ τ` but the `p50` difference is below `λ`
- **THEN** the secondary assertion fails

### Requirement: Design assertion, the ratchet decelerates
Let `M_g = p50(S_g)` for a disposition, `h = floor((generations − 1) / 2)`,
`early = M_h − M_0`, and `late = M_{2h} − M_h`. Let `ρ` be the "Ratchet
decay, second half over first half" row (0.5), `ε` the "Ratchet slack" row
(10 stat points), and `κ` the "Ratchet cap-hit fraction" row (0.05). For
each of `always-coach`, `always-combine`, and `coach-then-combine` the
harness SHALL assert:

- no regression: `M_g − M_{g−1} ≥ −ε` for every `g` in `[1, generations)`;
- deceleration: `late ≤ ρ × early + ε`;
- under the cap: the share of creatures with any stat at `stats.cap` is at
  most `κ` in every generation.

The target shape is a monotone approach to a ceiling in which the second
half of the chain earns at most half of what the first half did. The
cap-hit bound is what makes the deceleration assertion meaningful: a curve
that is flat because `stats.cap` clipped it has not decelerated, it has
been clamped.

#### Scenario: Geometric approach passes
- **WHEN** a disposition's medians rise by amounts that at least halve across the two halves of the chain and no generation pins a stat at the cap
- **THEN** all three assertions pass

#### Scenario: Compounding fails
- **WHEN** the second half of the chain gains more than `ρ × early + ε`
- **THEN** the deceleration assertion fails and the harness exits non-zero

#### Scenario: Clamped is not decelerated
- **WHEN** the second half is flat but more than `κ` of the last generation's creatures have a stat at `stats.cap`
- **THEN** the under-the-cap assertion fails and the harness exits non-zero

#### Scenario: Regression fails
- **WHEN** some generation's median final stat total is more than `ε` below the previous generation's
- **THEN** the no-regression assertion fails

### Requirement: Design assertion, no dominant disposition
Let `S_g(P)` be the final-stat-total distribution of generation `g` under
disposition `P`, `δ_g = δ(S_g(always-coach), S_g(always-combine))`, and
`d_g = p50(S_g(always-coach)) − p50(S_g(always-combine))`. The harness
SHALL assert:

- coaching leads somewhere: there is a `g` in `[1, generations)` with
  `δ_g ≥ +τ` and `d_g ≥ λ`;
- combining leads somewhere: there is a `g` in `[1, generations)` with
  `δ_g ≤ −τ` and `d_g ≤ −λ`;
- both beat either: at `g = generations − 1`, `coach-then-combine` leads
  `always-coach` and leads `always-combine`, each with delta at least `+τ`
  and `p50` lead at least `λ`.

The same comparisons on the climb order SHALL be reported in the snapshot
and not asserted.

#### Scenario: Both options are live
- **WHEN** coaching leads at an early generation and combining leads at a later one, each by `τ` and `λ`, and the mixed disposition ends ahead of both
- **THEN** all three assertions pass

#### Scenario: One option dominates
- **WHEN** `always-combine` leads or ties `always-coach` at every generation
- **THEN** the coaching-leads-somewhere assertion fails and the harness exits non-zero

#### Scenario: Mixing does not help
- **WHEN** `coach-then-combine` ends within `λ` of `always-combine`
- **THEN** the both-beat-either assertion fails

### Requirement: Control is flat
Under `no-ratchet` the harness SHALL assert `|p50(S_g) − p50(S_0)| ≤ ε`
for every `g`, and report `δ(C_g, C_0)` on the climb order. A drifting
control means generation index alone changes outcomes (for example a
calendar phase shift when lifetimes stop dividing the year), and every
other chained assertion is confounded until it is explained.

#### Scenario: Control holds
- **WHEN** every `no-ratchet` generation's median final stat total is within `ε` of generation 0's
- **THEN** the assertion passes

#### Scenario: Control drifts
- **WHEN** some `no-ratchet` generation's median differs from generation 0's by more than `ε`
- **THEN** the assertion fails and the harness exits non-zero

### Requirement: Invariant assertion, money is bounded over chained runs
For every creature in every chained farm, the harness SHALL assert
`money at death ≤ money.initial + farmMonthAtDeath × money.boundPerMonth`,
reporting the largest observed overrun against `money.initial`, as the
single-lifecycle assertion does. The purse resets at every succession, so the
bound is slack across generations; it is asserted anyway, because the invariant
is about what the reducer can reach and not about what the ratchet does.

#### Scenario: Bound holds across generations
- **WHEN** chained mode runs the committed content
- **THEN** the money-bound assertion passes for every disposition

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
- the **hash sample**: `hashSamples` distinct keywords (default 100000), length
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

It SHALL also run the **access experiment**: for each breed `b`, and for `b`
and each of the four breeds after it in content order as `a` (around the end of
the list, and each breed once), the **centre reading** of `b` (`readOrigin` with every offset lane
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

#### Scenario: Access cells cover each breed and its neighbours
- **WHEN** the sweep snapshot is written for `k` breeds
- **THEN** the `access` block holds exactly `k × min(k, 5)` cells, and one cell of each breed is the breed's own centre reading under its own access

### Requirement: Design assertion, breeds are uniform
For `k` breeds and breed counts `O_i` over a sample of `N` keywords, let
`X = Σ_i (k × O_i − N)² / (k × N)`, the chi-square statistic, reported as
`floor(1000 × X)`. The harness SHALL assert `X ≤ χ²_{k−1}(1 − α)` for the
hash sample and for the short sample, where `α` is the "Shrine breed
uniformity" row in the docs/balance.md balance targets table (0.01), mirrored in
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

### Requirement: Design assertion, no dominant technique class
For each sampled keyword, the stance policies are compared on the climb order
over paired seeds. The keyword's best stance is *decided* when the best
stance policy beats the runner-up at `δ ≥ τ`, with `τ` the "Shrine effect
size" row (0.33); ties on the climb order break on final stat total, then
on canonical class order. For each class `c`, let `l_c` be the share, in
thousandths, of *all* sampled keywords whose decided best stance is `c`. The
harness SHALL assert `min_c l_c ≥ λ`, where `λ` is the "Technique class
liveness" row in the docs/balance.md balance targets table (0.1), mirrored in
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
`s_b = max_{a ≠ b} |δ(C_{b,b}, C_{b,a})|` in thousandths. Each access cell SHALL run on five times the
keyword seeds, because a minimum over a few breeds has no population to average
over. The harness SHALL
assert `min_b s_b ≥ τ_a`, where `τ_a` is the "Technique access effect size"
row in the docs/balance.md balance targets table (0.33), mirrored in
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

### Requirement: Design assertion, each breed is best at something
The breeds mode SHALL raise the centre reading of every breed under each focus
policy, each stance policy, and `balanced`, over `--breed-runs` paired seeds. It
SHALL hold one mean per breed for each of these measures: the climb order under
each focus and stance policy, the largest mean of each stat at death over the
focus policies, the lowest stat at death under `balanced`, and the lifespan. A
breed leads a measure when its mean is ahead of the second by the "Breed lead"
row in the docs/balance.md balance targets table. The harness SHALL assert that
every breed leads at least one measure, and that no breed leads more than the
"Breed sweep" share of them.

#### Scenario: A breed that is best at nothing fails
- **WHEN** one breed leads no measure
- **THEN** `every-breed-is-best-at-something` fails and the harness exits non-zero

#### Scenario: A tie has no leader
- **WHEN** the first two breeds of a measure are closer than the "Breed lead" row
- **THEN** no breed leads that measure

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

### Requirement: Design assertions, character
The character mode SHALL read every row as Cliff's delta on the climb order,
over three times the sweep's sampled keywords and paired seeds. It SHALL choose each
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

The thresholds SHALL be rows of the docs/balance.md balance targets table, mirrored
in `src/harness/targets.ts`.

#### Scenario: One answer for everybody fails
- **WHEN** praise is never worse than silence for any sampled keyword
- **THEN** the first assertion fails with `observed` 0, and the harness exits non-zero

#### Scenario: A habit with one side fails
- **WHEN** some habit's worst cell is above the negative effect size
- **THEN** the last assertion fails
