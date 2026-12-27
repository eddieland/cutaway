## Context

Scaffolding only: every `src/sim` module is an empty placeholder, content
JSON is empty, the CLI and harness parse arguments and exit 1. ESLint bans
non-determinism and numeric literals in `src/sim`; dependency-cruiser
enforces the layering. `pure-rand` 8 generators are mutable (`next()`
alters the instance) and expose `getState()` / `xoroshiro128plusFromState`,
which is what makes a plain-data RNG slice possible. See proposal.md for
motivation and the four spec files for behavior.

## Goals / Non-Goals

**Goals:**

- One reducer, one content argument, integer math, RNG in state.
- The harness produces a committed snapshot and exits non-zero on the
  design assertion.
- Every modeling decision this feature forces is either stated here as a
  decision or listed under Open Questions. Nothing is decided silently.

**Non-Goals:**

- Any tuning value being "right". They are guesses.
- `worker_threads`. 15000 lifecycles of a few hundred `reduce` calls each is
  well under a few seconds single-threaded.
- A general validation or error-reporting layer for actions.

## Decisions

### D1. Actions and the state slices they touch

| Action | Payload | Writes |
| --- | --- | --- |
| `train` | `drill: DrillId`, `intensity: 'light' \| 'normal' \| 'hard'` | `creature.stats`, `creature.fatigue`, `creature.stress`, `rng`, `ledger.regimen` |
| `rest` | none | `creature.fatigue`, `creature.stress`, `ledger.regimen` |
| `feed` | `food: FoodId` | `creature.fullness`, `creature.weight`, `creature.stress`, `ledger.fed` |
| `advance_month` | none | `creature.fullness`, `creature.weight`, `creature.fatigue`, `creature.stress`, `creature.lifespan`, `month`, `ledger` |

`train` takes a drill id rather than a stat, so that "4 training options"
is content (`training.json`) and a drill can touch more than one stat. See
Open Question 1; this deviates from the `Train(stat, intensity)` in the
request.

### D2. System ownership

| Module | Owns |
| --- | --- |
| `systems/training.ts` | Gain formula, intensity scaling, breed affinity, fatigue penalty, jitter draw, stat clamp. |
| `systems/fatigue.ts` | Fatigue, stress, fullness, weight deltas for `train`, `rest`, `feed`, and the passive step of `advance_month`. Clamps. |
| `systems/aging.ts` | Lifespan decay: natural plus mistreatment terms. The only writer of `lifespan`. Only subtracts. |
| `systems/battle.ts` | `BattleEvent` and `BattleLog` types only. |
| `reduce.ts` | Applicability checks (dead, ledger, unknown ids), dispatch, fixed ordering of the `advance_month` steps. |

`reduce(state, action, content)` takes content as a third argument. The sim
never imports JSON.

### D3. The reducer is total; invalid actions are the identity

Alternatives: throw, or return `{ state, rejected }`. Throwing makes the
fast-check generators need a validity oracle and makes replay partial.
A result wrapper changes the `reduce` signature from ADR 0002. Identity keeps
replay total and property tests trivial. A separate exported
`isApplicable(state, action, content)` lets policies and the CLI avoid
emitting no-ops. See Open Question 6.

### D4. Fixed-point arithmetic

All quantities are integers. Multipliers (intensity, affinity, penalty,
jitter) are in units of `tuning.scale` (1000 = 1.0). The training gain
multiplies four scaled factors then divides by `scale^4`, so the worst-case
intermediate is roughly `gain × 1500 × 1500 × 1000 × 1200 ≈ 3e12`, far
below `2^53`. Integer division is `(a − a % b) / b`, exact for integer
operands, so no rounding-mode question arises. Percentiles use the
nearest-rank method on the sorted integer array; the mean is reported as
`floor(sum × 1000 / count)`. No floats appear in state or snapshot.

### D5. RNG

