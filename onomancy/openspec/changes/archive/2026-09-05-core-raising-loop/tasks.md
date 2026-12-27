## 1. Content and schemas

- [x] 1.1 Write `src/content/schema/{breed,training,food,tuning}.ts` as strict zod objects and `schema/index.ts` composing `Content`; verify `pnpm typecheck` passes and inferred types expose six stat ids
- [x] 1.2 Populate `data/breeds.json` (3), `data/training.json` (4), `data/foods.json` (3), and `data/tuning.json` with the keys from design.md D9; verify each file parses against its schema in a unit test
- [x] 1.3 Implement `validate.ts` (`loadContent()` with cross-reference checks); verify a test proves the shipped data loads and that a breed missing a stat or a tuning file with an extra key throws

## 2. Sim core

- [x] 2.1 Implement `rng.ts` (`seedRng`, `nextInt`) over `pure-rand/generator/xoroshiro128plus` and `pure-rand/distribution/uniformInt`; verify a test shows the same seed gives the same sequence and the state round-trips through JSON
- [x] 2.2 Define `State`, `Ledger`, `StatId`, `Intensity` in `state.ts` and `initialState(seed, breedId, content)`; verify the "Initial state from a breed" scenario as a unit test
- [x] 2.3 Define the `Action` union in `actions.ts` and `isApplicable(state, action, content)`; verify the three identity scenarios (second regimen, second feed, unknown id) and the dead-state scenario as unit tests
- [x] 2.4 Implement `systems/training.ts` (gain formula, penalty, single jitter draw, clamps); verify the four training scenarios as unit tests, including the one-draw check on the RNG state
- [x] 2.5 Implement `systems/fatigue.ts` (rest, feed, passive month step, clamps); verify the rest and feed scenarios as unit tests
- [x] 2.6 Implement `systems/aging.ts` (natural plus mistreatment decay, clamp at 0); verify the four `advance_month` scenarios as unit tests
- [x] 2.7 Implement `reduce.ts` (applicability, dispatch, fixed step order) and `replay.ts`; verify an exhaustive switch compiles and the ledger-reset scenario passes
- [x] 2.8 Add `BattleEvent` and `BattleLog` types to `systems/battle.ts` and export from `index.ts` alongside `reduce`, `replay`, `initialState`, `isApplicable`, and the state and action types; verify `pnpm typecheck` and `pnpm boundaries` pass

## 3. Property tests

- [x] 3.1 Write a fast-check arbitrary for `Action` (valid content ids only) and for action sequences; verify it generates all four action types
- [x] 3.2 `test/replay.test.ts`: replay twice on the same seed and sequence, compare `JSON.stringify` output, `numRuns: 1000`; verify it passes
- [x] 3.3 `test/lifespan.test.ts`: lifespan non-increasing across every consecutive state in a folded sequence; verify it passes
- [x] 3.4 `test/bounds.test.ts`: stats in `[0, stats.cap]` and each meter in `[0, cap]` after every action; verify it passes
- [x] 3.5 Delete `test/scaffold.test.ts`; verify `pnpm test` still runs the alias and JSON-module checks through the new tests

## 4. Policies

- [x] 4.1 Implement `src/policies/{train-heavy,rest-heavy,balanced}.ts` and `index.ts` (`policies` map, `Policy` type); verify a test drives each policy to death from three seeds and no emitted action is a no-op while alive
- [x] 4.2 Update `src/policies/README.md` to the three real policies; verify the table matches `index.ts`

## 5. Harness

- [x] 5.1 Implement `src/harness/run.ts` (one lifecycle to `{ lifetimeMonths, finalStatTotal }`); verify a test shows seed 42 under `balanced` matches the CLI summary
- [x] 5.2 Implement `src/harness/stats.ts` (`summarize` with nearest-rank percentiles and `meanMilli`, `cliffsDelta` in thousandths); verify unit tests on hand-computed small samples, including all-ties and disjoint samples
- [x] 5.3 Implement `src/harness/targets.ts` mirroring the AGENTS.md table and `src/harness/assertions.ts` with the two design-assertion checks; verify a unit test feeds synthetic distributions for the three spec scenarios (rest dominates, indistinguishable, trade-off holds)
- [x] 5.4 Implement `src/harness/index.ts` (seeded loop, paired seeds, stable-key snapshot writer, exit code); verify `pnpm harness` writes `snapshots/raising-loop.json` and two consecutive runs produce byte-identical files
- [x] 5.5 Add the two "Train/rest trade-off effect size" rows to the AGENTS.md balance targets table with τ = 0.33 and status "asserted"; verify `targets.ts` carries the same value

## 6. CLI

- [x] 6.1 Implement `src/cli/index.ts` with `--seed`, `--policy`, `--until-death`, `--years`, `--json`; verify `pnpm sim --seed 42 --policy balanced --until-death` exits 0 and ends with `lifespan` 0
- [x] 6.2 Verify `--policy nope` lists policies and exits non-zero, and that two identical runs produce byte-identical stdout

## 7. Tuning to pass the design assertion

- [x] 7.1 Run `pnpm harness`; if either design assertion fails, adjust `tuning.json` (and drill or breed values) until both pass, changing as few keys as possible; verify the assertion lines print `passed: true`
- [x] 7.2 Commit `snapshots/raising-loop.json` and the tuning diff together; verify the snapshot header records `runs: 5000`

## 8. CI and docs

- [x] 8.1 Add `pnpm harness` then `git diff --exit-code snapshots/` to `.github/workflows/ci.yml` after the test step; verify CI wall time stays acceptable, otherwise pass `--runs` in CI and note it in `snapshots/README.md`
- [x] 8.2 Update `snapshots/README.md` (one file, `raising-loop.json`) and `README.md` status and run examples; verify no reference to "exits non-zero" placeholders remains
- [x] 8.3 Add invariants 5 (reducer is total) and 6 (death is absorbing) to AGENTS.md if approved in review; verify the wording matches the spec
- [x] 8.4 pnpm check passes; if tuning.json changed, regenerate and commit snapshots/
