## MODIFIED Requirements

### Requirement: Policies are pure and deterministic
A policy SHALL be a pure function `(state, content) -> Action` that never
reads the RNG. Three policies SHALL exist: `train-heavy`, `rest-heavy`, and
`balanced`. Each month, while the regimen slot is free, a policy SHALL
enter the first tournament in content order whose rank equals the
creature's rank and which is applicable this month; otherwise it emits its
regimen action. It then emits one `feed`, then `advance_month`, every month,
until death. Policies differ only in the train/rest cadence: `train-heavy`
rests 1 month in 4, `rest-heavy` trains 1 month in 4, `balanced` alternates.
The cadence counts only non-tournament months. All train at `normal`
intensity, rotate through drills in content order, and feed the first food
in content order. Policies never enter a tournament below their rank.

#### Scenario: Policy output is a function of state
- **WHEN** a policy is called twice with deeply equal states
- **THEN** it returns deeply equal actions

#### Scenario: Policy never emits an invalid action
- **WHEN** a policy drives a lifecycle from any seed
- **THEN** no emitted action is the identity under `reduce` while the creature is alive

#### Scenario: Tournament month
- **WHEN** a tournament at the creature's rank falls on this month and the creature can pay
- **THEN** every policy emits `enter_tournament` for it instead of `train` or `rest`

### Requirement: Runs are seeded and paired
The harness SHALL run `runs` lifecycles per policy (default 5000) using
seeds `seed + i` for `i` in `[0, runs)`, the same seed set for every policy,
on the default breed. Per lifecycle it SHALL record: lifetime in months;
peak rank as an ordinal (`E` = 0 through `A` = 4); for each rank above `E`,
the month at which the creature first held it, or none; final money; and
the final stat total (sum of six stats at death) as a secondary measure.

#### Scenario: Snapshot is reproducible
- **WHEN** the harness is run twice with the same arguments, content, and tuning
- **THEN** the two snapshot files are byte-identical

#### Scenario: Promotion month matches the CLI
- **WHEN** seed 42 under `balanced` is promoted to `D` at month `m` in the CLI output
- **THEN** the harness records `m` as that run's first month at rank `D`

### Requirement: Snapshot format
The harness SHALL write `snapshots/raising-loop.json` containing: `version`,
`seed`, `runs`, `tuningVersion`, and per policy a summary (`count`, `min`,
`p05`, `p25`, `p50`, `p75`, `p95`, `max`, `meanMilli`, all integers) of
`lifetimeMonths`, `peakRank`, `finalMoney`, and `finalStatTotal`, plus a
`promotion` block with one entry per rank above `E` holding the summary of
first-reached months over the runs that reached it (`count` is the number of
such runs) or `null` if none did. It SHALL also contain the pairwise
comparisons named in the design assertions and an `assertions` array with
`id`, `passed`, `observed`, and `threshold` for every assertion. Keys SHALL
be emitted in a stable order. The snapshot SHALL be written even when an
assertion fails.

#### Scenario: Snapshot written on assertion failure
- **WHEN** an assertion fails
- **THEN** the snapshot file is still written, the failing entry has `passed: false`, and the process exits non-zero

#### Scenario: Unreached rank is null
- **WHEN** no run under a policy reaches rank `A`
- **THEN** that policy's `promotion.A` is `null`

### Requirement: Design assertion, train-heavy vs rest-heavy
Let `L_p` be the lifetime distribution, `R_p` the peak-rank distribution,
and `S_p` the final-stat-total distribution under policy `p`. Let `δ(A, B)`
be Cliff's delta, `P(a > b) − P(a < b)` over all pairs, in thousandths. The
harness SHALL assert all of:

- `δ(L_train-heavy, L_rest-heavy) ≤ −τ`: train-heavy lives meaningfully shorter.
- `δ(R_train-heavy, R_rest-heavy) ≥ +τ`: train-heavy climbs meaningfully higher. This is the primary measure.
- `δ(S_train-heavy, S_rest-heavy) ≥ +τ`: train-heavy ends meaningfully stronger. Secondary.

`τ` is the "Train/rest trade-off effect size" row in the AGENTS.md balance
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

## ADDED Requirements

### Requirement: Design assertion, rank progression under balanced
Let `a` be the fraction of `balanced` runs whose peak rank is `A`, in
thousandths. The harness SHALL assert `RANK_A_MIN ≤ a ≤ RANK_A_MAX`, where
both bounds are the "Fraction of balanced runs reaching rank A" row in the
AGENTS.md balance targets table, mirrored in `src/harness/targets.ts`. The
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
