## ADDED Requirements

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

Every disposition names the default breed. A chained policy SHALL be the
composition of a raising policy (one of the three existing ones, applied
while the creature is alive) with a disposition policy (applied when it is
dead), and SHALL itself satisfy the `Policy` type. Chained policies never
read the RNG and never remember anything the state does not already say.

#### Scenario: Disposition output is a function of state
- **WHEN** a disposition policy is called twice with deeply equal dead states
- **THEN** it returns deeply equal `succeed` actions

#### Scenario: Chained policy never stalls
- **WHEN** a chained policy drives a farm through `generations` creatures from any seed
- **THEN** no emitted action is the identity under `reduce`, and the raising policy is never consulted while the creature is dead

#### Scenario: Always-coach replaces the weakest
- **WHEN** the roster is full and `always-coach` is consulted
- **THEN** its `replace` index names the entry with the lowest summed contribution, lowest index on a tie

### Requirement: Chained runs are seeded and paired
In chained mode the harness SHALL run `chainRuns` farms (default 2000)
per disposition policy, each farm driving `generations` creatures (default
9) under the `balanced` raising policy, using seeds `seed + i` for `i` in
`[0, chainRuns)`, the same seed set for every disposition, on the default
breed. A farm stops after the death of its last creature; the last creature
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

### Requirement: Chained snapshot format
Chained mode SHALL write `snapshots/generations/chained-runs.json`
containing: `version`, `seed`, `chainRuns`, `generations`, `raisingPolicy`,
`tuningVersion`; per disposition a `generations` array with one entry per
generation index holding summaries (`count`, `min`, `p05`, `p25`, `p50`,
`p75`, `p95`, `max`, `meanMilli`, all integers) of `lifetimeMonths`,
`peakRank`, `monthsToPeak`, `finalStatTotal`, `finalMoney`, and
`coachesAtArrival`, a `promotion` block of per-rank age summaries or `null`,
and the thousandths `offspring`, `capHit`, and `perfectClimb`; per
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
content, so no excess can reach across a rank boundary. Cliff's delta on the
climb order is `P(a climbs better than b) − P(a climbs worse than b)` over
all pairs, in thousandths.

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

### Requirement: Harness modes
`pnpm harness` SHALL accept `--mode single | chained | all` (default
`all`), `--runs` for single mode (default 5000), `--chain-runs` (default
2000), and `--generations` (default 9). Mode `all` SHALL write both
snapshot files and exit non-zero if any assertion in either fails. The
single-lifecycle snapshot SHALL keep its format; its `tuningVersion`
follows `tuning.json`.

#### Scenario: Both snapshots in one run
- **WHEN** `pnpm harness` runs with no arguments
- **THEN** `snapshots/raising-loop.json` and `snapshots/generations/chained-runs.json` are both written and the exit code is 0 iff every assertion in both passed

#### Scenario: Single mode leaves the chained snapshot alone
- **WHEN** `pnpm harness --mode single` runs
- **THEN** `snapshots/generations/chained-runs.json` is not written

### Requirement: Design assertion, the ratchet climbs
Let `C_g` be the climb-order distribution and `S_g` the final-stat-total
distribution of generation `g` under `coach-then-combine`. Let `τ` be the
"Run N+1 speedup over run N" effect size in the AGENTS.md balance targets
table (0.33) and `λ` the "Ratchet minimum lead" (25 stat points), both
mirrored in `src/harness/targets.ts`. For every `g` in `[1, G)` where `G`
is the "Ratchet generations" row (6), the harness SHALL assert:

- primary: `δ(C_g, C_{g−1}) ≥ +τ`, unless the share of generation `g−1`
  creatures that held rank `A` at their perfect-climb age is at least the
  "Ratchet ceiling share" row (0.9), in which case `δ(C_g, C_{g−1}) ≥ 0`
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
