## Why

Every run so far is one creature, born at base stats and dead at month 72,
and no run has any effect on the next. The game's premise is that they do:
a retiring creature makes the next one faster, and the curve across
generations is the incremental hook. Nothing measures that curve yet, so
nobody can say whether the concept works. This change adds the smallest
ratchet that can be measured (coaches, offspring, a farm that persists) and
a harness mode that runs chained generations and asserts on the shape of
the curve.

## What Changes

- **State becomes the farm, not the creature.** `State` gains `generation`
  and a `coaches` roster; `money`, `month`, and the RNG already belong to
  the farm and now outlive the creature. `STATE_VERSION` becomes 3.
- **One new action, `succeed`**, applicable only to a dead creature. It
  retires that creature with one of three legacies and seats its successor
  in the same action: `coach` (the dead creature joins the roster and a
  fresh creature of the named breed arrives), `offspring` (a fresh creature
  of the named breed arrives carrying a fraction of the dead creature's
  trained surplus), or `none` (a fresh creature, nothing kept). No time
  passes.
- **Coaches improve training gains.** Each coach contributes a per-stat
  bonus derived from its own stats at retirement, capped per coach and in
  total. Coach slots are limited by `coach.slots`; a full roster requires
  naming which coach to replace.
- **Offspring inherit a fraction of surplus.** An offspring starts at its
  breed's base stats plus `combine.inheritance` of the parent's surplus over
  the parent's own breed base. The fraction is strictly below 1, validated in
  content, which is what makes the curve converge instead of compound.
- **Invariant 6 is restated per creature** (death is absorbing for the
  creature; `succeed` replaces it and never revives it) with ADR 0008, and a
  seventh invariant is proposed: the ratchet is bounded.
- **Harness gains a chained mode.** It runs `generations` creatures in
  sequence on one farm under the `balanced` raising policy and four
  disposition policies (`no-ratchet`, `always-coach`, `always-combine`,
  `coach-then-combine`), records per-generation distributions, and writes
  `snapshots/generations/chained-runs.json`. Three design assertions:
  the ratchet climbs (run N+1 out-climbs run N for six generations), the
  curve decelerates (second half of the chain gains at most half of what
  the first half did, no regression, no stat pinned at the cap), and no
  disposition dominates (coaching and combining each lead somewhere, and
  using both beats either).
- **CLI gains `--generations` and `--disposition`** to drive a chain and
  print each succession.
- `tuning.json` gains `coach` and `combine` blocks. All values are guesses.
- AGENTS.md: invariant 6 rewording, invariant 7, and the balance targets
  table gains the ratchet rows (the "Run N+1 speedup" row goes from TBD to
  asserted).

**If the harness says the ratchet is unsatisfying, that is the deliverable.**
The new keys get one tuning pass with every existing key frozen. If any of
the three assertions still fails, the failing snapshot is committed with
`passed: false`, the README says which assertion failed and what was
observed, and CI's harness step stays red until a human-directed change.
No existing key moves, and no assertion threshold moves, to make it pass.

## Non-goals

Techniques, the shrine (breed choice at `succeed` is a payload, not a
keyword hash), any UI, any art, save migration from version 2 states (there
are no saves), retiring a living creature, coaches affecting anything but
training gains, a stock of retired creatures with two-parent averaging (see
design.md D3 for why), inherited affinity or lifespan, coach tenure or decay,
money upkeep for coaches, and any change to battle, tournament, or raising
tuning. `worker_threads` in the harness stays out unless the chained run
count forces it (design.md, Risks).

## Capabilities

### New Capabilities

- `generational-ratchet`: the coach roster and its training bonus, the
  `succeed` action with its three legacies, offspring inheritance, the
  persistence of farm state across creatures, and the bounds that keep the
  ratchet finite.

### Modified Capabilities

