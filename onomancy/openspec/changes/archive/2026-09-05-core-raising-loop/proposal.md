## Why

Nothing in the sim exists yet, so the balance harness has nothing to run and
there is no scoreboard for tuning anything. This change is the smallest slice
of the game that makes the harness runnable end to end and produces a
committed snapshot: one creature, month ticks, no battles.

## What Changes

- A `State` for a single creature: six stats, fatigue, stress, fullness,
  weight, remaining lifespan, the RNG state, and the month counter.
- Four actions: `train`, `rest`, `feed`, `advance_month`.
- Systems: training gains, fatigue and stress accumulation and recovery,
  fullness decay, natural aging, and additional lifespan decay from
  mistreatment (high stress, high fatigue, poor fullness).
- Content: 3 breeds, 4 training drills, 3 foods, zod schemas for each, and
  every constant the systems use in `tuning.json`. `validate.ts` becomes real.
- Three scripted policies: `train-heavy`, `rest-heavy`, `balanced`.
- The balance harness runs 5000 lifecycles per policy, writes
  `snapshots/raising-loop.json`, and asserts that train-heavy and rest-heavy
  produce meaningfully different outcomes with neither dominating.
- The headless CLI runs one lifecycle:
  `pnpm sim --seed 42 --policy balanced --until-death`.
- A type-only stub of the battle event log (`BattleEvent`, `BattleLog`).
- Property tests for replay determinism, monotone lifespan, and bounded
  stats and meters.
- AGENTS.md gains two rows in the balance targets table (the design
  assertion thresholds). CI gains a harness step that fails on a dirty
  `snapshots/` tree.

All tuning values shipped with this change are starting guesses to be tuned
against the harness. None of them is a designed value.

## Non-goals

Battles, tournaments, money, rank, combining, coaching, the shrine, save
migration, any UI, any art, `worker_threads` in the harness. The battle event
log is a type definition only: no emitter, no consumer, no resolver.

## Capabilities

### New Capabilities

- `raising-loop`: the single-creature state, the four actions, and the
  systems that move the meters, stats, and lifespan.
- `balance-harness`: scripted policies, Monte Carlo runs, the snapshot
  format, and the train-heavy vs rest-heavy design assertion.
- `headless-cli`: run one lifecycle from the command line, text or JSON.
- `battle-event-log`: the semantic battle event type stub.

### Modified Capabilities

None. `openspec/specs/` is empty.

## Invariants touched (AGENTS.md)

1. **Replay determinism.** Preserved: the RNG state lives in `State`, the
   only randomness is one seeded draw per training action, all arithmetic is
   integer, and `src/sim` does no I/O. Guarded by a fast-check property over
   1000 random action sequences.
2. **Lifespan is monotonically decreasing.** Preserved: exactly one system
   (`aging`) writes `lifespan`, and it only subtracts. `rest` and `feed`
   touch meters, never lifespan. Guarded by a property test over every
   prefix of random action sequences.
3. **Stats never exceed their cap.** Preserved: training clamps to
   `stats.cap`, and the same clamp discipline applies to fatigue, stress,
   fullness, and weight against their own caps. Guarded by a property test.
4. **No unbounded currency growth.** Not touched. There is no money.

New invariants this change introduces (candidates for the AGENTS.md list,
see design.md open questions):

- The reducer is total. Every `(state, action)` yields a state; an invalid
  action is the identity.
- Death is absorbing. Once lifespan reaches zero, every action is the
  identity.

## Impact

- `src/sim`: `state.ts`, `actions.ts`, `reduce.ts`, `replay.ts`, `rng.ts`,
  `index.ts`, `systems/{training,fatigue,aging}.ts`, and a type-only
  addition to `systems/battle.ts`.
- `src/content`: `schema/{breed,training,food,tuning,index}.ts`,
  `validate.ts`, `data/{breeds,training,foods,tuning}.json`.
- `src/policies`: three policy modules plus an index.
- `src/harness`: runner, statistics, assertions, snapshot writer.
- `src/cli`: real implementation behind the existing argument parser.
- `test/`: property tests replacing `scaffold.test.ts`.
- `snapshots/raising-loop.json`: new, committed, regenerated on every
  tuning change.
- `AGENTS.md` balance targets table, `.github/workflows/ci.yml`,
  `snapshots/README.md`, `src/policies/README.md`.
- No new dependencies.