`rng.ts` wraps `xoroshiro128plus`: `seedRng(seed): RngState` and
`nextInt(rng: RngState, lo, hi): [number, RngState]` where `RngState` is
the `readonly number[]` from `getState()`. Each call rebuilds a generator
from state, draws once with `uniformInt`, and returns the new state. The
only draw in this feature is the training jitter, one per `train` action.
A run with a policy that never trains has zero variance; that is expected
and visible in the snapshot. See Open Question 7.

### D6. Month structure via a ledger

The month has one regimen slot and one feed slot, tracked in
`state.ledger`. `advance_month` clears it. An idle month (no regimen) is
legal and gets only the passive step. This keeps every month the same
length for the harness and stops a policy from training twice a month.
Alternative considered: action points per month. Rejected as speculative.

### D7. Where thresholds live

Game constants live in `tuning.json` and reach the sim as an argument.
Harness assertion thresholds are test targets, not balance constants, so
they live in the AGENTS.md balance targets table (source of truth) and are
mirrored in `src/harness/targets.ts` with a comment saying so. Policy
cadences (3:1, 1:3, 1:1) are policy definitions and live as literals in
`src/policies/*.ts`, which is outside the no-literal rule.

### D8. Cliff's delta for the design assertion

Alternatives: difference of medians with a months threshold, or a
Mann-Whitney p-value. A months threshold goes stale with every tuning
change and says nothing about stats. A p-value at n = 5000 is significant
for trivial differences. Cliff's delta is scale-free, bounded in
`[−1, 1]`, readable in a diff, and has conventional effect-size
thresholds (0.147 small, 0.33 medium, 0.474 large). Computed in
`O(n log n)` by sorting one sample and binary-searching the other.
Asserting the sign of each delta (not just magnitude) encodes the intended
direction of the trade-off, so "train-heavy lives longer and is weaker"
also fails.

### D9. Content files and schemas

One zod schema per data file in `src/content/schema/`, exported types
inferred from them, `schema/index.ts` composes them into `Content`.
`validate.ts` statically imports the four JSON files and parses them with
`.strict()` objects so unknown keys fail. Cross-references (drill gains
keyed by stat id, the CLI default breed) are checked in `validate.ts`, not
zod. `techniques.json` and `tournaments.json` stay empty and unvalidated.

Proposed `tuning.json` (guesses):

```json
{
  "version": 1,
  "scale": 1000,
  "stats": { "cap": 999 },
  "intensity": {
    "light":  { "gain": 600,  "fatigue": 500,  "stress": 500 },
    "normal": { "gain": 1000, "fatigue": 1000, "stress": 1000 },
    "hard":   { "gain": 1500, "fatigue": 1800, "stress": 1600 }
  },
  "training": { "jitter": 200 },
  "fatigue": { "cap": 100, "restRecovery": 40, "passiveRecovery": 10,
               "trainingPenaltyThreshold": 60, "trainingPenaltyMultiplier": 500 },
  "stress":  { "cap": 100, "restRecovery": 20, "passiveRecovery": 5 },
  "fullness": { "cap": 100, "initial": 60, "decayPerMonth": 30 },
  "weight":   { "cap": 999, "burnPerMonth": 2 },
  "aging": { "naturalDecayPerMonth": 1 },
  "mistreatment": {
    "fatigue":  { "threshold": 70, "decay": 1 },
    "stress":   { "threshold": 60, "decay": 1 },
    "fullness": { "threshold": 30, "decay": 1 }
  }
}
```

Breeds carry `lifespanMonths` (around 72, so a well-kept creature lives
about six years at natural decay 1/month) and `baseWeight`. Drills carry
`gains` per stat with one primary stat around 8 and optional secondaries,
`fatigue` around 25, `stress` around 15 at `normal`. Foods carry
`fullness` around 40, `weight` 0 to 5, `stress` −10 to 0. Stat ids are
placeholders: `might`, `guard`, `pace`, `wit`, `grit`, `poise`. See Open
Question 8.

### D10. Harness and CLI plumbing