- `raising-loop`: state gains `generation` and `coaches`; the action union
  gains `succeed` (five actions become six); applicability and the death
  rule admit `succeed` on a dead creature; the training formula gains the
  coach term; lifespan monotonicity and the JSON round-trip are stated per
  generation; content shape gains the `coach` and `combine` tuning blocks.
- `balance-harness`: a chained mode with disposition policies, a second
  snapshot file, per-generation metrics, and the three ratchet assertions
  plus a flat-control check and the money bound over chained runs.
- `headless-cli`: `--generations` and `--disposition`, a succession line,
  and a per-generation summary.

`battle-event-log`, `battle-resolution`, and `tournament-ladder` are
unchanged.

Note: `tournament-ladder` is implemented and fully checked off but not
archived, so `openspec/specs/` still holds the core-raising-loop text. The
MODIFIED blocks here are written against the requirement text in
`openspec/changes/tournament-ladder/specs/`, which is what the main specs
will say once that change is archived. Archive (or sync) it before applying
this one; task 0.1 says so.

## Invariants touched (AGENTS.md)

1. **Replay determinism.** Preserved. `succeed` draws nothing; offspring
   stats are an integer function of the parent's stats and content; the
   coach term is integer arithmetic on stored stats. The farm RNG runs
   through successions unbroken. The replay property gains sequences that
   cross a succession.
2. **Lifespan is monotonically decreasing.** Preserved per creature, which
   is what the invariant already says ("a creature's remaining lifespan").
   The successor is a new creature with its breed's lifespan. The property
   test compares consecutive states only while `generation` is unchanged.
3. **Stats never exceed their cap.** Preserved. The coach term is applied
   inside the existing clamp; offspring stats are clamped at creation.
4. **No unbounded currency growth.** Preserved. `month` is farm time and
   never resets, at most one tournament per farm month still holds, and
   `succeed` does not touch `money`. The harness asserts the bound over
   chained runs too.
5. **The reducer is total.** Preserved. `succeed` on a living creature, an
   unknown breed, a full roster without `replace`, or a bad `replace` index
   is the identity.
6. **Death is absorbing.** Restated, not weakened: once a creature's
   lifespan is 0, every action other than `succeed` is the identity,
   `advance_month` included, and `succeed` never revives it. The dead
   creature persists only as an immutable coach entry or as inherited
   surplus. ADR 0008 records the change; task 0.2 lands it in its own
   commit.
7. **The ratchet is bounded** (proposed). The coach bonus on any stat never
   exceeds `coach.totalCap`; an offspring's surplus over its breed base
   never exceeds its parent's. Content validation rejects
   `combine.inheritance >= scale` and `coach.totalCap > scale`; property
   tests check both; the harness asserts the curve decelerates.

## Impact

- `src/sim`: `state.ts` (`generation`, `coaches`, `Coach`), `actions.ts`
  (`succeed`, applicability on a dead creature), `reduce.ts`,
  `systems/coaching.ts` (bonus, roster edits), `systems/combine.ts`
  (offspring), `systems/training.ts` (coach term), `index.ts`.
- `src/content`: `schema/tuning.ts` (`coach`, `combine`), `validate.ts`
  cross-checks, `data/tuning.json` (version 3).
- `src/policies`: `dispositions/*.ts`, `chain.ts` composing a raising policy
  with a disposition, `index.ts`, README.
- `src/harness`: `generations.ts` (chained runs, climb order, perfect-climb
  age), `index.ts` (second mode and snapshot), `assertions.ts`,
  `targets.ts`, README.
- `src/cli/index.ts`: two flags, a succession line, per-generation summary.
- `test/`: coaching, combine, succeed, chained property tests, a dead-farm
  arbitrary.
- `snapshots/generations/chained-runs.json`: new, committed.
  `snapshots/raising-loop.json`: `tuningVersion` 3, otherwise byte-identical
  (the coach term is zero with an empty roster).
- `AGENTS.md`, `docs/decisions/0008-the-farm-outlives-the-creature.md`,
  `README.md`, `snapshots/README.md`, `src/sim/systems/README.md`.
- No new dependencies.
