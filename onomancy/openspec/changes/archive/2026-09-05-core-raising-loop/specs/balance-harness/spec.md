## Purpose

Monte Carlo over scripted policies, producing a committed snapshot and
asserting on distributions. This is the scoreboard every later tuning
change is judged against, and the home of the design assertion that
training and resting are a real trade-off.

## ADDED Requirements

### Requirement: Policies are pure and deterministic
A policy SHALL be a pure function `(state, content) -> Action` that never
reads the RNG. Three policies SHALL exist: `train-heavy`, `rest-heavy`, and
`balanced`. Each emits one regimen action, then one `feed`, then
`advance_month`, every month, until death. They differ only in the
train/rest cadence: `train-heavy` rests 1 month in 4, `rest-heavy` trains
1 month in 4, `balanced` alternates. All train at `normal` intensity,
rotate through drills in content order, and feed the first food in
content order.

#### Scenario: Policy output is a function of state
- **WHEN** a policy is called twice with deeply equal states
- **THEN** it returns deeply equal actions

#### Scenario: Policy never emits an invalid action
- **WHEN** a policy drives a lifecycle from any seed
- **THEN** no emitted action is the identity under `reduce` while the creature is alive

### Requirement: Runs are seeded and paired
The harness SHALL run `runs` lifecycles per policy (default 5000) using
seeds `seed + i` for `i` in `[0, runs)`, the same seed set for every policy,
on the default breed. Per lifecycle it SHALL record lifetime in months and
the final stat total (sum of six stats at death).

#### Scenario: Snapshot is reproducible
- **WHEN** the harness is run twice with the same arguments, content, and tuning
- **THEN** the two snapshot files are byte-identical

### Requirement: Snapshot format
The harness SHALL write `snapshots/raising-loop.json` containing: `version`,
`seed`, `runs`, `tuningVersion`, and per policy a summary of each recorded
metric (`count`, `min`, `p05`, `p25`, `p50`, `p75`, `p95`, `max`, and
`meanMilli`, all integers), the pairwise comparisons named in the design
assertion, and an `assertions` array with `id`, `passed`, `observed`, and
`threshold` for every assertion. Keys SHALL be emitted in a stable order.
The snapshot SHALL be written even when an assertion fails.

#### Scenario: Snapshot written on assertion failure
- **WHEN** an assertion fails
- **THEN** the snapshot file is still written, the failing entry has `passed: false`, and the process exits non-zero

### Requirement: Design assertion, train-heavy vs rest-heavy
Let `L_p` be the lifetime distribution and `S_p` the final-stat-total
distribution under policy `p`. Let `δ(A, B)` be Cliff's delta,
`P(a > b) − P(a < b)` over all pairs, reported in thousandths. The harness
SHALL assert both of:

- `δ(L_train-heavy, L_rest-heavy) ≤ −τ`: train-heavy lives meaningfully shorter.
- `δ(S_train-heavy, S_rest-heavy) ≥ +τ`: train-heavy ends meaningfully stronger.

`τ` is the "Train/rest trade-off effect size" row in the AGENTS.md balance
targets table, mirrored in `src/harness/targets.ts`; the proposed value is
0.33 (the conventional medium effect). Together these assert that the two
policies differ on both axes and that neither dominates. If rest-heavy wins
on both, or train-heavy wins on both, the tuning is wrong and the harness
exits non-zero.

#### Scenario: Rest-heavy dominates
- **WHEN** rest-heavy has both a longer lifetime and a higher final stat total than train-heavy at effect size τ
- **THEN** the stat-total assertion fails and the harness exits non-zero

#### Scenario: Policies are indistinguishable
- **WHEN** both Cliff's deltas are inside `(−τ, +τ)`
- **THEN** both assertions fail and the harness exits non-zero

#### Scenario: Trade-off holds
- **WHEN** train-heavy is shorter-lived and stronger, each at effect size τ or more
- **THEN** both assertions pass and the harness exits zero

### Requirement: Harness runs in CI
`pnpm harness` SHALL run in CI after `pnpm test`, and CI SHALL fail if
`snapshots/` differs from the committed tree afterward.

#### Scenario: Stale snapshot
- **WHEN** a tuning change is pushed without a regenerated snapshot
- **THEN** the CI harness step fails on a dirty working tree