Harness: `run(policy, seed, content) -> { lifetimeMonths, finalStatTotal }`
in `src/harness/run.ts`; `summarize` and `cliffsDelta` in
`src/harness/stats.ts`; assertions in `src/harness/assertions.ts`; the
entry point loops seeds, writes the snapshot with two-space indentation and
a trailing newline, prints a one-line pass/fail per assertion, and sets the
exit code. The CLI reuses `run`-style iteration but prints per month. Both
resolve policies through `src/policies/index.ts`. CI adds
`pnpm harness` followed by `git diff --exit-code snapshots/`.

## Risks / Trade-offs

- [The shipped guesses may fail the design assertion on the first run] →
  Expected. The implementation task for tuning is "iterate `tuning.json`
  until the assertion passes, commit the snapshot". Which knobs moved is
  visible in the diff.
- [Cliff's delta on a discrete integer distribution has many ties] → Ties
  count as neither win nor loss, which only makes the assertion stricter.
- [Identity-on-invalid hides policy bugs] → The policy scenario "never
  emits an invalid action" plus `isApplicable` cover it.
- [One RNG draw per `train` means rest-heavy has near-zero variance] →
  Acceptable for this feature; noted as Open Question 7.
- [Adding the harness to CI lengthens it] → Measured on the first run; if
  it exceeds a few seconds, drop the run count in CI via `--runs` and keep
  5000 for the committed snapshot. Flagged in tasks.

## Open Questions

These are modeling decisions the request did not make. The spec takes the
provisional answer marked with an arrow so it is testable; each is cheap to
change before implementation and would change the spec if changed.

1. **`train` payload.** Request says `Train(stat, intensity)` and "4 training
   options". → Spec uses `train(drill, intensity)` with 4 drills in content
   that each list per-stat gains. Alternative: keep `stat` and make the 4
   options intensity tiers, or make drills one-to-one with stats (then 4
   drills cover only 4 of 6 stats).
2. **Stress and fatigue interaction.** → Independent meters, independent
   thresholds, additive mistreatment decay. Only fatigue penalises training
   gain; stress has no effect other than lifespan decay. Alternatives:
   stress also penalises gain, high stress slows fatigue recovery, or a
   single combined "condition" meter.
3. **Does weight gate training?** → No. Weight is tracked (fed up, burned
   down monthly, reported in the CLI) but has no gameplay effect in this
   feature. Alternative: an out-of-band weight (per-breed ideal range) is a
   fourth mistreatment term or a gain penalty.
4. **Fullness as a separate meter.** The request lists mistreatment from
   "poor fullness" but not fullness in the state. → Fullness is its own
   meter; weight is the slow consequence of feeding. Alternative: low
   weight is the "poor fullness" signal and there is no fullness meter.
5. **Feed cadence.** → At most one `feed` per month, food is free (money is
   out of scope). Alternative: unlimited feeds bounded only by the
   fullness cap, which would make weight the only cost of overfeeding.
6. **Invalid actions.** → Identity (D3). Alternative: throw, or a
   `{ state, rejected }` result. Worth an ADR either way since it fixes the
   reducer contract for every future feature.
7. **Where randomness enters.** → Only the training jitter. Alternatives:
   jitter starting lifespan per creature, jitter mistreatment decay, or
   none at all (then the harness distribution is a point per policy).
8. **Stat names, breed names, drill names, food names.** → Placeholders
   chosen for originality; rename freely before implementation.
9. **Policy definitions.** → Fixed cadences at `normal` intensity so the
   comparison isolates train/rest ratio. Alternative: state-reactive
   policies (train until fatigue crosses a threshold, then rest), which
   would find the fatigue cliff but make the design assertion depend on the
   threshold chosen.
10. **New invariants in AGENTS.md.** "Reducer is total" and "death is
    absorbing" are proposed as invariants 5 and 6. → Tasks add them;
    strike the task if you would rather keep the list at four.
11. **Harness in CI now.** ADR 0004 and `snapshots/README.md` both promise
    it. → Tasks add the step. Strike it if you want the first snapshot
    committed before the CI gate exists.
