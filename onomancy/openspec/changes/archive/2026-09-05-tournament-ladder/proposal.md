## Why

The harness scores a run on its final stat total, which is a blind proxy: it
cannot tell whether 700 pace and 200 might beats the reverse, and every later
balance question (money, coaching, combining) needs an answer to "did this
creature get anywhere". Rank can answer it. This change gives the harness a
real objective function: peak rank reached and the month it was reached.

## What Changes

- A deterministic, stat-based battle resolver: two stat blocks and the RNG
  in, a winner and the advanced RNG out. Six stats, each with one job. No
  techniques, no targeting, no randomness beyond the seeded PRNG.
- A fixed tournament calendar keyed by month of year, in
  `tournaments.json`, with opponent stat blocks in content. Ranks E through
  A, one entry fee and one prize per tournament, promotion by winning the
  tournament at your own rank.
- One new action, `enter_tournament`, which spends the month's regimen slot.
- State gains `creature.rank`, `money`, and a per-month tournament result
  in the ledger. Rank never decreases; money never goes below zero.
- `tuning.json` gains a `battle` block, a `money` block, and
  `calendar.monthsPerYear`. All values are guesses.
- The three policies enter the tournament at their own rank whenever one is
  on the calendar, and otherwise behave as before.
- Harness metrics: peak rank and the month each rank was first reached
  become the primary measure; final stat total stays as a secondary. Two new
  design assertions (below), and invariant 4 (bounded money) becomes a real
  harness assertion and property test for the first time.
- CLI prints rank, money, and the month's tournament result.
- AGENTS.md balance targets table gains the new asserted rows and the
  invariant 4 curve.

All battle, tournament, and money constants shipped with this change are
starting guesses. None of them is a designed value.

## Design assertions

1. **Rank progression is achievable but not guaranteed.** The fraction of
   `balanced` runs whose peak rank is A lies in `[0.05, 0.40]`.
2. **The train/rest trade-off survives proper scoring.** Cliff's delta of
   `train-heavy` against `rest-heavy` on peak rank is `>= +0.33`, alongside
   the existing lifetime delta `<= -0.33`. Neither policy dominates.

Assertion 2 is the point. If the spec-1 tuning holds on stat sums and
collapses on rank, the deliverable is a committed failing snapshot and a
plain statement of the finding, not a tuning change. See design.md D11 and
tasks.md section 8.

## Non-goals

Techniques, moves, and targeting. The battle event log emitter (the type
stub stays unused; the resolver returns a winner, not a log). Combining,
coaching, the shrine, save migration, any UI. Demotion. Opponent creatures
that train, age, or persist. Food costing money. Any tuning value being
right.

## Capabilities

### New Capabilities

- `battle-resolution`: one battle between two stat blocks, resolved by
  effective stats, a pace-driven action order, hit rolls, damage against
  guard, and grit-based hit points. Deterministic given the RNG state.
- `tournament-ladder`: the calendar, entry requirements, the rank ladder,
  entry fees, prizes, promotion, and the content shape for tournaments and
  opponents.

### Modified Capabilities

- `raising-loop`: state gains rank, money, and a ledger tournament result;
  the action union gains `enter_tournament`; the applicability rules and the
  JSON-round-trip and content-shape requirements grow accordingly.
- `balance-harness`: policies enter tournaments; runs record peak rank and
  promotion months; the snapshot format changes; the design assertion is
  rescored on rank and two assertions are added.
- `headless-cli`: per-month lines and the summary gain rank, money, and the
  tournament result.

`battle-event-log` is unchanged.

Note: `core-raising-loop` is implemented and fully checked off but not
archived, so `openspec/specs/` is empty and the deltas here are written
against the spec text in `openspec/changes/core-raising-loop/specs/`.
Archive (or sync) that change before applying this one so the MODIFIED
blocks have a main spec to land on.

## Invariants touched (AGENTS.md)

1. **Replay determinism.** Preserved. Battle draws come from `state.rng`,
   one per attack action, in an order fixed by the tempo rule. Ties break by
   a fixed side order. The replay property test gains `enter_tournament`.
2. **Lifespan is monotonically decreasing.** Preserved. Entering a tournament
   writes fatigue and stress, never lifespan. `aging` stays the only writer.
3. **Stats never exceed their cap.** Preserved. Battles read stats and never
   write them. Battle fatigue and stress costs clamp to their caps.
4. **No unbounded currency growth.** Made real. `money <= money.initial +
   month * money.boundPerMonth` for every reachable state; content validation
   rejects any prize above `money.boundPerMonth`, a property test checks the
   bound over random sequences, and the harness asserts it on every run.
5. **The reducer is total.** Preserved. An inapplicable `enter_tournament`
   (dead, slot spent, wrong month, rank too low, cannot pay) is the identity.
6. **Death is absorbing.** Preserved. Dead creatures cannot enter.

## Impact

- `src/sim`: `state.ts` (rank, money, ledger), `actions.ts`
  (`enter_tournament`, applicability), `reduce.ts`,
  `systems/battle.ts` (the resolver, next to the unused log types),
  `systems/tournament.ts` (entry, rounds, promotion, payout), `index.ts`.
- `src/content`: `schema/{rank,tournament}.ts`, `tuning.ts` additions,
  `validate.ts` cross-checks, `data/tournaments.json`, `data/tuning.json`.
- `src/policies/cadence.ts`: the tournament step.
- `src/harness`: `run.ts` metrics, `index.ts` snapshot, `assertions.ts`,
  `targets.ts`.
- `src/cli/index.ts`: new columns.
- `test/`: resolver unit tests, tournament unit tests, money-bound property,
  action arbitrary gains `enter_tournament`.
- `snapshots/raising-loop.json`: version 2, regenerated.
- `AGENTS.md` (balance targets, invariant 4 curve), `README.md`,
  `snapshots/README.md`, `src/policies/README.md`.
- No new dependencies.
